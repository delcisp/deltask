import { describe, expect, it } from 'vitest';
import { dropPosition, positionBetween } from './positions';

const col = (...positions: number[]) => positions.map((position, i) => ({ id: `t${i}`, position }));

describe('posições do Kanban', () => {
  it('calcula entre vizinhos, no início e no fim', () => {
    expect(positionBetween()).toBe(1024);
    expect(positionBetween(undefined, 1024)).toBe(0);
    expect(positionBetween(2048)).toBe(3072);
    expect(positionBetween(1024, 2048)).toBe(1536);
  });

  it('descer na mesma coluna coloca depois do alvo', () => {
    // t0 (1024) vai para cima de t2 (3072): fica entre t2 e o fim.
    expect(dropPosition(col(1024, 2048, 3072), 't0', 2, true)).toBe(4096);
    // t0 vai para t1: fica entre t1 e t2.
    expect(dropPosition(col(1024, 2048, 3072), 't0', 1, true)).toBe(2560);
  });

  it('subir na mesma coluna coloca antes do alvo', () => {
    expect(dropPosition(col(1024, 2048, 3072), 't2', 0, true)).toBe(0);
    expect(dropPosition(col(1024, 2048, 3072), 't2', 1, true)).toBe(1536);
  });

  it('vindo de outra coluna entra antes do alvo, ou no fim', () => {
    const target = col(1024, 2048);
    expect(dropPosition(target, 'outro', 1, false)).toBe(1536);
    expect(dropPosition(target, 'outro', null, false)).toBe(3072);
    expect(dropPosition([], 'outro', null, false)).toBe(1024);
  });
});
