// 論理ゲートの切り替えの順(T338): 長く待っているゲートから切り替えるので、フリップフロップが部品の並びによらず動く。
import { describe, expect, it } from 'vitest';
import { simulate } from './transient';
import type { ElementSpec } from './types';

const nand = (id: string, a: number, b: number, out: number): ElementSpec => ({ kind: 'gate', id, op: 'nand', inputs: [a, b], out });
/** D ラッチ(NAND 4 個)。節点 s・r は中の点 */
const latch = (id: string, d: number, g: number, s: number, r: number, q: number, qb: number): ElementSpec[] => [
  nand(`${id}1`, d, g, s), nand(`${id}2`, s, g, r), nand(`${id}3`, s, qb, q), nand(`${id}4`, r, q, qb),
];
// 節点: 1 = CK、2 = CK の反対、3〜6 = 左のラッチ(Q は 5)、7〜10 = 右のラッチ(Q は 9・反対は 10)
const divider = (g1: number, g2: number, inverterFirst: boolean): ElementSpec[] => {
  const inv = nand('inv', 1, 1, 2);
  const latches = [...latch('m', 10, g1, 3, 4, 5, 6), ...latch('s', 5, g2, 7, 8, 9, 10)];
  return [{ kind: 'acSource', id: 'ck', pos: 1, neg: 0, amplitude: 2.5, offset: 2.5, hz: 4, wave: 'square' }, ...(inverterFirst ? [inv, ...latches] : [...latches, inv])];
};
/** CK の半周期(0.125 s)ごとの真ん中で読んだ Q */
const read = (elements: ElementSpec[]): string => {
  const r = simulate({ nodeCount: 11, elements }, { duration: 2 });
  expect(r.warnings).toEqual([]);
  return Array.from({ length: 16 }, (_, k) => (r.voltages[9][Math.round((k + 0.5) * 125)] > 2.5 ? 1 : 0)).join('');
};

describe('論理ゲートの切り替えの順', () => {
  for (const inverterFirst of [true, false]) {
    const where = inverterFirst ? '先頭' : '最後';
    it(`分周: 反転のゲートが${where}でも、Q は CK の 2 倍の周期`, () => {
      // 左を CK・右を反対で開けると CK が下がるとき、逆なら上がるときに入れかわる
      expect(read(divider(1, 2, inverterFirst))).toMatch(/^(1001|0110)(1001|0110){3}$/);
      expect(read(divider(2, 1, inverterFirst))).toMatch(/^(1100|0011)(1100|0011){3}$/);
    });
  }
});
