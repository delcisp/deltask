import { POSITION_GAP } from './constants';

/**
 * Posição de um cartão inserido entre `before` e `after` (ambos opcionais). Usa números
 * fracionários, então mover um cartão não exige renumerar a coluna.
 */
export function positionBetween(before?: number, after?: number): number {
  if (before === undefined && after === undefined) return POSITION_GAP;
  if (before === undefined) return after! - POSITION_GAP;
  if (after === undefined) return before + POSITION_GAP;
  return (before + after) / 2;
}

/**
 * Onde o cartão cai na coluna de destino. `overIndex` é o cartão sob o ponteiro (ou `null`
 * para o fim da coluna). Na mesma coluna, descer coloca depois do alvo; subir, antes.
 */
export function dropPosition(
  target: { id: string; position: number }[],
  draggedId: string,
  overIndex: number | null,
  sameColumn: boolean,
): number {
  const fromIndex = target.findIndex((t) => t.id === draggedId);
  const others = target.filter((t) => t.id !== draggedId);
  if (overIndex === null) return positionBetween(others.at(-1)?.position, undefined);
  const overId = target[overIndex]?.id;
  let insertAt = others.findIndex((t) => t.id === overId);
  if (insertAt === -1) return positionBetween(others.at(-1)?.position, undefined);
  if (sameColumn && fromIndex !== -1 && fromIndex < overIndex) insertAt += 1;
  return positionBetween(others[insertAt - 1]?.position, others[insertAt]?.position);
}
