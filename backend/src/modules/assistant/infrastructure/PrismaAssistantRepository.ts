import type { AiProviderId, PendingActionPreview, PendingActionStatus } from '@deltask/shared';
import { Prisma } from '../../../generated/prisma/client.js';
import type { Database } from '../../../infrastructure/prisma/client.js';
import type {
  AssistantRepository,
  ConversationRecord,
  MessageMetadata,
  MessageRecord,
  NewMessage,
  NewStep,
  PendingActionRecord,
  RunFilter,
  RunRecord,
  StepRecord,
  UsageRow,
} from '../application/AssistantRepository.js';

const JSON_MAX_BYTES = 8 * 1024;

/** `inputData`/`outputData` do AgentLog: no máximo 8 KB (database.md). */
function boundedJson(value: unknown): Prisma.InputJsonValue | typeof Prisma.DbNull {
  if (value === undefined || value === null) return Prisma.DbNull;
  const json = JSON.stringify(value);
  if (Buffer.byteLength(json) <= JSON_MAX_BYTES) return value as Prisma.InputJsonValue;
  return { truncated: true, preview: json.slice(0, 1000) };
}

function toMessage(row: {
  id: string;
  conversationId: string;
  role: string;
  content: string;
  toolName: string | null;
  toolCallId: string | null;
  metadata: Prisma.JsonValue;
  createdAt: Date;
}): MessageRecord {
  return {
    id: row.id,
    conversationId: row.conversationId,
    role: row.role as MessageRecord['role'],
    content: row.content,
    toolName: row.toolName,
    toolCallId: row.toolCallId,
    metadata: (row.metadata as MessageMetadata | null) ?? null,
    createdAt: row.createdAt,
  };
}

function toPending(row: {
  id: string;
  userId: string;
  conversationId: string;
  runId: string | null;
  toolName: string;
  args: Prisma.JsonValue;
  preview: Prisma.JsonValue;
  status: PendingActionStatus;
  expiresAt: Date;
  resolvedAt: Date | null;
  createdAt: Date;
}): PendingActionRecord {
  return { ...row, preview: row.preview as PendingActionPreview };
}

export class PrismaAssistantRepository implements AssistantRepository {
  constructor(private readonly db: Database) {}

  // ---------- Conversas ----------

  createConversation(userId: string, title?: string): Promise<ConversationRecord> {
    return this.db.conversation.create({ data: { userId, ...(title && { title }) } });
  }

  findConversation(userId: string, id: string): Promise<ConversationRecord | null> {
    return this.db.conversation.findFirst({ where: { id, userId } });
  }

  async listConversations(
    userId: string,
    filter: { q?: string },
    page: { skip: number; take: number },
  ): Promise<{ items: ConversationRecord[]; total: number }> {
    const where: Prisma.ConversationWhereInput = {
      userId,
      ...(filter.q && { title: { contains: filter.q, mode: 'insensitive' } }),
    };
    const [items, total] = await Promise.all([
      this.db.conversation.findMany({
        where,
        orderBy: [{ updatedAt: 'desc' }, { id: 'desc' }],
        skip: page.skip,
        take: page.take,
      }),
      this.db.conversation.count({ where }),
    ]);
    return { items, total };
  }

  async updateConversation(
    userId: string,
    id: string,
    data: Partial<Pick<ConversationRecord, 'title' | 'summary' | 'summarizedUntil'>>,
  ): Promise<ConversationRecord | null> {
    const { count } = await this.db.conversation.updateMany({ where: { id, userId }, data });
    return count ? this.db.conversation.findUnique({ where: { id } }) : null;
  }

  async deleteConversation(userId: string, id: string): Promise<boolean> {
    const { count } = await this.db.conversation.deleteMany({ where: { id, userId } });
    return count > 0;
  }

  recentConversations(
    userId: string,
    excludeId: string,
    limit: number,
  ): Promise<ConversationRecord[]> {
    return this.db.conversation.findMany({
      where: { userId, id: { not: excludeId }, messages: { some: {} } },
      orderBy: { updatedAt: 'desc' },
      take: limit,
    });
  }

  // ---------- Mensagens ----------

  async addMessages(conversationId: string, messages: NewMessage[]): Promise<MessageRecord[]> {
    if (!messages.length) return [];
    return this.db.$transaction(async (tx) => {
      const rows: MessageRecord[] = [];
      for (const message of messages) {
        const row = await tx.message.create({
          data: {
            conversationId,
            role: message.role,
            content: message.content,
            toolName: message.toolName ?? null,
            toolCallId: message.toolCallId ?? null,
            toolArgs:
              message.toolArgs === undefined
                ? Prisma.DbNull
                : (message.toolArgs as Prisma.InputJsonValue),
            metadata: message.metadata
              ? (message.metadata as Prisma.InputJsonValue)
              : Prisma.DbNull,
          },
        });
        rows.push(toMessage(row));
      }
      // Conversa sobe para o topo da lista.
      await tx.conversation.update({
        where: { id: conversationId },
        data: { updatedAt: new Date() },
      });
      return rows;
    });
  }

  async listVisibleMessages(
    conversationId: string,
    options: { before?: string; limit: number; after?: Date },
  ): Promise<MessageRecord[]> {
    let beforeDate: Date | undefined;
    if (options.before) {
      const cursor = await this.db.message.findFirst({
        where: { id: options.before, conversationId },
        select: { createdAt: true },
      });
      if (!cursor) return [];
      beforeDate = cursor.createdAt;
    }
    const rows = await this.db.message.findMany({
      where: {
        conversationId,
        role: { in: ['USER', 'ASSISTANT'] },
        content: { not: '' },
        ...((beforeDate || options.after) && {
          createdAt: {
            ...(beforeDate && { lt: beforeDate }),
            ...(options.after && { gt: options.after }),
          },
        }),
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: options.limit,
    });
    return rows.map(toMessage);
  }

  countUserMessagesSince(userId: string, since: Date): Promise<number> {
    // Conta execuções (uma por mensagem enviada ao modelo), não mensagens: elas sobrevivem à
    // exclusão da conversa, então apagar conversas não zera o limite diário.
    return this.db.agentRun.count({ where: { userId, startedAt: { gte: since } } });
  }

  // ---------- Execuções e trace ----------

  createRun(data: {
    userId: string;
    conversationId: string;
    provider: AiProviderId;
    model: string;
  }): Promise<RunRecord> {
    return this.db.agentRun.create({ data });
  }

  async updateRun(id: string, data: Partial<RunRecord>): Promise<void> {
    await this.db.agentRun.update({ where: { id }, data });
  }

  async findRun(
    userId: string,
    id: string,
  ): Promise<(RunRecord & { firstUserMessage: string | null }) | null> {
    const run = await this.db.agentRun.findFirst({ where: { id, userId } });
    if (!run) return null;
    const firsts = await this.firstUserMessages([id]);
    return { ...run, firstUserMessage: firsts.get(id) ?? null };
  }

  /** Primeira mensagem do usuário de cada execução (a confirmação de um cartão não tem). */
  private async firstUserMessages(ids: string[]): Promise<Map<string, string>> {
    if (!ids.length) return new Map();
    const rows = await this.db.$queryRaw<{ runId: string; content: string }[]>`
      SELECT DISTINCT ON (m."metadata"->>'runId') m."metadata"->>'runId' AS "runId", m."content"
      FROM "Message" m
      WHERE m."role" = 'USER' AND m."metadata"->>'runId' = ANY(${ids}::text[])
      ORDER BY m."metadata"->>'runId', m."createdAt" ASC`;
    return new Map(rows.map((r) => [r.runId, r.content]));
  }

  async listRuns(
    userId: string,
    filter: RunFilter,
    page: { skip: number; take: number },
  ): Promise<{ items: (RunRecord & { firstUserMessage: string | null })[]; total: number }> {
    const where: Prisma.AgentRunWhereInput = {
      userId,
      ...(filter.status && { status: filter.status }),
      ...((filter.from || filter.to) && {
        startedAt: {
          ...(filter.from && { gte: filter.from }),
          ...(filter.to && { lt: filter.to }),
        },
      }),
    };
    const [runs, total] = await Promise.all([
      this.db.agentRun.findMany({
        where,
        orderBy: [{ startedAt: 'desc' }, { id: 'desc' }],
        skip: page.skip,
        take: page.take,
      }),
      this.db.agentRun.count({ where }),
    ]);
    const byRun = await this.firstUserMessages(runs.map((r) => r.id));
    return {
      items: runs.map((run) => ({ ...run, firstUserMessage: byRun.get(run.id) ?? null })),
      total,
    };
  }

  runSteps(runId: string): Promise<StepRecord[]> {
    return this.db.agentLog.findMany({
      where: { runId },
      orderBy: [{ stepIndex: 'asc' }, { createdAt: 'asc' }],
      select: {
        id: true,
        stepIndex: true,
        agent: true,
        stepType: true,
        toolName: true,
        summary: true,
        executionStatus: true,
        errorCode: true,
        durationMs: true,
        createdAt: true,
      },
    });
  }

  async addStep(step: NewStep): Promise<void> {
    await this.db.agentLog.create({
      data: {
        userId: step.userId,
        runId: step.runId,
        conversationId: step.conversationId,
        taskId: step.taskId ?? null,
        stepIndex: step.stepIndex,
        agent: step.agent,
        stepType: step.stepType,
        toolName: step.toolName ?? null,
        summary: step.summary.slice(0, 300),
        inputData: boundedJson(step.inputData),
        outputData: boundedJson(step.outputData),
        executionStatus: step.executionStatus,
        errorCode: step.errorCode ?? null,
        durationMs: step.durationMs ?? null,
      },
    });
  }

  async nextStepIndex(runId: string): Promise<number> {
    const last = await this.db.agentLog.aggregate({ where: { runId }, _max: { stepIndex: true } });
    return (last._max.stepIndex ?? -1) + 1;
  }

  // ---------- Confirmações ----------

  async createPendingAction(data: {
    userId: string;
    conversationId: string;
    runId: string;
    toolName: string;
    args: unknown;
    preview: PendingActionPreview;
    expiresAt: Date;
  }): Promise<PendingActionRecord> {
    return this.db.$transaction(async (tx) => {
      // Só um cartão ativo por conversa (database.md §6).
      await tx.pendingAction.updateMany({
        where: { conversationId: data.conversationId, userId: data.userId, status: 'PENDING' },
        data: { status: 'EXPIRED', resolvedAt: new Date() },
      });
      const row = await tx.pendingAction.create({
        data: {
          ...data,
          args: data.args as Prisma.InputJsonValue,
          preview: data.preview as unknown as Prisma.InputJsonValue,
        },
      });
      return toPending(row);
    });
  }

  async findPendingAction(userId: string, id: string): Promise<PendingActionRecord | null> {
    const row = await this.db.pendingAction.findFirst({ where: { id, userId } });
    return row && toPending(row);
  }

  async findPendingActions(ids: string[]): Promise<PendingActionRecord[]> {
    if (!ids.length) return [];
    const rows = await this.db.pendingAction.findMany({ where: { id: { in: ids } } });
    return rows.map(toPending);
  }

  async transitionPendingAction(
    userId: string,
    id: string,
    to: PendingActionStatus,
    now: Date,
    options: { from: PendingActionStatus; notExpiredAt?: Date },
  ): Promise<boolean> {
    const { count } = await this.db.pendingAction.updateMany({
      where: {
        id,
        userId,
        status: options.from,
        ...(options.notExpiredAt && { expiresAt: { gt: options.notExpiredAt } }),
      },
      data: { status: to, resolvedAt: now },
    });
    return count === 1;
  }

  // ---------- Uso ----------

  async recordUsage(row: UsageRow): Promise<void> {
    await this.db.llmUsage.create({ data: row });
  }

  async providerUsageSince(
    provider: AiProviderId,
    since: Date,
  ): Promise<{ requests: number; tokens: number }> {
    const agg = await this.db.llmUsage.aggregate({
      where: { provider, createdAt: { gte: since } },
      _count: { _all: true },
      _sum: { inputTokens: true, outputTokens: true },
    });
    return {
      requests: agg._count._all,
      tokens: (agg._sum.inputTokens ?? 0) + (agg._sum.outputTokens ?? 0),
    };
  }

  purgeBefore(before: Date) {
    return this.db.$transaction(async (tx) => {
      const pending = await tx.pendingAction.deleteMany({ where: { createdAt: { lt: before } } });
      // Passos sem execução (ou de execuções antigas) e as execuções; os passos de uma execução
      // também cairiam em cascata, mas a contagem fica mais clara assim.
      const steps = await tx.agentLog.deleteMany({ where: { createdAt: { lt: before } } });
      const runs = await tx.agentRun.deleteMany({
        where: { startedAt: { lt: before }, status: { not: 'RUNNING' } },
      });
      const usage = await tx.llmUsage.deleteMany({ where: { createdAt: { lt: before } } });
      return { runs: runs.count, steps: steps.count, usage: usage.count, pending: pending.count };
    });
  }
}
