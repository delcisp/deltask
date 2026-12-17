import type { Logger } from 'pino';
import type { Clock } from '../../../shared/clock.js';
import type { NotificationRepository } from './NotificationService.js';

/**
 * Job in-process (ADR-010): roda a cada `intervalMs`. O advisory lock no Postgres garante
 * que só uma instância trabalhe por vez, e o `dedupeKey` impede avisos repetidos.
 */
export class NotificationScheduler {
  private timer: NodeJS.Timeout | undefined;
  private running: Promise<unknown> | undefined;

  constructor(
    private readonly notifications: NotificationRepository,
    private readonly clock: Clock,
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

  async runOnce() {
    return this.notifications.generateScheduled(this.clock.now());
  }

  private async tick(): Promise<void> {
    if (this.running) return; // a execução anterior ainda não terminou
    this.running = this.runOnce()
      .then((result) => {
        if (result && result.dueSoon + result.overdue > 0) {
          this.logger.info(result, 'Notificações geradas');
        }
      })
      .catch((error: unknown) => this.logger.error({ err: error }, 'Falha no job de notificações'))
      .finally(() => {
        this.running = undefined;
      });
    await this.running;
  }
}
