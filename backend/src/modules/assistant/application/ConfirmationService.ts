import {
  ToolName,
  createTaskInputSchema,
  updateTaskInputSchema,
  type AssistantAction,
} from '@deltask/shared';
import { z } from 'zod';
import type { Clock } from '../../../shared/clock.js';
import { AppError, ConflictError, NotFoundError } from '../../../shared/errors/AppError.js';
import type { TaskBatchOperation, TaskService } from '../../tasks/index.js';
import type {
  AssistantRepository,
  MessageRecord,
  PendingActionRecord,
} from './AssistantRepository.js';
import { BULK_MAX } from './tools/definitions.js';
import { actionFor } from './tools/types.js';

const updatedAt = z.iso.datetime({ offset: true }).optional();

/** Revalidação na confirmação (ai-agents.md §6): mesmo schema, allowlist e limite de itens. */
const operationSchema = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('create'),
    input: createTaskInputSchema,
    idempotencyKey: z.string().max(200).optional(),
  }),
  z.object({
    kind: z.literal('update'),
    id: z.uuid(),
    input: updateTaskInputSchema,
    expectedUpdatedAt: updatedAt,
  }),
  z.object({ kind: z.literal('complete'), id: z.uuid(), expectedUpdatedAt: updatedAt }),
  z.object({ kind: z.literal('delete'), id: z.uuid(), expectedUpdatedAt: updatedAt }),
]);

const pendingArgsSchema = z.object({
  version: z.literal(1),
  tools: z.array(z.enum(ToolName)).min(1),
  operations: z.array(operationSchema).min(1).max(BULK_MAX),
  labels: z.array(z.string().max(300)),
});

const DONE: Record<AssistantAction['type'], [string, string]> = {
  TASK_CREATED: ['tarefa criada', 'tarefas criadas'],
  TASK_UPDATED: ['tarefa atualizada', 'tarefas atualizadas'],
  TASK_COMPLETED: ['tarefa concluída', 'tarefas concluídas'],
  TASK_DELETED: ['tarefa excluída', 'tarefas excluídas'],
};

export class PendingActionClosedError extends ConflictError {
  constructor() {
    super('PENDING_ACTION_CLOSED', 'Esta ação já foi resolvida.');
  }
}

/** 410: a confirmação passou de 10 min ou foi substituída por um cartão mais novo (api.md §2). */
export class PendingActionExpiredError extends AppError {
  constructor() {
    super(
      410,
      'PENDING_ACTION_EXPIRED',
      'Confirmação expirada',
      'Esta confirmação expirou. Peça de novo ao assistente.',
    );
  }
}

/** Aviso AGENT_ACTION depois de uma ação confirmada (dedupe pelo id da ação). */
export type AgentActionNotifier = (data: {
  type: 'AGENT_ACTION';
  userId: string;
  taskId: string | null;
  title: string;
  dedupeKey: string;
}) => Promise<void>;

function closedError(status: string): AppError {
  return status === 'EXPIRED' ? new PendingActionExpiredError() : new PendingActionClosedError();
}

/**
 * Confirmação humana fora do LLM (ADR-007): rota REST do dono, dentro da validade, com
 * atualização condicional (dois cliques não executam duas vezes) e checagem de `updatedAt`.
 */
export class ConfirmationService {
  constructor(
    private readonly repo: AssistantRepository,
    private readonly tasks: Pick<TaskService, 'applyBatch'>,
    private readonly clock: Clock,
    private readonly notify: AgentActionNotifier,
  ) {}

  async confirm(
    userId: string,
    id: string,
  ): Promise<{ message: MessageRecord; actions: AssistantAction[]; runId: string | null }> {
    const action = await this.load(userId, id);
    const now = this.clock.now();
    await this.ensureOpen(userId, action, now);

    const parsed = pendingArgsSchema.safeParse(action.args);
    if (!parsed.success) {
      await this.repo.transitionPendingAction(userId, id, 'FAILED', now, { from: 'PENDING' });
      throw new AppError(
        422,
        'PENDING_ACTION_INVALID',
        'Ação inválida',
        'A ação guardada não passou na validação.',
      );
    }
    let step = action.runId ? await this.repo.nextStepIndex(action.runId) : 0;
    const addStep = (
      data: Omit<
        Parameters<AssistantRepository['addStep']>[0],
        'userId' | 'runId' | 'conversationId' | 'stepIndex'
      >,
    ) =>
      this.repo.addStep({
        userId,
        runId: action.runId,
        conversationId: action.conversationId,
        stepIndex: step++,
        ...data,
      });
    const claimed = await this.repo.transitionPendingAction(userId, id, 'CONFIRMED', now, {
      from: 'PENDING',
      notExpiredAt: now,
    });
    if (!claimed) {
      const fresh = await this.load(userId, id);
      throw closedError(fresh.status === 'PENDING' ? 'EXPIRED' : fresh.status);
    }

    const { operations, labels, tools } = parsed.data;
    const started = Date.now();
    let results: Awaited<ReturnType<TaskService['applyBatch']>>;
    try {
      // Depois do claim, tudo fica no try: se algo falhar, a ação vai para FAILED e não
      // fica presa em CONFIRMED.
      await addStep({
        agent: 'USER',
        stepType: 'CONFIRMED',
        summary: `Você aprovou: ${action.preview.summary}`.slice(0, 300),
        executionStatus: 'SUCCESS',
      });
      results = await this.tasks.applyBatch(userId, operations as TaskBatchOperation[], {
        source: 'AGENT',
      });
    } catch (error) {
      const changed =
        error instanceof AppError && (error.status === 404 || error.code === 'TASK_CHANGED');
      await this.repo.transitionPendingAction(userId, id, 'FAILED', this.clock.now(), {
        from: 'CONFIRMED',
      });
      await addStep({
        agent: 'ORCHESTRATOR',
        stepType: 'ERROR',
        toolName: tools.join(','),
        summary: changed
          ? 'Nada foi alterado: uma tarefa mudou ou foi excluída depois da prévia'
          : 'Falha ao executar a ação confirmada',
        executionStatus: 'FAILED',
        errorCode: changed ? 'TASK_CHANGED' : 'INTERNAL',
        durationMs: Date.now() - started,
      });
      if (action.runId)
        await this.repo.updateRun(action.runId, {
          status: 'FAILED',
          errorCode: 'CONFIRMATION_FAILED',
        });
      if (changed) {
        throw new ConflictError(
          'TASK_CHANGED',
          'Uma das tarefas mudou ou foi excluída depois da prévia. Nada foi alterado; peça de novo ao assistente.',
        );
      }
      throw error;
    }

    await this.repo.transitionPendingAction(userId, id, 'EXECUTED', this.clock.now(), {
      from: 'CONFIRMED',
    });
    const actions: AssistantAction[] = results.map(({ operation, task }, i) => ({
      type: actionFor(operation),
      taskId: task.id,
      label: labels[i] ?? task.title,
    }));
    const summary = describe(actions);
    await addStep({
      agent: tools.includes('createTaskPlan')
        ? 'PLANNING'
        : tools.includes('reorganizeTasks')
          ? 'PRIORITY'
          : 'TASK',
      stepType: 'EXECUTION',
      toolName: tools.join(','),
      summary,
      executionStatus: 'SUCCESS',
      durationMs: Date.now() - started,
      outputData: { taskIds: actions.map((a) => a.taskId) },
      taskId: actions.length === 1 ? actions[0]!.taskId : null,
    });
    if (action.runId) {
      await this.repo.updateRun(action.runId, {
        status: 'COMPLETED',
        finishedAt: this.clock.now(),
      });
    }
    // Pela API do módulo de notificações, não direto na tabela.
    await this.notify({
      type: 'AGENT_ACTION',
      userId,
      taskId:
        actions.length === 1 && actions[0]!.type !== 'TASK_DELETED' ? actions[0]!.taskId : null,
      title: `Assistente: ${summary}`,
      dedupeKey: `AGENT_ACTION:${id}`,
    });

    // Mensagem por template, não pelo modelo: só fatos do resultado.
    const [message] = await this.repo.addMessages(action.conversationId, [
      {
        role: 'ASSISTANT',
        content: `Pronto: ${summary}.`,
        metadata: {
          runId: action.runId ?? undefined,
          actions,
          template: true,
          refs: actions
            .filter((a) => a.type !== 'TASK_DELETED')
            .map((a) => ({ id: a.taskId, title: a.label })),
        },
      },
    ]);
    return { message: message!, actions, runId: action.runId };
  }

  async reject(userId: string, id: string): Promise<void> {
    const action = await this.load(userId, id);
    const now = this.clock.now();
    await this.ensureOpen(userId, action, now);
    const rejected = await this.repo.transitionPendingAction(userId, id, 'REJECTED', now, {
      from: 'PENDING',
    });
    if (!rejected) throw closedError((await this.load(userId, id)).status);
    if (action.runId) {
      await this.repo.addStep({
        userId,
        runId: action.runId,
        conversationId: action.conversationId,
        stepIndex: await this.repo.nextStepIndex(action.runId),
        agent: 'USER',
        stepType: 'REJECTED',
        summary: `Você recusou: ${action.preview.summary}`.slice(0, 300),
        executionStatus: 'REJECTED',
      });
      await this.repo.updateRun(action.runId, { status: 'COMPLETED', finishedAt: now });
    }
  }

  private async load(userId: string, id: string): Promise<PendingActionRecord> {
    const action = await this.repo.findPendingAction(userId, id);
    if (!action) throw new NotFoundError('Ação');
    return action;
  }

  /** Recusa ações resolvidas; marca como EXPIRED (com passo no trace) as que venceram. */
  private async ensureOpen(userId: string, action: PendingActionRecord, now: Date): Promise<void> {
    if (action.status !== 'PENDING') throw closedError(action.status);
    if (action.expiresAt > now) return;
    const expired = await this.repo.transitionPendingAction(userId, action.id, 'EXPIRED', now, {
      from: 'PENDING',
    });
    if (expired && action.runId) {
      await this.repo.addStep({
        userId,
        runId: action.runId,
        conversationId: action.conversationId,
        stepIndex: await this.repo.nextStepIndex(action.runId),
        agent: 'USER',
        stepType: 'EXPIRED',
        summary: `A confirmação expirou: ${action.preview.summary}`.slice(0, 300),
        executionStatus: 'REJECTED',
      });
      await this.repo.updateRun(action.runId, { status: 'COMPLETED', finishedAt: now });
    }
    throw new PendingActionExpiredError();
  }
}

function describe(actions: AssistantAction[]): string {
  const counts = new Map<AssistantAction['type'], number>();
  for (const a of actions) counts.set(a.type, (counts.get(a.type) ?? 0) + 1);
  return [...counts]
    .map(([type, n]) => `${n} ${n === 1 ? DONE[type][0] : DONE[type][1]}`)
    .join(', ');
}
