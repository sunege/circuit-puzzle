// 実験室(T72): 目標なしで自由に組んで波形を見る面。allStages() には入れない。
import { BATTERY_VALUES, INDUCTOR_VALUES, LAB_CAPACITOR_VALUES } from '../board/eseries';
import { bodyPositions, terminalPositions } from '../board/model';
import type { BoardState, GridPoint, PlacedPart } from '../board/model';
import { DEFAULT_KEYBOARD_PARAMS } from '../board/keyboard';
import type { SourceParams } from '../sim/types';
import { formatDuration, formatHertz } from '../ui/format';
import type { StageDef } from './types';
import { validateStage } from './validate';

export const LAB_STAGE_ID = 900;

/** 実験室の測定点の最大数(T90)。 */
export const LAB_MAX_PROBES = 3;

/** 信号源の初期値。 */
export const LAB_DEFAULT_SOURCE: SourceParams = { wave: 'sine', amplitude: 5, hz: 1 };

/** 信号源の波の形・大きさ(V)・速さ(Hz)の選べる値。 */
export const LAB_AMPLITUDES: readonly number[] = [0.1, 0.2, 0.5, 1, 2, 5, 9];
export const LAB_HZS: readonly number[] = [0.5, 1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000];

/** 選べる値の一覧に、今の値がなければ足したもの(大きい順に並べ直す。回路例の 440 Hz・±9 V などを選ばれた項目として出すため。T242)。 */
export function withCurrentValue(values: readonly number[], current: number | undefined): number[] {
  if (current === undefined || values.some((v) => Math.abs(v - current) <= 1e-12 * Math.abs(current))) return [...values];
  return [...values, current].sort((a, b) => a - b);
}

/** 足す波の速さの初めの値(T133): hz の 10 倍以上で最小の LAB_HZS。なければ最後。 */
export function defaultExtraHz(hz: number): number {
  return LAB_HZS.find((f) => f >= hz * 10) ?? LAB_HZS[LAB_HZS.length - 1];
}

/** 足す波の大きさを amplitude にした信号源(null なら extra を持たない形に。速さは今のものを保つ)。 */
export function withExtraAmplitude(params: SourceParams, amplitude: number | null): SourceParams {
  const { extra, ...rest } = params;
  if (amplitude === null) return rest;
  return { ...rest, extra: { amplitude, hz: extra?.hz ?? defaultExtraHz(params.hz), ...(extra?.mod ? { mod: extra.mod } : {}) } };
}

/** AM(T218)の声の速さの選べる値と、深さ(固定) */
export const LAB_MOD_HZS: readonly number[] = [100, 150, 200];
export const LAB_MOD_DEPTH = 0.5;

/** 主の波に AM をかけた信号源(null なら mod を持たない形に)。 */
export function withMod(params: SourceParams, hz: number | null): SourceParams {
  const { mod: _mod, ...rest } = params;
  return hz === null ? rest : { ...rest, mod: { depth: LAB_MOD_DEPTH, hz } };
}

/** 足す波に AM をかけた信号源(extra がなければ変えない。null なら extra.mod を持たない形に)。 */
export function withExtraMod(params: SourceParams, hz: number | null): SourceParams {
  if (!params.extra) return params;
  const { mod: _mod, ...rest } = params.extra;
  return { ...params, extra: hz === null ? rest : { ...rest, mod: { depth: LAB_MOD_DEPTH, hz } } };
}

/** 足す波の速さを hz にした信号源(extra がなければ変えない)。 */
export function withExtraHz(params: SourceParams, hz: number): SourceParams {
  return params.extra ? { ...params, extra: { ...params.extra, hz } } : params;
}

/** 実験室の設定(T91): 観測時間 [s] と盤の大きさ。 */
export interface LabSettings {
  durationS: number;
  cols: number;
  rows: number;
  /** 熱雑音(T139)。抵抗に熱雑音の電流源を並べる。なしは持たない */
  noise?: true;
  /** 計算の刻み [s]。回路例から開いたときだけ持つ(面の刻み)。あれば信号源に合わせず、これで解く。省くと labDtFor */
  dtS?: number;
  /** 音響モード(T269)。省くと通常。音に使える細かさで計算し、「▶ 発音」で鳴らす */
  mode?: 'audio';
  /** 音量の基準 [V]。この電圧を最大の音量にする。音響モードだけ。省くと自動(最大の振れでそろえる) */
  soundScaleV?: number;
}

/** 音響モードの計算の刻み [s](毎秒 2.5 万点)・観測時間の最大 [s]・観測時間と音量の基準の選べる値(T269)。 */
export const LAB_AUDIO_DT_S = 4e-5;
export const LAB_AUDIO_MAX_S = 4;
export const LAB_AUDIO_DURATIONS: readonly number[] = [0.01, 0.02, 0.05, 0.1, 0.2, 0.5, 1, 2, 4];
export const LAB_SOUND_SCALES: readonly number[] = [0.5, 1, 2.5, 5, 9];
export const LAB_DEFAULT_SOUND_SCALE_V = 2.5;

export const LAB_DURATIONS: readonly number[] = [0.01, 0.02, 0.05, 0.1, 0.2, 0.5, 1, 2, 5, 10, 20];
export const LAB_SIZES: readonly { cols: number; rows: number }[] = [
  { cols: 15, rows: 13 },
  { cols: 21, rows: 15 },
  { cols: 27, rows: 19 },
];
/** 実験室で受けるインダクタの値(T242): 候補に、AM ラジオの面の固定部品 88 µH を足したもの(トレイには出さない)。 */
export const LAB_INDUCTOR_VALUES: readonly number[] = [8.8e-5, ...INDUCTOR_VALUES];
/** 実験室で受ける電池の値(T310): 候補に、DC-DC のボスの基準の 2.5 V を足したもの(トレイには出さない)。 */
export const LAB_BATTERY_VALUES: readonly number[] = [2.5, ...BATTERY_VALUES];

/** 回路例の刻みの下限 [s](AM ラジオの面の刻み)。 */
export const LAB_MIN_DT = 2e-7;
export const DEFAULT_LAB_SETTINGS: LabSettings = { durationS: 2, cols: 15, rows: 13 };

/** 観測時間に対する時間刻み(1 万ステップ)。 */
export function labDtOf(durationS: number): number {
  return durationS / 10000;
}

/** 実験室の計算のステップ数の上限(T124)。 */
export const LAB_MAX_STEPS = 100000;

/** 盤の信号源(acSource)の周波数の最大 [Hz](extra.hz も含む)。信号源がなければ 0。 */
export function labSourceHzMax(board: BoardState): number {
  let max = 0;
  for (const p of board.parts) {
    if (p.type === 'keyboard') max = Math.max(max, p.params?.hz ?? DEFAULT_KEYBOARD_PARAMS.hz); // 鍵盤(T283)
    if (p.type !== 'acSource') continue;
    const params = p.params ?? LAB_DEFAULT_SOURCE;
    max = Math.max(max, params.hz, params.extra?.hz ?? 0);
  }
  return max;
}

/** デューティ比が 50% でない方形波の信号源の、周波数と幅の狭いほうの時間 [s](T389)。 */
function pulses(board: BoardState): { hz: number; narrowS: number }[] {
  return board.parts.flatMap(({ type, params }) => {
    const duty = params?.duty ?? 0.5;
    if (type !== 'acSource' || params?.wave !== 'square' || duty === 0.5) return [];
    return [{ hz: params.hz, narrowS: Math.min(duty, 1 - duty) / params.hz }];
  });
}

/** 実験室の計算の刻み [s](T124)。信号源の 1 周期を 40 点で取る(デューティ比が 50% でない方形波は 1 周期 200 点・狭いほうを 20 点、T389)。上限 LAB_MAX_STEPS ステップ、細かくても durationS / 10000 まで。 */
export function labDtFor(durationS: number, board: BoardState): number {
  const hz = labSourceHzMax(board);
  const fine = Math.min(hz > 0 ? 1 / (40 * hz) : Infinity, ...pulses(board).map((p) => Math.min(1 / (200 * p.hz), p.narrowS / 20)));
  return Math.max(durationS / LAB_MAX_STEPS, Math.min(durationS / 10000, fine));
}

/** 1 周期の点が 10 未満で、細かく計算しきれないときの注意。それ以外は null。 */
export function labCoarseNote(durationS: number, board: BoardState, fixedDtS?: number): string | null {
  const hz = labSourceHzMax(board);
  if (hz <= 0) return null;
  const dt = fixedDtS ?? labDtFor(durationS, board);
  const points = 1 / (hz * dt);
  const thin = pulses(board).reduce<{ hz: number; narrowS: number } | null>((a, p) => (!a || p.narrowS < a.narrowS ? p : a), null);
  if (points >= 10 - 1e-9 && thin && thin.narrowS / dt < 10 - 1e-9)
    return `観測時間 ${formatDuration(durationS)} では ${formatHertz(thin.hz)} の方形波の幅を細かく計算しきれません(狭いほうが ${(thin.narrowS / dt).toFixed(1)} 点)。観測時間を短くしてください`;
  if (points >= 10 - 1e-9) return null;
  return `観測時間 ${formatDuration(durationS)} では ${formatHertz(hz)} の波を細かく計算しきれません(1 周期 ${points.toFixed(1)} 点)。観測時間を短くしてください`;
}

/** 音響モードの計算の刻み [s](T269): 4e-5 を上限に、信号源が速ければ labDtFor の細かさ。ステップ数は LAB_MAX_STEPS まで。 */
export function labAudioDt(durationS: number, board: BoardState): number {
  return Math.max(durationS / LAB_MAX_STEPS, Math.min(LAB_AUDIO_DT_S, labDtFor(durationS, board)));
}

/** 実験室の面の計算の刻み [s]: 刻みを固定した面(`labDtFixed`)はその dtS、音響モード(`labAudio`)は `labAudioDt`、ほかは信号源に合わせる `labDtFor`。 */
export function labStageDt(stage: Pick<StageDef, 'durationS' | 'dtS' | 'labDtFixed' | 'labAudio'>, board: BoardState): number {
  if (stage.labDtFixed && stage.dtS !== undefined) return stage.dtS;
  return stage.labAudio ? labAudioDt(stage.durationS, board) : labDtFor(stage.durationS, board);
}

/** 保存や入力から設定を読む。観測時間は正の有限の数(一覧にない値もよい)、盤の大きさは候補のどれか、形が違うものは undefined。 */
export function parseLabSettings(raw: unknown): LabSettings | undefined {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return undefined;
  const o = raw as Record<string, unknown>;
  const { durationS, cols, rows } = o;
  if (typeof durationS !== 'number' || typeof cols !== 'number' || typeof rows !== 'number') return undefined;
  if (!Number.isFinite(durationS) || !(durationS > 0)) return undefined;
  if (!LAB_SIZES.some((z) => z.cols === cols && z.rows === rows)) return undefined;
  if (o.noise !== undefined && o.noise !== true) return undefined;
  const out: LabSettings = { durationS, cols, rows };
  if (o.dtS !== undefined) {
    const dt = o.dtS;
    if (typeof dt !== 'number' || !Number.isFinite(dt) || dt < LAB_MIN_DT || Math.round(durationS / dt) > LAB_MAX_STEPS) return undefined;
    out.dtS = dt;
  }
  if (o.noise === true) out.noise = true;
  if (o.mode !== undefined) {
    if (o.mode !== 'audio' || durationS > LAB_AUDIO_MAX_S) return undefined;
    out.mode = 'audio';
  }
  if (o.soundScaleV !== undefined) {
    const v = o.soundScaleV;
    if (out.mode !== 'audio' || typeof v !== 'number' || !Number.isFinite(v) || !(v > 0)) return undefined;
    out.soundScaleV = v;
  }
  return out;
}

/** 設定から実験室の面を作る(検証済み)。 */
export function labStageFor(settings: LabSettings): StageDef {
  const { durationS, cols, rows } = settings;
  return validateStage({
    ...(settings.dtS !== undefined ? { labDtFixed: true } : {}),
    ...(settings.mode === 'audio' ? { labAudio: true } : {}),
    id: LAB_STAGE_ID,
    lab: true,
    ...(settings.noise ? { thermalNoise: true } : {}),
    title: '実験室',
    goal: '自由に回路を組んで波形を見る', // 目標の帯は出さない(盤を広くする)
    durationS,
    dtS: settings.dtS ?? labDtOf(durationS),
    judge: { type: 'waveform', tolerance: 0.05 },
    board: { cols, rows },
    markers: [
      { label: 'OUT1', x: cols - 3, y: rows - 10 },
      { label: 'OUT2', x: cols - 3, y: rows - 5 },
      { label: 'OUT3', x: cols - 3, y: rows - 3 },
    ],
    ground: { y: rows - 1 },
    allowedValues: { battery: [...LAB_BATTERY_VALUES], capacitor: [...LAB_CAPACITOR_VALUES], inductor: [...LAB_INDUCTOR_VALUES] }, // 実験室のコンデンサは 1 nF〜(T92)・インダクタは AM ラジオの 88 µH も(T242)・電池は 2.5 V も(T310)
    fixedParts: [],
    probes: [
      { kind: 'voltage', marker: 'OUT1', label: 'OUT1' },
      { kind: 'voltage', marker: 'OUT2', label: 'OUT2' },
      { kind: 'voltage', marker: 'OUT3', label: 'OUT3' },
    ],
    hints: ['部品を置いて線でつなぎ、測定点につないで「出力」を押します。電池と信号源もトレイから置けます。信号源を選んで「設定」で、波の形・大きさ・速さを変えられます。'],
    circuitName: '実験室',
    reference: { parts: [], wires: [] },
  });
}

/** 実験室の既定の面(検証済み)。 */
export const LAB_STAGE: StageDef = labStageFor(DEFAULT_LAB_SETTINGS);

/** 実験室の初めの盤面(保存がないとき): 電池 9 V と信号源。どちらもふつうの部品(動かす・消す・値を変える・設定ができる)。 */
export function labInitialBoard(settings: LabSettings = DEFAULT_LAB_SETTINGS): BoardState {
  const { rows } = settings;
  return {
    parts: [
      { id: 'p1', type: 'battery', x: 0, y: rows - 5, rot: 90, value: 9 },
      { id: 'p2', type: 'acSource', x: 3, y: rows - 3, rot: 90, params: { ...LAB_DEFAULT_SOURCE } },
    ],
    wires: [],
    markerOff: ['OUT3'], // 初めの測定点は OUT1・OUT2 の 2 つ(T90)
  };
}

/**
 * 古い実験室の盤面(T72〜T88: 固定の電池 b1・信号源 v1)を、ふつうの部品の盤面に移す。
 * b1・v1 の `fixed` を外し、v1 の params は source(古いセーブの `lab.source`)があればそれにする。変わらなければ同じ参照。
 */
export function migrateLabBoard(board: BoardState, source?: SourceParams): BoardState {
  let changed = board.markerOff === undefined; // T89 より前の保存: 測定点は OUT1・OUT2 の 2 つ(T90)
  const parts = board.parts.map((p): PlacedPart => {
    const old = (p.id === 'b1' && p.type === 'battery') || (p.id === 'v1' && p.type === 'acSource');
    if (!old || !p.fixed) return p;
    changed = true;
    const { fixed: _fixed, ...rest } = p;
    return p.id === 'v1' && source ? { ...rest, params: { ...source } } : rest;
  });
  return changed ? { ...board, parts, markerOff: board.markerOff ?? ['OUT3'] } : board;
}

/** 盤の大きさに入らない部品・線を捨てる(設定で盤が小さくなったとき。入っていれば同じ参照)。 */
export function fitLabBoard(board: BoardState, settings: LabSettings): BoardState {
  const inside = (p: GridPoint): boolean => p.x >= 0 && p.x < settings.cols && p.y >= 0 && p.y < settings.rows;
  const parts = board.parts.filter((p) => bodyPositions(p).every(inside) && terminalPositions(p).every(inside));
  const wires = board.wires.filter((w) => inside(w.from) && inside(w.to));
  if (parts.length === board.parts.length && wires.length === board.wires.length) return board;
  return { ...board, parts, wires };
}
