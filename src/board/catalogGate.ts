import type { PartDef } from './catalog';
import type { PartType } from './model';

/** 論理ゲート(T116): オペアンプと同じ形。入力 a が上・b が下、出力 y が右。電源は内蔵。値なし */
export function gate(type: PartType, label: string, [a, b, y] = ['a', 'b', 'y']): PartDef {
  return {
    type,
    label,
    terminals: [
      { name: a, dx: 0, dy: -1 },
      { name: b, dx: 0, dy: 1 },
      { name: y, dx: 3, dy: 0 },
    ],
    body: [
      { dx: 1, dy: -1 },
      { dx: 1, dy: 0 },
      { dx: 1, dy: 1 },
      { dx: 2, dy: 0 },
    ],
    valueKind: null,
    placeable: true,
    adjustable: false,
  };
}
