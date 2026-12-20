// ワールド 11 の解説に書いた数値(面の値を変えたとき、解説が古くなったことに気づけるように)。
import { describe, expect, it } from 'vitest';
import type { BoardState, PlacedPart } from '../../board/model';
import { partTerminalCurrents } from '../../board/wireFlow';
import { nearestStepIndex } from '../../judge/judge';
import { getStage } from '../../stages';
import { evaluateBoard } from '../../stages/evaluate';
import type { StageDef } from '../../stages/types';
import { cardFigures } from '../validateExplain';
import { explainOf } from '../explain';
import { explainTry } from '../explainTry';
import type { ExplainChange } from '../explainTry';
import { evalExpr, parseExpr } from '../expr';
import { figureBoard } from '../figure';
import { simSeries } from '../wave';
import { loadAllExplains } from '../explain';

await loadAllExplains();

/** 落ち着いたあと(2 ms から)の最大・最小・平均 */
function line(stageId: number, label: string, change: ExplainChange = {}) {
  const found = explainTry(stageId, { fromS: 0.002, ...change }).series.find((s) => s.label === label);
  if (!found) throw new Error(`${label} の値がありません`);
  return found;
}

const reference = (stage: StageDef): BoardState => figureBoard(stage, { kind: 'circuit', stage: stage.id, show: 'reference' });

/** 想定解の盤を変えて計算し、OUT の範囲と部品の電流 [mA] を読む */
function measure(stage: StageDef, edit: (p: PlacedPart) => PlacedPart = (p) => p) {
  const ref = reference(stage);
  const board: BoardState = { ...ref, parts: ref.parts.map(edit) };
  const ev = evaluateBoard(stage, board);
  const { sim } = ev;
  if (!sim) throw new Error(ev.issues.join());
  const out = Array.from(simSeries(stage, ev, sim, 'OUT').values);
  return {
    max: (fromS: number) => Math.max(...out.slice(nearestStepIndex(sim.times, fromS))),
    mA: (id: string, t: number) => Math.max(...partTerminalCurrents(board.parts.find((p) => p.id === id)!, sim, nearestStepIndex(sim.times, t)).map(Math.abs)) * 1000,
    burned: ev.burned.map((b) => b.partId),
  };
}

const setting = (value: number) => (p: PlacedPart): PlacedPart => (p.id === 'p1' ? { ...p, setting: value } : p);

describe('id 86・87(ステージ 95・96): 同調', () => {
  it('id 86: 0.47 µF で約 ±2.35 V、0.1 µF で約 0.16 V、なしで約 0.12 V', () => {
    expect(line(86, 'アンテナ').max).toBeCloseTo(9, 1);
    expect(line(86, 'OUT').max).toBeCloseTo(2.35, 1);
    expect(line(86, 'OUT', { set: { p1: 1e-7 } }).max).toBeCloseTo(0.16, 2);
    expect(line(86, 'OUT', { remove: ['p1'] }).max).toBeCloseTo(0.12, 2);
  });
  it('id 86: コイルとコンデンサの間を約 160 mA が行き来し、アンテナからは約 3 mA', () => {
    const r = measure(getStage(86));
    for (const t of [0.002502, 0.002522]) {
      expect(r.mA('l1', t)).toBeCloseTo(160, -1);
      expect(r.mA('p1', t)).toBeCloseTo(160, -1);
      expect(r.mA('r1', t)).toBeCloseTo(2.8, 1);
    }
  });
  it('id 87: 共振の図の式と印が、シミュレータの値と合う', () => {
    const base = getStage(87);
    const sine = (hz: number): StageDef => ({ ...base, fixedParts: base.fixedParts.map((p) => (p.id === 'v1' ? { ...p, params: { amplitude: 1, hz } } : p)) });
    const figures = explainOf(87)!.cards.flatMap(cardFigures).filter((f) => f.kind === 'plot');
    expect(figures).toHaveLength(3);
    [0.255, 0.663, 0.5].forEach((s, i) => {
      const fig = figures[i]!;
      const curve = parseExpr(fig.curves[0]!.y);
      for (const mark of fig.marks ?? []) {
        const measured = measure(sine(mark.x! * 1000), setting(s)).max(0.004);
        expect(Math.abs(evalExpr(curve, { ...fig.params, x: mark.x! }) - measured)).toBeLessThan(0.003);
        expect(Math.abs(mark.y! - measured)).toBeLessThan(0.001);
      }
    });
  });
});

describe('id 88・89(ステージ 97・98): 検波', () => {
  it('id 88: OUT は約 0.2〜1.3 V。20 kΩ は約 0.8 V より下がらず、抵抗なしは約 1.6 V のまま', () => {
    expect(line(88, 'OUT').min).toBeCloseTo(0.18, 1);
    expect(line(88, 'OUT').max).toBeCloseTo(1.28, 1);
    expect(line(88, 'OUT', { set: { p3: 20000 } }).min).toBeCloseTo(0.77, 1);
    expect(line(88, 'OUT', { remove: ['p3'] }).min).toBeGreaterThan(1.5);
  });
  it('id 88: コンデンサなしの山は、同調の山より約 0.7 V 低い', () => {
    const change = { remove: ['p2'] };
    expect(line(88, '同調', change).max - line(88, 'OUT', change).max).toBeCloseTo(0.7, 1);
    expect(line(88, 'OUT', change).min).toBeCloseTo(0, 2);
  });
  it('id 88: 山でダイオードに約 8.6 mA、谷でダイオードは閉じて抵抗に約 0.55 mA', () => {
    const r = measure(getStage(88));
    expect(r.mA('p1', 0.00253)).toBeCloseTo(8.6, 0);
    expect(r.mA('p1', 0.00255)).toBeCloseTo(0, 2);
    expect(r.mA('p3', 0.00255)).toBeCloseTo(0.55, 1);
  });
  it('id 89: OUT は約 0.25〜1.5 V。つまみ 0.5 では 0 V、0.255 では B 局の声が出る', () => {
    expect(line(89, 'OUT').min).toBeCloseTo(0.25, 1);
    expect(line(89, 'OUT').max).toBeCloseTo(1.47, 1);
    expect(measure(getStage(89), setting(0.5)).max(0)).toBeCloseTo(0, 2);
    expect(measure(getStage(89), setting(0.255)).max(0.002)).toBeCloseTo(1.57, 1);
  });
});

describe('id 90・91(ステージ 99・100): 大きくする', () => {
  it('id 90: 検波の中心は約 0.8 V、+ 入力の中心は約 0 V、OUT は約 −1.9〜3.2 V', () => {
    expect(line(90, '検波').mean).toBeCloseTo(0.81, 1);
    expect(line(90, '+ 入力').mean).toBeCloseTo(0, 1);
    expect(line(90, 'OUT').min).toBeCloseTo(-1.88, 1);
    expect(line(90, 'OUT').max).toBeCloseTo(3.18, 1);
    const at = (label: string) => line(90, label, { atS: [0.002492] }).at![0]!.value;
    expect(at('+ 入力')).toBeCloseTo(0.516, 2);
    expect(at('OUT')).toBeCloseTo(2.94, 1);
  });
  it('id 90: 2 kΩ がないと、中心が約 4.6 V になってスピーカーが焼ける', () => {
    expect(line(90, 'OUT', { remove: ['p2'] }).mean).toBeCloseTo(4.58, 1);
    expect(explainTry(90, { remove: ['p2'] }).warnings.join()).toContain('sp1 が焼けます');
  });
  it('id 90: 21 倍(1 kΩ と 20 kΩ)でもスピーカーが焼ける', () => {
    const { kit, ...stage } = getStage(90); // 部品セットに 20 kΩ はないので外す
    expect(kit).toBeDefined();
    expect(measure(stage, (p) => (p.id === 'p4' ? { ...p, value: 20000 } : p)).burned).toContain('sp1');
  });
  it('id 91: 同調は約 0.38 V、11 倍で約 4.2 V。OUT は約 1.2〜3.4 V、3 倍では約 0.4 V まで', () => {
    expect(line(91, '同調').max).toBeCloseTo(0.38, 2);
    expect(line(91, '増幅のあと').max).toBeCloseTo(4.2, 1);
    expect(line(91, '増幅のあと', { fromS: 0.0038, toS: 0.004 }).max).toBeGreaterThan(2.2);
    expect(line(91, 'OUT').min).toBeCloseTo(1.16, 1);
    expect(line(91, 'OUT').max).toBeCloseTo(3.44, 1);
    const three = { set: { p3: 2000 } };
    expect(line(91, '増幅のあと', three).max).toBeCloseTo(1.15, 1);
    expect(line(91, 'OUT', three).max).toBeCloseTo(0.43, 1);
  });
});
