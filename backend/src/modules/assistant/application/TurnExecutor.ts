import type { AssistantAction, PendingActionPreview, ToolName } from '@deltask/shared';
import type { TaskBatchOperation, TaskService } from '../../tasks/index.js';
import type { LlmToolCall } from './ports/LlmProvider.js';
import { AppError } from '../../../shared/errors/AppError.js';
import { BULK_MAX, fromAppError } from './tools/definitions.js';
import { normalizeArgs, type ToolRegistry } from './tools/ToolRegistry.js';
import {
  actionFor,
  toolError,
  type PreparedWrite,
  type Specialist,
  type TaskRef,
  type ToolContext,
  type ToolOutcome,
} from './tools/types.js';

export const MAX_TOOL_CALLS = 8;

/** Lote da única PendingAction do turno (ai-agents.md §6, WriteBudget). */
export type PendingBundle = {
  tools: ToolName[];
  operations: TaskBatchOperation[];
  labels: string[];
  preview: PendingActionPreview;
  /** Resumo de cada ferramenta agrupada, para montar o resumo do cartão. */
  summaries: string[];
};

export type ExecutionRecord = {
  call: LlmToolCall;
  toolName: string;
  specialist: Specialist | null;
  outcome: ToolOutcome;
  durationMs: number;
  /** Falha de validação (vira passo VALIDATION_ERROR no trace). */
  validationFailed: boolean;
  /** A ferramenta existe, mas é de outro especialista: o orquestrador libera o conjunto. */
  expand?: Specialist;
  /** Resultado reaproveitado de uma chamada idêntica no mesmo turno. */
  duplicate: boolean;
};

export interface ToolRunner {
  execute(call: LlmToolCall, allowed: ReadonlySet<ToolName>): Promise<ExecutionRecord>;
  readonly actions: AssistantAction[];
  readonly refs: TaskRef[];
  readonly pending: PendingBundle | null;
  /** Houve alguma ferramenta executada (ou preparada) neste turno. */
  readonly touched: boolean;
}

/**
 * Executa as chamadas de ferramenta de um turno com as guardas de ai-agents.md §8: allowlist,
 * normalização + Zod com 1 retentativa, duplicidade, teto de chamadas e orçamento de escrita
 * (só 1 gravação sem clique; o resto vai para um único cartão de confirmação).
 */
export class TurnExecutor implements ToolRunner {
  readonly actions: AssistantAction[] = [];
  readonly refs: TaskRef[] = [];
  pending: PendingBundle | null = null;
  touched = false;
  private calls = 0;
  private writes = 0;
  /** Tarefas já gravadas neste turno: uma segunda operação nelas falharia no cartão. */
  private readonly writtenIds = new Set<string>();
  private readonly failures = new Map<string, number>();
  private readonly cache = new Map<string, { outcome: ToolOutcome; write: boolean }>();

  constructor(
    private readonly registry: ToolRegistry,
    private readonly tasks: Pick<TaskService, 'applyBatch'>,
    private readonly ctx: ToolContext,
  ) {}

  async execute(call: LlmToolCall, allowed: ReadonlySet<ToolName>): Promise<ExecutionRecord> {
    const started = Date.now();
    const record = (
      outcome: ToolOutcome,
      extra: Partial<ExecutionRecord> = {},
    ): ExecutionRecord => ({
      call,
      toolName: call.name,
      specialist: this.registry.get(call.name)?.definition.specialist ?? null,
      outcome,
      durationMs: Date.now() - started,
      validationFailed: false,
      duplicate: false,
      ...extra,
    });

    if (++this.calls > MAX_TOOL_CALLS) {
      return record(
        toolError(
          'LIMIT_REACHED',
          'Limite de ferramentas por mensagem atingido',
          'Responda ao usuário com o que já tem.',
          false,
        ),
      );
    }

    const entry = this.registry.get(call.name);
    if (!entry) {
      return record(
        toolError(
          'UNKNOWN_TOOL',
          `Ferramenta "${String(call.name).slice(0, 40)}" não existe`,
          'Use só as ferramentas listadas.',
          false,
        ),
      );
    }
    const { definition, jsonSchema } = entry;
    if (!allowed.has(definition.name)) {
      return record(
        toolError(
          'UNKNOWN_TOOL',
          `${definition.name} não estava disponível; agora está. Chame de novo.`,
          undefined,
          true,
        ),
        { expand: definition.specialist },
      );
    }

    const normalized = normalizeArgs(call.args, jsonSchema);
    const key = `${definition.name}:${stableStringify(normalized)}`;
    const cached = this.cache.get(key);
    if (cached) return record(cached.outcome, { duplicate: true });

    const parsed = definition.argsSchema.safeParse(normalized);
    if (!parsed.success) {
      const attempts = (this.failures.get(definition.name) ?? 0) + 1;
      this.failures.set(definition.name, attempts);
      const hint = parsed.error.issues
        .slice(0, 3)
        .map((issue) => `${issue.path.join('.') || 'args'}: ${issue.message}`)
        .join('; ');
      return record(
        attempts <= 1
          ? toolError('VALIDATION', 'Argumentos inválidos', hint, true)
          : toolError(
              'VALIDATION',
              'Argumentos inválidos de novo',
              `${hint}. Não tente outra vez: pergunte ao usuário.`,
              false,
            ),
        { validationFailed: true },
      );
    }

    this.touched = true;
    let outcome: ToolOutcome;
    let wrote = false;
    try {
      if (definition.run) {
        outcome = await definition.run(parsed.data, this.ctx);
      } else {
        const prepared = await definition.prepare!(parsed.data, this.ctx);
        if ('kind' in prepared) {
          const direct = definition.risk === 'WRITE' && this.writes === 0;
          outcome = direct
            ? await this.executeNow(prepared)
            : this.queue(definition.name, prepared);
          wrote = direct && outcome.ok;
        } else {
          outcome = prepared;
        }
      }
    } catch (error) {
      // Falha inesperada (banco, transação) vira erro da ferramenta: o turno continua e o que
      // já foi gravado aparece para o usuário. O código INTERNAL fica no trace.
      outcome =
        error instanceof AppError
          ? fromAppError(error)
          : toolError('INTERNAL', 'Falha inesperada ao executar a ferramenta', undefined, false);
    }
    if (outcome.ok && outcome.refs) this.addRefs(outcome.refs);
    if (outcome.ok && outcome.status === 'DONE' && outcome.actions)
      this.actions.push(...outcome.actions);

    // Depois de uma gravação, leituras em cache podem estar velhas.
    if (wrote) {
      for (const [k, v] of this.cache) if (!v.write) this.cache.delete(k);
    }
    if (outcome.ok) this.cache.set(key, { outcome, write: definition.risk !== 'READ' });
    return record(outcome);
  }

  private async executeNow(prepared: PreparedWrite): Promise<ToolOutcome> {
    const results = await this.tasks.applyBatch(this.ctx.userId, prepared.operations, {
      source: 'AGENT',
    });
    this.writes++;
    for (const { task } of results) this.writtenIds.add(task.id);
    const actions: AssistantAction[] = results.map(({ operation, task }, i) => ({
      type: actionFor(operation),
      taskId: task.id,
      label: prepared.labels[i] ?? task.title,
    }));
    const tasks = results.map(({ task }) => ({
      id: task.id,
      title: task.title,
      status: task.status,
      priority: task.priority,
      dueDate: task.dueDate,
    }));
    return {
      ok: true,
      status: 'DONE',
      data: { ok: true, tasks, ...(prepared.data !== undefined && { details: prepared.data }) },
      summary: prepared.preview.summary.replace(/^(\w+)/, (verb) => DONE_VERB[verb] ?? verb),
      actions,
      refs: tasks.map((t) => ({ id: t.id, title: t.title })),
    };
  }

  private queue(tool: ToolName, prepared: PreparedWrite): ToolOutcome {
    // Duas operações na mesma tarefa: a primeira muda o updatedAt e a segunda sempre daria
    // TASK_CHANGED na confirmação. Melhor recusar agora e o modelo combinar numa só.
    const queuedIds = new Set(
      (this.pending?.operations ?? []).flatMap((op) => (op.kind === 'create' ? [] : [op.id])),
    );
    const conflict = prepared.operations.find(
      (op) => op.kind !== 'create' && (queuedIds.has(op.id) || this.writtenIds.has(op.id)),
    );
    if (conflict) {
      return toolError(
        'LIMIT_REACHED',
        'Esta tarefa já foi alterada ou já tem uma mudança esperando confirmação neste pedido',
        'Combine as mudanças numa única chamada (ex.: updateTask com todos os campos).',
        false,
      );
    }
    const current = this.pending?.operations.length ?? 0;
    if (current + prepared.operations.length > BULK_MAX) {
      return toolError(
        'LIMIT_REACHED',
        `Mais de ${BULK_MAX} itens para confirmar de uma vez`,
        'Peça para o usuário dividir o pedido.',
        false,
      );
    }
    const bundle: PendingBundle = this.pending ?? {
      tools: [],
      operations: [],
      labels: [],
      preview: { summary: '', items: [], warnings: [] },
      summaries: [],
    };
    if (!bundle.tools.includes(tool)) bundle.tools.push(tool);
    bundle.operations.push(...prepared.operations);
    bundle.labels.push(...prepared.labels);
    bundle.preview.items.push(...prepared.preview.items);
    bundle.preview.warnings.push(...prepared.preview.warnings);
    bundle.summaries.push(prepared.preview.summary);
    bundle.preview.summary = bundle.summaries.join(' · ');
    this.pending = bundle;
    return {
      ok: true,
      status: 'NEEDS_CONFIRMATION',
      data: {
        awaitingUserConfirmation: true,
        summary: prepared.preview.summary,
        items: prepared.preview.items.map((item) => ({ title: item.title, detail: item.detail })),
        warnings: prepared.preview.warnings,
        ...(prepared.data !== undefined && { details: prepared.data }),
        note: 'Nada foi alterado ainda. O usuário confirma ou recusa num cartão na tela.',
      },
      summary: `Aguardando confirmação: ${prepared.preview.summary}`,
      refs: prepared.refs,
    };
  }

  private addRefs(refs: TaskRef[]): void {
    for (const ref of refs) {
      if (!this.refs.some((r) => r.id === ref.id)) this.refs.push(ref);
    }
  }
}

const DONE_VERB: Record<string, string> = {
  Criar: 'Criada',
  Alterar: 'Alterada',
  Concluir: 'Concluída',
  Excluir: 'Excluída',
};

export function stableStringify(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(',')}]`;
  if (value && typeof value === 'object') {
    return `{${Object.keys(value)
      .sort()
      .map((k) => `${JSON.stringify(k)}:${stableStringify((value as Record<string, unknown>)[k])}`)
      .join(',')}}`;
  }
  return JSON.stringify(value);
}
