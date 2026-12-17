import { describe, expect, it } from 'vitest';
import { streak } from './AnalyticsService.js';

describe('streak', () => {
  it('conta dias seguidos terminando hoje ou ontem', () => {
    expect(streak(new Set(['2026-12-16', '2026-12-17', '2026-12-18']), '2026-12-18')).toBe(3);
    expect(streak(new Set(['2026-12-16', '2026-12-17']), '2026-12-18')).toBe(2);
    expect(streak(new Set(['2026-12-15', '2026-12-17']), '2026-12-18')).toBe(1);
    expect(streak(new Set(['2026-12-16']), '2026-12-18')).toBe(0);
    expect(streak(new Set(['2026-12-31', '2027-01-01']), '2027-01-01')).toBe(2);
  });
});
