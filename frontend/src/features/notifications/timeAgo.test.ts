import { describe, expect, it } from 'vitest';
import { timeAgo } from './timeAgo';

describe('timeAgo', () => {
  const now = Date.parse('2026-12-18T12:00:00Z');
  it('usa minutos, horas e dias', () => {
    expect(timeAgo('2026-12-18T11:55:00Z', now)).toBe('há 5 minutos');
    expect(timeAgo('2026-12-18T09:00:00Z', now)).toBe('há 3 horas');
    expect(timeAgo('2026-12-17T12:00:00Z', now)).toBe('ontem');
  });
});
