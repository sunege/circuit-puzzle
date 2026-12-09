// 練習の面(practice: true)の固定の配線と固定部品(T266)。
import { describe, expect, it } from 'vitest';
import { terminalPositions } from '../board/shape';
import { allStages, getStage } from './index';

describe('練習の面: 宙に浮いた固定の配線がない', () => {
  // 面 32(id 36)・面 38(id 37)は配線を残したまま部品を固定で置くので、ここでは調べない。
  for (const stage of allStages().filter((s) => s.practice && s.id !== 36 && s.id !== 37)) {
    it(`面 id ${stage.id}: ${stage.title}`, () => {
      const wires = stage.fixedWires ?? [];
      const key = (p: { x: number; y: number }) => `${p.x},${p.y}`;
      const anchors = new Set<string>();
      for (const part of stage.fixedParts) for (const t of terminalPositions(part)) anchors.add(key(t));
      for (let x = 0; x < stage.board.cols; x++) anchors.add(key({ x, y: stage.ground.y }));
      const dangling = wires.flatMap((w) =>
        [w.from, w.to].filter((p) => {
          if (anchors.has(key(p))) return false;
          return !wires.some((o) => o !== w && (key(o.from) === key(p) || key(o.to) === key(p)));
        }),
      );
      expect(dangling).toEqual([]);
    });
  }
});

describe('練習の面: 面 32・38 は部品を固定で置く', () => {
  it('id 36 は npn を 2 個固定で置き、部品セットに npn がない', () => {
    const s = getStage(36);
    expect(s.fixedParts.filter((p) => p.type === 'npn')).toHaveLength(2);
    expect(s.kit?.npn).toBeUndefined();
  });
  it('id 37 はオペアンプ 2 個と抵抗 20 kΩ・10 kΩ を固定で置き、部品セットに opamp がない', () => {
    const s = getStage(37);
    expect(s.fixedParts.filter((p) => p.type === 'opamp')).toHaveLength(2);
    const rs = s.fixedParts.filter((p) => p.type === 'resistor').map((p) => p.value);
    expect(rs.sort()).toEqual([10000, 20000]);
    expect(s.kit?.opamp).toBeUndefined();
  });
});
