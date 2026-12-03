// Zone names never overlap: where two collide, the one with the higher level stays.
export interface LabelBox {
  readonly id: string;
  /** Centre, in pixels. */
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
  /** Higher stays: confirmed 2, watch 1, anything else 0. */
  readonly rank: number;
}

const overlaps = (a: LabelBox, b: LabelBox): boolean =>
  Math.abs(a.x - b.x) * 2 < a.w + b.w && Math.abs(a.y - b.y) * 2 < a.h + b.h;

/** The boxes that stay. Sorted by rank, then id, so the result does not depend on input order. */
export function visibleLabels(boxes: readonly LabelBox[]): LabelBox[] {
  const sorted = [...boxes].sort((a, b) => b.rank - a.rank || a.id.localeCompare(b.id));
  const kept: LabelBox[] = [];
  for (const box of sorted) if (!kept.some((k) => overlaps(k, box))) kept.push(box);
  return kept;
}

export const LABEL_HEIGHT_PX = 20;
export const labelWidth = (name: string): number => name.length * 8 + 8;
