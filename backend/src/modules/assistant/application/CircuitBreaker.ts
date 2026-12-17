import type { Clock } from '../../../shared/clock.js';

/** Abre após `threshold` falhas em `windowMs` e fica aberto por `openMs` (ai-agents.md §8). */
export class CircuitBreaker {
  private readonly failures = new Map<string, number[]>();
  private readonly openUntil = new Map<string, number>();

  constructor(
    private readonly clock: Clock,
    private readonly options = { threshold: 5, windowMs: 60_000, openMs: 60_000 },
  ) {}

  isOpen(key: string): boolean {
    const until = this.openUntil.get(key);
    return until !== undefined && until > this.clock.now().getTime();
  }

  recordSuccess(key: string): void {
    this.failures.delete(key);
    this.openUntil.delete(key);
  }

  recordFailure(key: string): void {
    const now = this.clock.now().getTime();
    const recent = (this.failures.get(key) ?? []).filter((t) => now - t < this.options.windowMs);
    recent.push(now);
    this.failures.set(key, recent);
    if (recent.length >= this.options.threshold) {
      this.openUntil.set(key, now + this.options.openMs);
      this.failures.delete(key);
    }
  }
}
