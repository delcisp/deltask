import { beforeEach, describe, expect, it } from 'vitest';
import { apiClient } from '../helpers/client.js';
import {
  buildTestContainer,
  FakeClock,
  registerUser,
  resetDb,
  testDb,
} from '../helpers/testApp.js';
import { createApp } from '../../src/app.js';

const DAY = 86_400_000;

describe('job de retenção (database.md §6)', () => {
  beforeEach(resetDb);

  it('apaga lixeira com mais de 30 dias, notificações lidas antigas e trace com mais de 90 dias', async () => {
    const clock = new FakeClock();
    clock.set('2026-12-17T12:00:00Z');
    const container = buildTestContainer({ clock });
    const app = createApp(container.appDeps);
    const { accessToken, user } = await registerUser(app);
    const ana = apiClient(app, accessToken);
    const db = testDb();

    const old = (await ana.create({ title: 'Excluída há tempo' }).expect(201)).body as {
      id: string;
    };
    const recent = (await ana.create({ title: 'Excluída ontem' }).expect(201)).body as {
      id: string;
    };
    const kept = (await ana.create({ title: 'Ativa' }).expect(201)).body as { id: string };
    await ana.delete(`/tasks/${old.id}`).expect(204);

    const at = (days: number) => new Date(clock.now().getTime() - days * DAY);
    await db.notification.createMany({
      data: [
        { userId: user.id, type: 'OVERDUE', title: 'lida antiga', dedupeKey: 'a', readAt: at(40) },
        // Depois do avanço de 31 dias abaixo, esta terá sido lida há 11 dias.
        {
          userId: user.id,
          type: 'OVERDUE',
          title: 'lida recente',
          dedupeKey: 'b',
          readAt: at(-20),
        },
        {
          userId: user.id,
          type: 'OVERDUE',
          title: 'não lida antiga',
          dedupeKey: 'c',
          createdAt: at(60),
        },
      ],
    });
    const oldRun = await db.agentRun.create({
      data: {
        userId: user.id,
        provider: 'OLLAMA',
        model: 'm',
        status: 'COMPLETED',
        startedAt: at(120),
      },
    });
    const newRun = await db.agentRun.create({
      data: {
        userId: user.id,
        provider: 'OLLAMA',
        model: 'm',
        status: 'COMPLETED',
        startedAt: at(10),
      },
    });
    await db.agentLog.create({
      data: {
        userId: user.id,
        runId: oldRun.id,
        stepIndex: 0,
        agent: 'ORCHESTRATOR',
        stepType: 'RESPONSE',
        executionStatus: 'SUCCESS',
        summary: 'antigo',
        createdAt: at(120),
      },
    });
    await db.llmUsage.create({
      data: {
        userId: user.id,
        provider: 'OLLAMA',
        model: 'm',
        purpose: 'orchestrate',
        inputTokens: 10,
        outputTokens: 2,
        status: 'ok',
        latencyMs: 1,
        createdAt: at(100),
      },
    });

    // Avança 31 dias: só a primeira exclusão passou do prazo.
    clock.advance(31 * DAY);
    await ana.delete(`/tasks/${recent.id}`).expect(204);
    const results = await container.retentionJob.runOnce();
    expect(results).toMatchObject({ tarefasExcluidas: 1, notificacoesLidas: 1 });

    expect(await db.task.findUnique({ where: { id: old.id } })).toBeNull();
    expect(await db.taskHistory.count({ where: { taskId: old.id } })).toBe(0);
    expect(await db.task.findUnique({ where: { id: recent.id } })).not.toBeNull();
    await ana.get(`/tasks/${kept.id}`).expect(200);
    const titles = (await db.notification.findMany({ select: { title: true } })).map(
      (n) => n.title,
    );
    expect(titles.sort()).toEqual(['lida recente', 'não lida antiga']);
    expect(await db.agentRun.findUnique({ where: { id: oldRun.id } })).toBeNull();
    expect(await db.agentRun.findUnique({ where: { id: newRun.id } })).not.toBeNull();
    expect(await db.agentLog.count()).toBe(0);
    expect(await db.llmUsage.count()).toBe(0);

    // Idempotente: rodar de novo não apaga mais nada.
    expect(await container.retentionJob.runOnce()).toMatchObject({
      tarefasExcluidas: 0,
      notificacoesLidas: 0,
    });
  });
});
