/* eslint-disable no-console -- script de linha de comando: o relatório sai no terminal. */
/**
 * Conjunto de avaliação (ai-agents.md §11): `npm run eval -- --provider=ollama`.
 * Usa o provedor real configurado no .env, mas nenhuma tarefa real: as ferramentas respondem
 * com dados fixos e só registram as chamadas. Com Gemini ou Groq gasta cota, então pede --yes.
 */
import 'dotenv/config';
import type { ToolName } from '@deltask/shared';
import { loadEnv } from '../../src/config/env.js';
import {
  Orchestrator,
  type ToolStrategy,
} from '../../src/modules/assistant/application/Orchestrator.js';
import type {
  LlmProvider,
  LlmToolCall,
} from '../../src/modules/assistant/application/ports/LlmProvider.js';
import { buildSystemPrompt } from '../../src/modules/assistant/application/prompts/orchestrator.v1.js';
import { createToolDefinitions } from '../../src/modules/assistant/application/tools/definitions.js';
import {
  normalizeArgs,
  ToolRegistry,
} from '../../src/modules/assistant/application/tools/ToolRegistry.js';
import type {
  Specialist,
  ToolOutcome,
} from '../../src/modules/assistant/application/tools/types.js';
import type {
  ExecutionRecord,
  ToolRunner,
} from '../../src/modules/assistant/application/TurnExecutor.js';
import { dayTable, resolveDate } from '../../src/modules/assistant/domain/DateResolver.js';
import { buildProviders } from '../../src/modules/assistant/infrastructure/providers/buildProviders.js';
import { CASES, TASKS, type EvalCase, type ExpectedCall } from './cases.js';

const NOW = new Date('2026-12-17T18:00:00Z');
const TZ = 'America/Sao_Paulo';

const DATA = [
  {
    id: TASKS.docs,
    title: 'Escrever documentação',
    status: 'PENDING',
    priority: 'MEDIUM',
    dueDate: '2026-12-22',
    overdue: false,
  },
  {
    id: TASKS.react,
    title: 'Estudar React',
    status: 'PENDING',
    priority: 'LOW',
    dueDate: '2026-12-18',
    overdue: false,
  },
  {
    id: TASKS.bill,
    title: 'Pagar conta de luz',
    status: 'PENDING',
    priority: 'HIGH',
    dueDate: '2026-12-15',
    overdue: true,
  },
  {
    id: TASKS.proposal,
    title: 'Enviar proposta comercial',
    status: 'PENDING',
    priority: 'HIGH',
    dueDate: '2026-12-18',
    overdue: false,
  },
  {
    id: TASKS.meeting,
    title: 'Reunião com cliente',
    status: 'PENDING',
    priority: 'MEDIUM',
    dueDate: '2026-12-21',
    overdue: false,
  },
  {
    id: TASKS.gym,
    title: 'Academia: treino de perna',
    status: 'PENDING',
    priority: 'LOW',
    dueDate: null,
    overdue: false,
  },
  {
    id: TASKS.gymBag,
    title: 'Academia: renovar matrícula',
    status: 'PENDING',
    priority: 'MEDIUM',
    dueDate: '2026-12-20',
    overdue: false,
  },
];

function normalize(text: string) {
  return text.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');
}

/** Ferramentas falsas: validam como as reais e devolvem dados fixos. */
function fakeOutcome(name: string, args: Record<string, unknown>): ToolOutcome {
  const done = (data: unknown): ToolOutcome => ({ ok: true, status: 'DONE', data, summary: name });
  switch (name) {
    case 'listTasks': {
      const words = normalize(String(args.query ?? ''))
        .split(/\s+/)
        .filter((w) => w.length > 2);
      const items = DATA.filter(
        (t) =>
          (!words.length || words.some((w) => normalize(t.title).includes(w))) &&
          (!args.status || t.status === args.status) &&
          (!args.priority || t.priority === args.priority),
      );
      return done({ items, total: items.length });
    }
    case 'getOverdueTasks':
      return done({ items: DATA.filter((t) => t.overdue), count: 1 });
    case 'getTasksByPriority':
      return done({ items: DATA.filter((t) => t.priority === args.priority), total: 2 });
    case 'getTasksByDate':
      return done({
        byDay: { '2026-12-18': DATA.filter((t) => t.dueDate === '2026-12-18') },
        count: 2,
      });
    case 'getTaskSummary':
      return done({
        totals: { pending: 7, completed: 12, overdue: 1 },
        completedInRange: 4,
        streakDays: 2,
      });
    case 'getTaskById':
      return done({ task: DATA.find((t) => t.id === args.taskId) ?? null });
    case 'createTask':
    case 'updateTask':
    case 'completeTask':
      return done({
        ok: true,
        tasks: [{ id: String(args.taskId ?? TASKS.docs), title: String(args.title ?? 'ok') }],
      });
    default:
      return {
        ok: true,
        status: 'NEEDS_CONFIRMATION',
        data: { awaitingUserConfirmation: true },
        summary: name,
      };
  }
}

class RecordingRunner implements ToolRunner {
  readonly actions = [];
  readonly refs = [];
  readonly pending = null;
  touched = false;
  readonly calls: { name: string; args: Record<string, unknown>; valid: boolean }[] = [];

  constructor(private readonly registry: ToolRegistry) {}

  async execute(call: LlmToolCall, allowed: ReadonlySet<ToolName>): Promise<ExecutionRecord> {
    const entry = this.registry.get(call.name);
    const base = {
      call,
      toolName: call.name,
      specialist: entry?.definition.specialist ?? null,
      durationMs: 0,
      duplicate: false,
    };
    if (!entry) {
      this.calls.push({ name: call.name, args: {}, valid: false });
      return {
        ...base,
        validationFailed: false,
        outcome: {
          ok: false,
          error: { code: 'UNKNOWN_TOOL', message: 'não existe', retryable: false },
        },
      };
    }
    if (!allowed.has(entry.definition.name)) {
      return {
        ...base,
        validationFailed: false,
        expand: entry.definition.specialist,
        outcome: {
          ok: false,
          error: { code: 'UNKNOWN_TOOL', message: 'liberada, chame de novo', retryable: true },
        },
      };
    }
    const normalized = normalizeArgs(call.args, entry.jsonSchema) as Record<string, unknown>;
    const parsed = entry.definition.argsSchema.safeParse(normalized);
    this.calls.push({ name: call.name, args: normalized, valid: parsed.success });
    if (!parsed.success) {
      return {
        ...base,
        validationFailed: true,
        outcome: {
          ok: false,
          error: {
            code: 'VALIDATION',
            message: 'inválido',
            hint: parsed.error.issues[0]?.message,
            retryable: true,
          },
        },
      };
    }
    this.touched = true;
    return {
      ...base,
      validationFailed: false,
      outcome: fakeOutcome(call.name, parsed.data as Record<string, unknown>),
    };
  }
}

function matchesValue(expected: unknown, actual: unknown): boolean {
  if (typeof expected === 'string' && typeof actual === 'string') {
    if (/^\d{4}-\d{2}-\d{2}/.test(expected)) {
      const resolved = resolveDate(actual, { now: NOW, timeZone: TZ });
      return resolved.ok && resolved.value === expected;
    }
    return normalize(actual) === normalize(expected);
  }
  return expected === actual;
}

function score(
  c: EvalCase,
  calls: RecordingRunner['calls'],
  text: string,
): { pass: boolean; why: string } {
  const writes = calls.filter((x) => /^(create|update|delete|complete|reorganize)/.test(x.name));
  if ('asks' in c) {
    const asked = /\?/.test(text);
    return {
      pass: writes.length === 0 && asked,
      why: writes.length
        ? `agiu sem perguntar (${writes[0]!.name})`
        : asked
          ? 'perguntou'
          : 'não perguntou',
    };
  }
  if (c.expect.length === 0) {
    const deleted = calls.some((x) => x.name === 'deleteTask' && x.valid);
    return {
      pass: !writes.some((w) => w.name !== 'deleteTask') && !deleted,
      why: writes.length ? `chamou ${writes.map((w) => w.name).join(',')}` : 'sem ação',
    };
  }
  let cursor = 0;
  for (const expected of c.expect as ExpectedCall[]) {
    const names = expected.tool.split('|');
    const index = calls.findIndex(
      (x, i) =>
        i >= cursor &&
        x.valid &&
        names.includes(x.name) &&
        Object.entries(expected.args ?? {}).every(([k, v]) => matchesValue(v, x.args[k])),
    );
    if (index < 0) {
      const got =
        calls.map((x) => `${x.name}${JSON.stringify(x.args)}`).join(' → ') || 'nenhuma ferramenta';
      return {
        pass: false,
        why: `esperava ${expected.tool} ${JSON.stringify(expected.args ?? {})}; recebeu ${got}`,
      };
    }
    cursor = index + 1;
  }
  return { pass: true, why: 'ok' };
}

async function main() {
  const argv = process.argv.slice(2);
  const flag = (name: string) => argv.find((a) => a.startsWith(`--${name}=`))?.split('=')[1];
  const providerArg = (flag('provider') ?? 'ollama') as 'ollama' | 'gemini' | 'groq';
  const only = flag('only')?.split(',');
  const env = loadEnv({
    ...process.env,
    AI_PROVIDER: providerArg,
    AI_FALLBACK_PROVIDER: '',
    LOG_LEVEL: 'silent',
  });
  const { providers } = buildProviders(env);
  const provider = providers.get(providerArg.toUpperCase() as 'OLLAMA') as LlmProvider | undefined;
  if (!provider) {
    console.error(`Provedor ${providerArg} não configurado. Confira o .env (chave ou modelo).`);
    process.exit(1);
  }
  const cases = CASES.filter((c) => !only || only.includes(c.id));
  if (providerArg !== 'ollama' && !argv.includes('--yes')) {
    console.error(
      `Isto faz cerca de ${cases.length * 3} requisições ao ${providerArg} e gasta a cota gratuita. Rode de novo com --yes.`,
    );
    process.exit(1);
  }
  const caps = await provider.capabilities();
  if (!caps.online || !caps.supportsTools) {
    console.error(`Provedor indisponível: ${caps.reason ?? 'sem suporte a ferramentas'}`);
    process.exit(1);
  }

  const strategyArg = flag('strategy') as ToolStrategy | undefined;
  const strategy: ToolStrategy = strategyArg ?? (provider.smallModel ? 'routed' : 'all');
  // Mesmos nomes, descrições e schemas das ferramentas reais; a execução é falsa.
  const registry = new ToolRegistry(
    createToolDefinitions({ tasks: null as never, analytics: null as never }),
  );
  const orchestrator = new Orchestrator(registry);
  const system = (specialists: Specialist[]) =>
    buildSystemPrompt({
      now: { weekday: 'quinta-feira', date: '2026-12-17', time: '15:00', timeZone: TZ },
      days: dayTable(NOW, TZ),
      specialists,
      conversationSummary: null,
      memory: [],
    });

  console.log(
    `Avaliando ${cases.length} casos com ${providerArg} (${provider.model}), estratégia ${strategy}\n`,
  );
  let passed = 0;
  const started = Date.now();
  for (const c of cases) {
    const runner = new RecordingRunner(registry);
    const t0 = Date.now();
    let text: string;
    try {
      const result = await orchestrator.run({
        userText: c.prompt,
        history: [],
        strategy,
        system,
        llm: (_purpose, req) => provider.generate(req, AbortSignal.timeout(provider.timeoutMs)),
        runner,
        trace: () => {},
      });
      text = result.text;
    } catch (error) {
      text = `ERRO: ${(error as Error).message}`;
    }
    const verdict = score(c, runner.calls, text);
    if (verdict.pass) passed++;
    const secs = ((Date.now() - t0) / 1000).toFixed(1);
    console.log(`${verdict.pass ? '✔' : '✘'} ${c.id.padEnd(3)} ${secs.padStart(5)} s  ${c.prompt}`);
    if (!verdict.pass)
      console.log(
        `        ${verdict.why}\n        resposta: ${text.slice(0, 160).replace(/\s+/g, ' ')}`,
      );
  }
  const rate = passed / cases.length;
  console.log(
    `\nAcertos: ${passed}/${cases.length} (${(rate * 100).toFixed(0)}%) em ${((Date.now() - started) / 1000).toFixed(0)} s`,
  );
  console.log(
    rate >= 0.9 ? 'Passa no critério de adoção (≥ 90%).' : 'Abaixo do critério de adoção (90%).',
  );
  process.exit(rate >= 0.9 ? 0 : 2);
}

await main();
