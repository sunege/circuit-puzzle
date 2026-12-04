import { describe, expect, it } from 'vitest';
import { addPart, EMPTY_BOARD } from '../../board/model';
import { CELL } from './geometry';
import { eraseTargets } from './eraseGesture';

const SCALE = 1;

describe('eraseTargets', () => {
  const placed = addPart(EMPTY_BOARD, { type: 'resistor', x: 5, y: 5, rot: 0, value: 100 });
  const fixed = addPart(placed, { type: 'resistor', x: 10, y: 5, rot: 0, value: 100, fixed: true });
  const id = (b: typeof placed, x: number): string => b.parts.find((p) => p.x === x)!.id;

  it('押しただけで、置いた部品が入る', () => {
    const p = { x: 5.5 * CELL, y: 5 * CELL };
    expect(eraseTargets(fixed, p, p, SCALE).parts).toEqual([id(fixed, 5)]);
  });

  it('固定の部品は入らない', () => {
    const p = { x: 10.5 * CELL, y: 5 * CELL };
    expect(eraseTargets(fixed, p, p, SCALE).parts).toEqual([]);
  });

  it('なぞって通った部品だけ集める', () => {
    const t = eraseTargets(fixed, { x: 4 * CELL, y: 5 * CELL }, { x: 12 * CELL, y: 5 * CELL }, SCALE);
    expect(t.parts).toEqual([id(fixed, 5)]);
  });
});
