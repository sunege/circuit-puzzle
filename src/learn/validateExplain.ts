// 解説(explain/world<N>.json)の検証(T343)。決まりは docs/spec/3.71-explain.md の「3. データ」。
import type { Marker } from '../board/model';
import { getStage } from '../stages';
import { stageMarkers } from '../stages/types';
import type { StageDef } from '../stages/types';
import { WORLDS } from '../stages/worlds';
import type { ExplainCard, ExplainCompare, ExplainDef } from './explain';
import type { LessonBlock, LessonFigure, SingleFigure } from './types';
import { arr, block, fail, figure, num, obj, rich, str, title } from './validate';
import type { Obj, StageOf } from './validate';

const SUMMARY_MIN = 20;
const SUMMARY_MAX = 60;
const CARDS_MAX = 5;
const LABEL_MAX = 10;
const NOTE_MAX = 60;
const BODY_MAX = 3;
const BODY_TEXT_MAX = 160;

/** 面の印に `points` を足した写し(なければ面そのまま)。 */
export function withPoints(stage: StageDef, points: readonly Marker[] = []): StageDef {
  return points.length === 0 ? stage : { ...stage, markers: [...stage.markers, ...points] };
}

/** 画面に見える文字の数(強調・式の記号は数えず、式の命令は 1 文字とみなす)。 */
export function textLength(s: string): number {
  return [...s.replace(/\\[a-zA-Z]+/g, 'x').replace(/\*\*|[${}^_\\]/g, '')].length;
}

function blockLength(b: LessonBlock): number {
  if (typeof b === 'string') return textLength(b);
  const sum = (list: readonly string[]): number => list.reduce((n, s) => n + textLength(s), 0);
  switch (b.kind) {
    case 'formula':
      return textLength('tex' in b ? b.tex : b.text) + textLength(b.caption ?? '');
    case 'list':
      return sum(b.items);
    case 'table':
      return sum(b.head) + sum(b.rows.flat()) + textLength(b.caption ?? '');
    default:
      return textLength(b.text);
  }
}

/** カードの図の全部(見比べの選択肢・並べた図の中も)。 */
export function cardFigures(card: ExplainCard): SingleFigure[] {
  const figures = card.compare ? card.compare.map((c) => c.figure) : card.figure ? [card.figure] : [];
  return figures.flatMap((f) => (f.kind === 'pair' ? f.figures : [f]));
}

function limited(s: string, path: string, max: number): string {
  if (textLength(s) > max) fail(path, `は ${max} 文字までです(${textLength(s)} 文字)`);
  return s;
}

function pointsOf(v: unknown, path: string, stage: StageDef): Marker[] {
  const used = new Set([...stageMarkers(stage).map((m) => m.label), ...stage.probes.map((p) => p.label)]);
  return arr(v, path).map((x, i) => {
    const p = `${path}[${i}]`;
    const o = obj(x, p);
    const label = str(o.label, `${p}.label`);
    if (used.has(label)) fail(`${p}.label`, `の「${label}」はもうあります`);
    used.add(label);
    const at = (k: 'x' | 'y', max: number): number => {
      const n = num(o[k], `${p}.${k}`);
      if (!Number.isInteger(n) || n < 0 || n > max) fail(`${p}.${k}`, `はボードの中の整数でなければなりません(0〜${max})`);
      return n;
    };
    return { label, x: at('x', stage.board.cols), y: at('y', stage.board.rows) };
  });
}

/** 図に、その面の id を入れる(書いてあればエラー)。 */
function withStage(o: Obj, path: string, stageId: number): Obj {
  if (o.stage !== undefined) fail(`${path}.stage`, 'は書きません(読み込むときにその面の id を入れます)');
  if (o.kind === 'pair') return { ...o, figures: arr(o.figures, `${path}.figures`).map((f, i) => withStage(obj(f, `${path}.figures[${i}]`), `${path}.figures[${i}]`, stageId)) };
  return o.kind === 'circuit' || o.kind === 'wave' || o.kind === 'spectrum' ? { ...o, stage: stageId } : o;
}

function card(v: unknown, path: string, figureOf: (v: unknown, path: string) => LessonFigure): ExplainCard {
  const o = obj(v, path);
  const out: ExplainCard = { title: title(o.title, `${path}.title`), body: [] };
  if ((o.figure === undefined) === (o.compare === undefined)) fail(path, 'は figure と compare のどちらか一方だけを持ちます');
  if (o.figure !== undefined) out.figure = figureOf(o.figure, `${path}.figure`);
  else {
    const list = arr(o.compare, `${path}.compare`);
    if (list.length < 2 || list.length > 4) fail(`${path}.compare`, 'は 2〜4 個でなければなりません');
    out.compare = list.map((x, i): ExplainCompare => {
      const p = `${path}.compare[${i}]`;
      const c = obj(x, p);
      const item: ExplainCompare = {
        label: limited(str(c.label, `${p}.label`), `${p}.label`, LABEL_MAX),
        figure: figureOf(c.figure, `${p}.figure`),
        note: limited(rich(c.note, `${p}.note`), `${p}.note`, NOTE_MAX),
      };
      if (c.body !== undefined) {
        const own = arr(c.body, `${p}.body`);
        if (own.length < 1 || own.length > BODY_MAX) fail(`${p}.body`, `は 1〜${BODY_MAX} 個でなければなりません`);
        item.body = own.map((b, j) => block(b, `${p}.body[${j}]`));
        const len = item.body.reduce((n, b) => n + blockLength(b), 0);
        if (len > BODY_TEXT_MAX) fail(`${p}.body`, `の文字は合計 ${BODY_TEXT_MAX} 文字までです(${len} 文字)`);
      }
      return item;
    });
  }
  const body = arr(o.body, `${path}.body`);
  const min = out.compare ? 0 : 1;
  if (body.length < min || body.length > BODY_MAX) fail(`${path}.body`, `は ${min}〜${BODY_MAX} 個でなければなりません`);
  out.body = body.map((b, i) => block(b, `${path}.body[${i}]`));
  const total = out.body.reduce((n, b) => n + blockLength(b), 0);
  if (total > BODY_TEXT_MAX) fail(`${path}.body`, `の文字は合計 ${BODY_TEXT_MAX} 文字までです(${total} 文字)`);
  return out;
}

/** 想定解の部品(固定部品は除く)が、どれもどこかの highlight か callouts に出ているか。 */
function checkPartsShown(stage: StageDef, cards: readonly ExplainCard[], path: string): void {
  const shown = new Set<string>();
  for (const f of cards.flatMap(cardFigures)) {
    if (f.kind !== 'circuit') continue;
    for (const id of f.highlight ?? []) shown.add(id);
    for (const c of f.callouts ?? []) if (c.part !== undefined) shown.add(c.part);
  }
  const missing = stage.reference.parts.filter((p) => !p.fixed && !shown.has(p.id)).map((p) => p.id);
  if (missing.length > 0) fail(`${path}.cards`, `に想定解の部品 ${missing.join('・')} の説明がありません(highlight か callouts に 1 回は出します)`);
}

function explain(v: unknown, path: string, order: readonly number[], worldId: number): ExplainDef {
  const o = obj(v, path);
  const id = num(o.stage, `${path}.stage`);
  if (!order.includes(id)) fail(`${path}.stage`, `の ${id} はワールド ${worldId} のステージではありません`);
  const stage = getStage(id);
  const summary = limited(rich(o.summary, `${path}.summary`), `${path}.summary`, SUMMARY_MAX);
  if (textLength(summary) < SUMMARY_MIN) fail(`${path}.summary`, `は ${SUMMARY_MIN} 文字以上でなければなりません(${textLength(summary)} 文字)`);
  const points = o.points === undefined ? undefined : pointsOf(o.points, `${path}.points`, stage);
  const waveStage = withPoints(stage, points);
  const stageOf: StageOf = (_id, _path, kind) => (kind === 'circuit' ? stage : waveStage);
  const list = arr(o.cards, `${path}.cards`);
  if (list.length < 1 || list.length > CARDS_MAX) fail(`${path}.cards`, `は 1〜${CARDS_MAX} 枚でなければなりません`);
  const cards = list.map((c, i) => card(c, `${path}.cards[${i}]`, (f, p) => figure(withStage(obj(f, p), p, id), p, stageOf)));
  checkPartsShown(stage, cards, path);
  return { stage: id, summary, ...(points ? { points } : {}), cards };
}

/** 1 つのワールドの解説(参照を開いたあとの JSON)を検証する。並びは面の並び順。不正なら理由つきの Error。 */
export function parseExplains(raw: unknown, worldId: number): ExplainDef[] {
  const root = `解説 world${worldId}`;
  const world = WORLDS.find((w) => w.id === worldId);
  if (!world) return fail(root, 'のワールドがありません');
  const defs = arr(raw, root).map((v, i) => explain(v, `${root}[${i}]`, world.stages, worldId));
  defs.forEach((d, i) => {
    if (defs.findIndex((x) => x.stage === d.stage) !== i) fail(`${root}[${i}].stage`, `の ${d.stage} が重なっています`);
    const prev = defs[i - 1];
    if (prev && world.stages.indexOf(prev.stage) > world.stages.indexOf(d.stage)) fail(`${root}[${i}].stage`, `の ${d.stage} が面の並び順ではありません(${prev.stage} より前に置きます)`);
  });
  return defs;
}
