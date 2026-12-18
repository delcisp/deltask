import type { Logger } from 'pino';

/** Uma limpeza de um módulo; devolve o que apagou, para o log. */
export type RetentionTask = { name: string; run(): Promise<unknown> };

/** Prazos de retenção (database.md §6). */
export const RETENTION_DAYS = {
  deletedTasks: 30,
  readNotifications: 30,
  agentHistory: 90,
} as const;

/**
 * Job diário in-process (ADR-010), como o de notificações. Cada módulo apaga só as próprias
 * tabelas pela API pública dele. Apagar é idempotente: duas instâncias ao mesmo tempo não
 * causam erro, então não precisa de lock.
 */
export class RetentionJob {
  private timer: NodeJS.Timeout | undefined;
  private running: Promise<void> | undefined;

  constructor(
    private readonly tasks: RetentionTask[],
    private readonly logger: Logger,
  ) {}

  start(intervalMs: number): void {
    if (this.timer) return;
    void this.tick();
    this.timer = setInterval(() => void this.tick(), intervalMs);
    this.timer.unref();
  }

  async stop(): Promise<void> {
    clearInterval(this.timer);
    this.timer = undefined;
    await this.running;
  }

  /** Roda todas as limpezas; uma falha não impede as outras. */
  async runOnce(): Promise<Record<string, unknown>> {
    const results: Record<string, unknown> = {};
    for (const task of this.tasks) {
      try {
        results[task.name] = await task.run();
      } catch (error) {
        this.logger.error({ err: error, task: task.name }, 'Falha na limpeza de retenção');
        results[task.name] = 'erro';
      }
    }
    return results;
  }

  private async tick(): Promise<void> {
    if (this.running) return;
    this.running = this.runOnce()
      .then((results) => this.logger.info(results, 'Retenção aplicada'))
      .finally(() => {
        this.running = undefined;
      });
    await this.running;
  }
}
