import { describe, expect, it } from 'vitest';
import { getStage } from '../stages';
import { stageMarkers } from '../stages/types';
import world2 from './explain/world2.json';
import { figureBoard, figureDrawBoard } from './figure';
import type { CircuitFigure } from './types';
import { figure } from './validate';
import { cardFigures, parseExplains, textLength, withPoints } from './validateExplain';

type Json = Record<string, unknown>;
const WAVE = { kind: 'wave', show: 'reference', probes: ['OUT', '入力'] };
const ALL = { kind: 'circuit', show: 'reference', highlight: ['p1', 'p2', 'p3'] };
const card = (over: Json = {}): Json => ({ title: '題', figure: ALL, body: ['文。'], ...over });
const item = (over: Json = {}): Json => ({ label: '想定解', figure: WAVE, note: '一言。', ...over });
const def = (over: Json = {}): Json => ({
  stage: 124,
  summary: 'あ'.repeat(20),
  points: [{ label: '入力', x: 2, y: 8 }],
  cards: [card(), { title: '比べる', compare: [item(), item({ label: 'なし' })], body: [] }],
  ...over,
});
const parse = (over: Json = {}): unknown => parseExplains([def(over)], 2);
const withCard = (over: Json): unknown => parse({ cards: [card(), card(over)] });
const withCompare = (items: unknown[]): unknown => parse({ cards: [card(), { title: '比べる', compare: items, body: [] }] });

describe('parseExplains', () => {
  it('正しいデータ: 図に面の id が入る', () => {
    const [d] = parseExplains([def()], 2);
    expect(d!.cards.flatMap(cardFigures).map((f) => ('stage' in f ? f.stage : null))).toEqual([124, 124, 124]);
    expect(parseExplains(world2, 2).map((x) => x.stage)).toContain(124);
  });

  it('面: そのワールドのもの・重ならない・並び順', () => {
    expect(() => parseExplains([def()], 3)).toThrow('ワールド 3 のステージではありません');
    expect(() => parseExplains([def()], 99)).toThrow('ワールドがありません');
    expect(() => parseExplains([def(), def()], 2)).toThrow('重なっています');
    const s11 = { ...def({ stage: 11, points: undefined }), cards: [{ title: '題', figure: { kind: 'circuit', show: 'reference', highlight: getStage(11).reference.parts.map((p) => p.id) }, body: ['文。'] }] };
    expect(parseExplains([s11, def()], 2)).toHaveLength(2);
    expect(() => parseExplains([def(), s11], 2)).toThrow('並び順ではありません');
  });

  it('図の stage は書けない(見比べ・並べた図の中も)', () => {
    expect(() => withCard({ figure: { ...ALL, stage: 124 } })).toThrow('stage は書きません');
    expect(() => withCompare([item({ figure: { ...WAVE, stage: 124 } }), item()])).toThrow('stage は書きません');
    expect(() => withCard({ figure: { kind: 'pair', figures: [ALL, { ...WAVE, stage: 11 }] } })).toThrow('figures[1].stage は書きません');
  });

  it('文字の数', () => {
    expect(() => parse({ summary: 'あ'.repeat(19) })).toThrow('20 文字以上');
    expect(() => parse({ summary: 'あ'.repeat(61) })).toThrow('60 文字まで');
    expect(() => withCard({ title: 'あ'.repeat(25) })).toThrow('24 文字まで');
    expect(() => withCard({ body: ['あ'.repeat(100), { kind: 'point', text: 'あ'.repeat(61) }] })).toThrow('合計 160 文字まで');
    expect(() => withCard({ body: [`**${'あ'.repeat(160)}**`] })).not.toThrow();
    expect(() => withCompare([item({ label: 'あ'.repeat(11) }), item()])).toThrow('10 文字まで');
    expect(() => withCompare([item({ note: 'あ'.repeat(61) }), item()])).toThrow('60 文字まで');
    expect(textLength('**強** $\\frac{a}{b}$')).toBe('強 xab'.length);
  });

  it('個数と、figure か compare の一方', () => {
    expect(() => parse({ cards: [] })).toThrow('1〜5 枚');
    expect(() => parse({ cards: Array.from({ length: 6 }, () => card()) })).toThrow('1〜5 枚');
    expect(() => withCard({ body: [] })).toThrow('1〜3 個');
    expect(() => withCard({ body: ['a', 'b', 'c', 'd'] })).toThrow('1〜3 個');
    expect(() => withCompare([item()])).toThrow('2〜4 個');
    expect(() => withCompare(Array.from({ length: 5 }, () => item()))).toThrow('2〜4 個');
    expect(() => withCard({ figure: undefined })).toThrow('どちらか一方');
    expect(() => withCard({ compare: [item(), item()] })).toThrow('どちらか一方');
  });

  it('想定解の部品が、どれも highlight か callouts に出る', () => {
    expect(() => parse({ cards: [card({ figure: { ...ALL, highlight: ['p1'] } })] })).toThrow('p2・p3 の説明がありません');
    expect(() => parse({ cards: [card({ figure: { ...ALL, highlight: ['p1', 'p2'], callouts: [{ part: 'p3', text: '逃げ道' }] } })] })).not.toThrow();
  });

  it('points: 波形だけで使え、面の印と重ならず、ボードの中', () => {
    expect(() => parse({ points: undefined })).toThrow('入力');
    expect(() => parse({ points: [{ label: 'OUT', x: 2, y: 8 }] })).toThrow('もうあります');
    expect(() => parse({ points: [{ label: '入力', x: 2, y: 99 }] })).toThrow('ボードの中');
    expect(() => withCard({ figure: { ...ALL, callouts: [{ marker: '入力', text: '点' }] } })).toThrow('印にありません');
    expect(stageMarkers(withPoints(getStage(124), [{ label: '入力', x: 2, y: 8 }])).map((m) => m.label)).toContain('入力');
    expect(stageMarkers(getStage(124)).map((m) => m.label)).not.toContain('入力');
  });
});

describe('figure: パズルの面は、引く関数を渡したときだけ', () => {
  it('省くと単元の面だけ', () => {
    expect(() => figure({ ...WAVE, probes: ['OUT'], stage: 124 }, 'f')).toThrow('単元のステージではありません');
    expect(() => figure({ ...ALL, stage: 124 }, 'f')).toThrow('単元のステージではありません');
    expect(() => figure({ ...ALL, stage: 124 }, 'f', () => getStage(124))).not.toThrow();
  });
});

describe('removeWires(組みかけの回路)', () => {
  const fig = (over: Json): Json => ({ kind: 'circuit', show: 'reference', flow: true, ...over });

  it('固定でない配線は、流れと一緒に使え、計算からも外れる', () => {
    const f = figure(fig({ stage: 124, remove: ['p3'], removeWires: ['w6'] }), 'f', () => getStage(124)) as CircuitFigure;
    expect(figureBoard(getStage(124), f).wires.map((w) => w.id)).toEqual(['w1', 'w2', 'w3', 'w4', 'w5']);
    expect(figureDrawBoard(getStage(124), f).wires.map((w) => w.id)).not.toContain('w6');
  });

  it('固定の配線を含むと、今までどおり拒む', () => {
    expect(() => figure(fig({ stage: 705, removeWires: ['fw9'] }), 'f')).toThrow('固定の配線');
    expect(() => figure(fig({ stage: 705, removeWires: ['fw9'], flow: undefined }), 'f')).not.toThrow();
  });
});
