// 単元の定義の検証の道具と、文・図の検証(T146)。
import { withFixedParts } from '../board/fixed';
import { EMPTY_BOARD } from '../board/model';
import type { BoardState } from '../board/model';
import { ALLOWED_DT_S, constraintsOf, stageMarkers, withStageFixtures } from '../stages/types';
import type { StageDef } from '../stages/types';
import { fixedWireIds } from './figure';
import { illustNames } from './illust';
import { MathError, mathError, parseMath } from './math';
import { hasPairedEmphasis } from './richText';
import { getLessonStage, isLessonStageId } from './stages';
import { symbolFigure } from './validateSymbol';
import { plotFigure } from './validatePlot';
import { phasorFigure } from './validatePhasor';
import { bodeFigure } from './validateBode';
import { polesFigure } from './validatePoles';
import { responseFigure } from './validateResponse';
import { spectrumFigure } from './validateSpectrum';
import { blocksFigure } from './validateBlocks';
import { tableOf } from './validateTable';
import { LEVEL_PARTS } from './types';
import type { CircuitFigure, FigureCallout, LessonBlock, LessonFigure, LevelPart, LevelsFigure, PairFigure, SingleFigure, WaveArea, WaveFigure, WaveMark, WaveSpan, WaveTangent } from './types';

export type Obj = Record<string, unknown>;

export function fail(path: string, msg: string): never {
  throw new Error(`単元の定義が不正です: ${path} ${msg}`);
}
export function obj(v: unknown, path: string): Obj {
  if (typeof v !== 'object' || v === null || Array.isArray(v)) fail(path, 'はオブジェクトでなければなりません');
  return v as Obj;
}
export function arr(v: unknown, path: string): unknown[] {
  if (!Array.isArray(v)) fail(path, 'は配列でなければなりません');
  return v as unknown[];
}
export function str(v: unknown, path: string): string {
  if (typeof v !== 'string' || v === '') fail(path, 'は空でない文字列でなければなりません');
  return v as string;
}
export function num(v: unknown, path: string): number {
  if (typeof v !== 'number' || !Number.isFinite(v)) fail(path, 'は有限の数でなければなりません');
  return v as number;
}
export function optTrue(v: unknown, path: string): true | undefined {
  if (v === undefined) return undefined;
  if (v !== true) fail(path, 'は省略か true でなければなりません');
  return true;
}

/** 強調と式を使える文字列(`**` と `$` が対で、式が読めること) */
export function rich(v: unknown, path: string): string {
  const s = str(v, path);
  const reason = mathError(s);
  if (reason !== null) fail(path, `の式: ${reason}`);
  if (!hasPairedEmphasis(s)) fail(path, 'の ** が対になっていません');
  return s;
}
export function richList(v: unknown, path: string, min: number, max: number): string[] {
  const a = arr(v, path);
  if (a.length < min || a.length > max) fail(path, `は ${min}〜${max} 個でなければなりません`);
  return a.map((x, i) => rich(x, `${path}[${i}]`));
}

export function lessonStage(v: unknown, path: string): StageDef {
  const id = num(v, path);
  if (!isLessonStageId(id)) fail(path, `の ${id} は単元のステージではありません`);
  try {
    return getLessonStage(id);
  } catch {
    return fail(path, `の単元のステージ ${id} がありません`);
  }
}

/** 図の面を引く関数。省くと単元の面(`lessonStage`)だけ。解説はパズルの面を渡す(T343)。 */
export type StageOf = (id: unknown, path: string, kind: 'circuit' | 'wave' | 'spectrum') => StageDef;

export function title(v: unknown, path: string): string {
  const t = str(v, path);
  if ([...t].length > 24) fail(path, 'は 24 文字までです');
  return t;
}

/** 式の箱。text(普通の文字)と tex(`$` で囲まない式)のどちらか一方 */
function formula(o: Obj, path: string): LessonBlock {
  if ((o.text === undefined) === (o.tex === undefined)) fail(path, 'は text と tex のどちらか一方だけを持ちます');
  const caption = o.caption !== undefined ? { caption: str(o.caption, `${path}.caption`) } : {};
  if (o.tex === undefined) return { kind: 'formula', text: str(o.text, `${path}.text`), ...caption };
  const tex = str(o.tex, `${path}.tex`);
  try {
    parseMath(tex);
  } catch (e) {
    if (e instanceof MathError) fail(`${path}.tex`, `の式: ${e.message}`);
    throw e;
  }
  return { kind: 'formula', tex, ...caption };
}

export function block(v: unknown, path: string): LessonBlock {
  if (typeof v === 'string') return rich(v, path);
  const o = obj(v, path);
  switch (o.kind) {
    case 'formula':
      return formula(o, path);
    case 'point':
      return { kind: 'point', text: rich(o.text, `${path}.text`) };
    case 'warn':
      return { kind: 'warn', text: rich(o.text, `${path}.text`) };
    case 'list': {
      const items = arr(o.items, `${path}.items`);
      if (items.length < 2 || items.length > 6) fail(`${path}.items`, 'は 2〜6 個でなければなりません');
      return { kind: 'list', items: items.map((x, i) => rich(x, `${path}.items[${i}]`)) };
    }
    case 'table':
      return tableOf(o, path);
    default:
      return fail(`${path}.kind`, 'は formula・point・warn・list・table のどれかでなければなりません');
  }
}

export function baseBoard(stage: StageDef, show: 'fixed' | 'reference'): BoardState {
  return show === 'fixed' ? withStageFixtures(stage, EMPTY_BOARD) : withFixedParts(stage.fixedParts, stage.reference, stage.fixedWires);
}

function idList(v: unknown, path: string, ids: Set<string>): string[] {
  return arr(v, path).map((x, i) => {
    const id = str(x, `${path}[${i}]`);
    if (!ids.has(id)) fail(`${path}[${i}]`, `の ${id} が図のボードにありません`);
    return id;
  });
}

function callout(v: unknown, path: string, stage: StageDef, ids: Set<string>): FigureCallout {
  const o = obj(v, path);
  const out: FigureCallout = { text: str(o.text, `${path}.text`) };
  const hasXY = o.x !== undefined || o.y !== undefined;
  const kinds = [o.part !== undefined, o.marker !== undefined, hasXY].filter(Boolean).length;
  if (kinds !== 1) fail(path, 'は part・marker・(x と y)のどれか 1 つだけを持ちます');
  if (o.part !== undefined) {
    out.part = str(o.part, `${path}.part`);
    if (!ids.has(out.part)) fail(`${path}.part`, `の ${out.part} が図のボードにありません`);
  } else if (o.marker !== undefined) {
    out.marker = str(o.marker, `${path}.marker`);
    if (!stageMarkers(stage).some((m) => m.label === out.marker)) fail(`${path}.marker`, `の ${out.marker} がステージ ${stage.id} の印にありません`);
  } else {
    const x = num(o.x, `${path}.x`);
    const y = num(o.y, `${path}.y`);
    for (const [k, n, max] of [['x', x, stage.board.cols], ['y', y, stage.board.rows]] as const) {
      if (!Number.isInteger(n) || n < 0 || n > max) fail(`${path}.${k}`, `はボードの中の整数でなければなりません(0〜${max})`);
    }
    out.x = x;
    out.y = y;
  }
  return out;
}

/** 回路の図・波形の図・スペクトルの図に共通の remove・set */
export function editFields(o: Obj, path: string, stage: StageDef, parts: BoardState['parts'], ids: Set<string>, out: { remove?: string[]; set?: Record<string, number> }): void {
  if (o.remove !== undefined) out.remove = idList(o.remove, `${path}.remove`, ids);
  if (o.set !== undefined) {
    const set = obj(o.set, `${path}.set`);
    out.set = {};
    for (const [id, raw] of Object.entries(set)) {
      const p = `${path}.set.${id}`;
      const part = parts.find((x) => x.id === id);
      if (!part) fail(p, `の ${id} が図のボードにありません`);
      const value = num(raw, p);
      if (!(value > 0)) fail(p, 'は 0 より大きい数でなければなりません');
      if (!part.fixed) {
        const list = (constraintsOf(stage).allowedValues as Record<string, number[] | undefined> | undefined)?.[part.type]; // 部品セットの面はセットの値
        if (!list || !list.includes(value)) fail(p, `の ${value} がステージ ${stage.id} の allowedValues(${part.type})にありません`);
      }
      out.set[id] = value;
    }
  }
}

function circuit(o: Obj, path: string, stageOf: StageOf): CircuitFigure {
  const stage = stageOf(o.stage, `${path}.stage`, 'circuit');
  if (o.show !== 'fixed' && o.show !== 'reference') fail(`${path}.show`, "は 'fixed' か 'reference' でなければなりません");
  const out: CircuitFigure = { kind: 'circuit', stage: stage.id, show: o.show };
  const parts = baseBoard(stage, o.show).parts;
  const ids = new Set(parts.map((p) => p.id));
  editFields(o, path, stage, parts, ids, out);
  if (o.highlight !== undefined) {
    out.highlight = idList(o.highlight, `${path}.highlight`, ids);
    for (const id of out.highlight) if (out.remove?.includes(id)) fail(`${path}.highlight`, `の ${id} は remove した部品です`);
  }
  if (o.removeWires !== undefined) {
    const wireIds = new Set(baseBoard(stage, o.show).wires.map((w) => w.id));
    out.removeWires = idList(o.removeWires, `${path}.removeWires`, wireIds);
    // 評価(evaluateBoard)は固定の配線を足し直すので、固定の配線を外した図には数値を重ねられない
    const fixed = fixedWireIds(stage);
    if ((o.readings || o.currents || o.potential || o.flow) && out.removeWires.some((id) => fixed.has(id))) {
      fail(`${path}.removeWires`, 'に固定の配線があるときは、readings・currents・potential・flow と一緒には使えません');
    }
  }
  if (o.hideValue !== undefined) {
    out.hideValue = idList(o.hideValue, `${path}.hideValue`, ids);
    for (const id of out.hideValue) if (out.remove?.includes(id)) fail(`${path}.hideValue`, `の ${id} は remove した部品です`);
  }
  if (o.callouts !== undefined) {
    const list = arr(o.callouts, `${path}.callouts`);
    if (list.length < 1 || list.length > 3) fail(`${path}.callouts`, 'は 1〜3 個でなければなりません');
    out.callouts = list.map((c, i) => callout(c, `${path}.callouts[${i}]`, stage, ids));
  }
  if (o.tagOut !== undefined) {
    const list = arr(o.tagOut, `${path}.tagOut`);
    if (list.length < 1 || list.length > 2) fail(`${path}.tagOut`, 'は 1〜2 個でなければなりません');
    out.tagOut = list.map((v, i) => {
      const label = str(v, `${path}.tagOut[${i}]`);
      if (!stage.markers.some((m) => m.label === label)) fail(`${path}.tagOut[${i}]`, `の印「${label}」がステージ ${stage.id} にありません`);
      return label;
    });
  }
  for (const k of ['readings', 'currents', 'potential', 'flow'] as const) {
    const t = optTrue(o[k], `${path}.${k}`);
    if (t) out[k] = t;
  }
  if (o.hideReading !== undefined) {
    if (!out.readings) fail(`${path}.hideReading`, 'は readings と一緒に使います');
    out.hideReading = arr(o.hideReading, `${path}.hideReading`).map((v, i) => {
      const label = str(v, `${path}.hideReading[${i}]`);
      if (!stage.probes.some((p) => p.label === label)) fail(`${path}.hideReading[${i}]`, `の ${label} がステージ ${stage.id} の測定点にありません`);
      return label;
    });
  }
  if (o.atS !== undefined) {
    const a = num(o.atS, `${path}.atS`);
    if (!(a >= 0 && a <= stage.durationS)) fail(`${path}.atS`, `は 0 以上 ${stage.durationS} 以下でなければなりません(${a})`);
    if (!(out.readings || out.currents || out.potential || out.flow)) fail(`${path}.atS`, 'は readings・currents・potential・flow と一緒に使います');
    out.atS = a;
  }
  return out;
}

function wave(o: Obj, path: string, stageOf: StageOf): WaveFigure {
  const stage = stageOf(o.stage, `${path}.stage`, 'wave');
  if (o.show !== 'fixed' && o.show !== 'reference') fail(`${path}.show`, "は 'fixed' か 'reference' でなければなりません");
  const out: WaveFigure = { kind: 'wave', stage: stage.id, show: o.show };
  const parts = baseBoard(stage, o.show).parts;
  editFields(o, path, stage, parts, new Set(parts.map((p) => p.id)), out);
  let chosen = stage.probes;
  if (o.probes !== undefined) {
    const list = arr(o.probes, `${path}.probes`);
    if (list.length === 0) fail(`${path}.probes`, 'は 1 つ以上必要です');
    const labels = list.map((x, i) => str(x, `${path}.probes[${i}]`));
    chosen = labels.flatMap((l, i) => {
      const p = stage.probes.find((q) => q.label === l);
      if (p) return [p];
      if (!stageMarkers(stage).some((m) => m.label === l)) return fail(`${path}.probes[${i}]`, `の ${l} がステージ ${stage.id} の測定点にも印にもありません`);
      return []; // 印は電圧
    });
    out.probes = labels;
  }
  if (new Set(chosen.map((p) => p.kind)).size > 1) fail(`${path}.probes`, 'は電圧と電流を混ぜられません');
  if (o.fromS !== undefined) out.fromS = waveFromS(o.fromS, `${path}.fromS`, stage.durationS);
  if (o.toS !== undefined) {
    const toS = num(o.toS, `${path}.toS`);
    if (!(toS > (out.fromS ?? 0) && toS <= stage.durationS)) fail(`${path}.toS`, `は ${out.fromS ?? 0} 秒より大きく ${stage.durationS} 秒以下でなければなりません`);
    out.toS = toS;
  }
  if ((o.yFrom === undefined) !== (o.yTo === undefined)) fail(`${path}.yFrom`, 'と yTo は一緒に付けます');
  if (o.yFrom !== undefined && o.yTo !== undefined) {
    out.yFrom = num(o.yFrom, `${path}.yFrom`);
    out.yTo = num(o.yTo, `${path}.yTo`);
    if (!(out.yFrom < out.yTo)) fail(`${path}.yTo`, `は yFrom(${out.yFrom})より大きくなければなりません`);
  }
  const endS = out.toS ?? stage.durationS;
  if (o.marks !== undefined) {
    const list = arr(o.marks, `${path}.marks`);
    if (list.length > 4) fail(`${path}.marks`, 'は 4 個までです');
    out.marks = list.map((m, i) => waveMark(m, `${path}.marks[${i}]`, endS, out.fromS ?? 0));
  }
  const drawn: DrawnLines = { names: out.probes ?? stage.probes.map((p) => p.label), fromS: out.fromS ?? 0, durationS: endS };
  if (o.tangents !== undefined) out.tangents = waveList(o.tangents, `${path}.tangents`, 3, (v, p) => waveTangent(v, p, drawn));
  if (o.areas !== undefined) out.areas = waveList(o.areas, `${path}.areas`, 2, (v, p) => waveArea(v, p, drawn));
  if (o.spans !== undefined) out.spans = waveList(o.spans, `${path}.spans`, 2, (v, p) => waveSpan(v, p, drawn));
  if (o.dtS !== undefined) {
    const dtS = num(o.dtS, `${path}.dtS`);
    if (!ALLOWED_DT_S.includes(dtS)) fail(`${path}.dtS`, `は ${ALLOWED_DT_S.join('・')} のどれかでなければなりません`);
    out.dtS = dtS;
  }
  return out;
}

/** 接線・塗りが使う、図の線の名前と描く時間の範囲 */
interface DrawnLines {
  names: readonly string[];
  fromS: number;
  durationS: number;
}

function waveList<T>(v: unknown, path: string, max: number, one: (item: unknown, path: string) => T): T[] {
  const list = arr(v, path);
  if (list.length < 1 || list.length > max) fail(path, `は 1〜${max} 個でなければなりません`);
  return list.map((x, i) => one(x, `${path}[${i}]`));
}

function waveProbe(v: unknown, path: string, drawn: DrawnLines): string {
  const probe = str(v, path);
  if (!drawn.names.includes(probe)) fail(path, `の ${probe} は図が描く線(${drawn.names.join('・')})にありません`);
  return probe;
}

function waveTime(v: unknown, path: string, drawn: DrawnLines): number {
  const t = num(v, path);
  if (t < drawn.fromS || t > drawn.durationS) fail(path, `は ${drawn.fromS}〜${drawn.durationS} 秒でなければなりません`);
  return t;
}

/** 図の中の短い札(省ける。16 文字まで) */
function waveText(v: unknown, path: string): { text?: string } {
  if (v === undefined) return {};
  const text = str(v, path);
  if ([...text].length > 16) fail(path, 'は 16 文字までです');
  return { text };
}

function waveTangent(v: unknown, path: string, drawn: DrawnLines): WaveTangent {
  const o = obj(v, path);
  return { probe: waveProbe(o.probe, `${path}.probe`, drawn), t: waveTime(o.t, `${path}.t`, drawn), ...waveText(o.text, `${path}.text`) };
}

function waveArea(v: unknown, path: string, drawn: DrawnLines): WaveArea {
  const o = obj(v, path);
  const from = waveTime(o.from, `${path}.from`, drawn);
  const to = waveTime(o.to, `${path}.to`, drawn);
  if (!(from < to)) fail(`${path}.to`, `は from(${from})より大きくなければなりません`);
  return { probe: waveProbe(o.probe, `${path}.probe`, drawn), from, to, ...waveText(o.text, `${path}.text`) };
}

function waveSpan(v: unknown, path: string, drawn: DrawnLines): WaveSpan {
  const o = obj(v, path);
  const from = num(o.from, `${path}.from`);
  const to = num(o.to, `${path}.to`);
  if (!(from < to)) fail(`${path}.to`, `は from(${from})より大きくなければなりません`);
  return { t: waveTime(o.t, `${path}.t`, drawn), from, to, ...waveText(o.text, `${path}.text`) };
}

/** 波形の図・「動かす」の fromS(0 より大きく durationS より小さい) */
export function waveFromS(v: unknown, path: string, durationS: number): number {
  const f = num(v, path);
  if (!(f > 0 && f < durationS)) fail(path, `は 0 より大きく ${durationS} 秒より小さくなければなりません`);
  return f;
}

function waveMark(v: unknown, path: string, durationS: number, fromS: number): WaveMark {
  const o = obj(v, path);
  const text = str(o.text, `${path}.text`);
  if ([...text].length > 16) fail(`${path}.text`, 'は 16 文字までです');
  if (o.t === undefined && o.v === undefined) fail(path, 'は t か v の少なくとも一方が必要です');
  const out: WaveMark = { text };
  if (o.t !== undefined) {
    const t = num(o.t, `${path}.t`);
    if (t < fromS || t > durationS) fail(`${path}.t`, `は ${fromS}〜${durationS} 秒でなければなりません`);
    out.t = t;
  }
  if (o.v !== undefined) out.v = num(o.v, `${path}.v`);
  return out;
}

function levels(o: Obj, path: string): LevelsFigure {
  const pts = arr(o.points, `${path}.points`);
  if (pts.length < 2 || pts.length > 5) fail(`${path}.points`, 'は 2〜5 個でなければなりません');
  const points = pts.map((x, i) => {
    const q = obj(x, `${path}.points[${i}]`);
    const v = num(q.v, `${path}.points[${i}].v`);
    if (v < 0) fail(`${path}.points[${i}].v`, 'は 0 以上でなければなりません');
    const point: { label: string; v: number; hide?: true } = { label: str(q.label, `${path}.points[${i}].label`), v };
    if (optTrue(q.hide, `${path}.points[${i}].hide`)) point.hide = true;
    return point;
  });
  const out: LevelsFigure = { kind: 'levels', points };
  if (o.steps !== undefined) {
    const steps = arr(o.steps, `${path}.steps`);
    if (steps.length !== points.length - 1) fail(`${path}.steps`, `は ${points.length - 1} 個でなければなりません`);
    out.steps = steps.map((s, i) => {
      if (typeof s !== 'string') fail(`${path}.steps[${i}]`, 'は文字列でなければなりません');
      return s as string;
    });
  }
  if (o.parts !== undefined) {
    const parts = arr(o.parts, `${path}.parts`);
    if (parts.length !== points.length - 1) fail(`${path}.parts`, `は ${points.length - 1} 個でなければなりません`);
    out.parts = parts.map((x, i) => {
      if (x !== '' && !LEVEL_PARTS.includes(x as LevelPart)) fail(`${path}.parts[${i}]`, `は ${LEVEL_PARTS.join('・')} か空の文字列でなければなりません`);
      return x as LevelPart | '';
    });
  }
  return out;
}

export function figure(v: unknown, path: string, stageOf: StageOf = lessonStage): LessonFigure {
  const o = obj(v, path);
  if (o.kind !== 'pair') return single(o, path, stageOf);
  const list = arr(o.figures, `${path}.figures`);
  if (list.length !== 2) fail(`${path}.figures`, 'はちょうど 2 個でなければなりません');
  const figures = list.map((x, i) => {
    const f = obj(x, `${path}.figures[${i}]`);
    if (f.kind === 'pair') fail(`${path}.figures[${i}].kind`, 'に pair は入れられません');
    return single(f, `${path}.figures[${i}]`, stageOf);
  });
  const out: PairFigure = { kind: 'pair', figures: [figures[0]!, figures[1]!] };
  if (o.caption !== undefined) out.caption = rich(o.caption, `${path}.caption`);
  return out;
}

function single(o: Obj, path: string, stageOf: StageOf): SingleFigure {
  let out: SingleFigure;
  switch (o.kind) {
    case 'circuit':
      out = circuit(o, path, stageOf);
      break;
    case 'wave':
      out = wave(o, path, stageOf);
      break;
    case 'levels':
      out = levels(o, path);
      break;
    case 'table':
      out = tableOf(o, path);
      break;
    case 'symbol':
      out = symbolFigure(o, path);
      break;
    case 'plot':
      out = plotFigure(o, path);
      break;
    case 'phasor':
      out = phasorFigure(o, path);
      break;
    case 'bode':
      out = bodeFigure(o, path);
      break;
    case 'poles':
      out = polesFigure(o, path);
      break;
    case 'response':
      out = responseFigure(o, path);
      break;
    case 'spectrum':
      out = spectrumFigure(o, path, stageOf);
      break;
    case 'blocks':
      out = blocksFigure(o, path);
      break;
    case 'illust': {
      const name = str(o.name, `${path}.name`);
      if (!illustNames().includes(name)) fail(`${path}.name`, `の挿し絵 ${name} がありません`);
      out = { kind: 'illust', name, alt: str(o.alt, `${path}.alt`) };
      break;
    }
    default:
      return fail(`${path}.kind`, 'は circuit・wave・levels・illust・table・symbol・plot・phasor・bode・poles・response・spectrum・blocks・pair のどれかでなければなりません');
  }
  if (o.caption !== undefined) out.caption = rich(o.caption, `${path}.caption`);
  return out;
}
