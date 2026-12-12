// 動く机の飾り(T301・T302、純粋)。飾りごとの「その場かぎりの状態」と、押したときの変化・時間で変わる分・様子の行の文。
// DOM にも時計にも触れない(時刻 `now`(ms)は引数で受ける)。飾りを足すときは、
// `DeskPlay` に状態を足し、`PRESSES`・`LINES`・`CHANGES`・`deskView` に 1 行ずつ足す。
import { CHAIN_MS, chainSteps } from './deskChain';
import type { ChainStep } from './deskChain';

export const MUG_SIPS = 5;
/** マグは満たしてからこの時間(ms)で冷める。 */
export const MUG_COOL_MS = 180_000;
/** 植物: この時間(ms)の間に WILT_PRESSES 回押すとしおれる。 */
export const PLANT_WINDOW_MS = 10_000;
export const PLANT_WILT_PRESSES = 4;
/** しおれてから戻るまで(ms)。 */
export const PLANT_WILT_MS = 5_000;
/** はんだごては押さないとこの時間(ms)ごとに 1 段冷める。 */
export const IRON_COOL_MS = 4_000;
export const IRON_MAX = 3;
/** はんだごての段ごとの温度(℃)。 */
export const IRON_TEMPS: readonly number[] = [25, 200, 280, 350];
export const BOARD_LEDS = 5;
/** 5 本そろったときの「流れる」時間(ms)。 */
export const BOARD_FLOW_MS = 2_000;
/** 真空管: 温まるまで・灯っている長さ(ms)。 */
export const TUBE_WARM_MS = 2_500;
export const TUBE_LIT_MS = 8_000;
/** 灯っている間にこの時間(ms)の中で TUBE_TAPS 回押すと、ひずむ。 */
export const TUBE_TAP_WINDOW_MS = 1_500;
export const TUBE_TAPS = 3;
export const TUBE_DISTORT_MS = 1_000;
/** オシロのリサジューが回る時間(ms)と、押すたびに進む比。 */
export const SCOPE_SPIN_MS = 4_000;
export const SCOPE_RATIOS: readonly (readonly [number, number])[] = [[1, 1], [1, 2], [2, 3], [3, 4]];

/** 飾りごとの状態(ホームを開いている間だけ。保存しない)。 */
export interface DeskPlay {
  mug: { left: number; filledAt: number };
  plant: { presses: number[]; wiltUntil: number };
  iron: { level: number; lastAt: number };
  board: { leds: number; flowUntil: number };
  tube: { onAt: number | null; taps: number[]; distortUntil: number };
  scope: { presses: number; spinUntil: number };
  chain: { startedAt: number | null };
  /** テスターの測るモード(T303。操作は deskTester.ts)。 */
  tester: { measuring: boolean };
}

export function createDeskPlay(now: number): DeskPlay {
  return {
    mug: { left: MUG_SIPS, filledAt: now },
    plant: { presses: [], wiltUntil: 0 },
    iron: { level: 0, lastAt: now },
    board: { leds: 0, flowUntil: 0 },
    tube: { onAt: null, taps: [], distortUntil: 0 },
    scope: { presses: 0, spinUntil: 0 },
    chain: { startedAt: null },
    tester: { measuring: false },
  };
}

/** 押して起きたこと。画面は動き(CSS)と音をこれで決める。 */
export type DeskEvent =
  | 'mug-sip'
  | 'mug-empty'
  | 'mug-refill'
  | 'plant-water'
  | 'plant-wilt'
  | 'plant-wilted'
  | 'iron-heat'
  | 'iron-sizzle'
  | 'board-led'
  | 'board-flow'
  | 'board-busy'
  | 'board-reset'
  | 'tube-on'
  | 'tube-warming'
  | 'tube-tap'
  | 'tube-distort'
  | 'scope-spin'
  | 'trophy-shine'
  | 'tester-on'
  | 'tester-read'
  | 'chain-start'
  | 'chain-busy';

export interface PressResult {
  event: DeskEvent;
  /** 押した直後の様子の行(ポップオーバーの本文の下)。 */
  line: string;
}

/** 保存から決まる値(クリアした面の数と一覧に並ぶ面の数・星・テニスの最長ラリー・飾りがそろっているか)。 */
export interface DeskProgress {
  cleared: number;
  total: number;
  /** 取った星の合計。 */
  stars?: number;
  tennisBest?: number;
  /** 飾りを全部持っている(トロフィーが連鎖になる)。 */
  full?: boolean;
}

// ---- マグカップ ----

/** 熱いか。空のときは冷めた扱いにしない(湯気のない空のカップ)。 */
export function mugHot(p: DeskPlay, now: number): boolean {
  return p.mug.left > 0 && now - p.mug.filledAt < MUG_COOL_MS;
}

function pressMug(p: DeskPlay, now: number): PressResult {
  const m = p.mug;
  if (m.left === 0) {
    m.left = MUG_SIPS;
    m.filledAt = now;
    return { event: 'mug-refill', line: 'おかわり！' };
  }
  m.left -= 1;
  return m.left === 0 ? { event: 'mug-empty', line: '空っぽ' } : { event: 'mug-sip', line: mugLine(p, now) };
}

function mugLine(p: DeskPlay, now: number): string {
  if (p.mug.left === 0) return '空っぽ';
  return mugHot(p, now) ? `あと ${p.mug.left} 口` : '冷めています';
}

// ---- 観葉植物 ----

/** 育つ段 0〜4(芽・葉 3・葉 5・つぼみ・花)。 */
export function plantStage(cleared: number, total: number): number {
  if (total > 0 && cleared >= total) return 4;
  if (cleared >= 80) return 3;
  if (cleared >= 50) return 2;
  if (cleared >= 20) return 1;
  return 0;
}

/** 次の段まであと何面か(花なら 0)。 */
export function plantFacesToNext(cleared: number, total: number): number {
  if (total > 0 && cleared >= total) return 0;
  const next = [20, 50, 80].find((t) => t > cleared && t < total) ?? total;
  return Math.max(0, next - cleared);
}

export function plantWilted(p: DeskPlay, now: number): boolean {
  return now < p.plant.wiltUntil;
}

function plantLine(p: DeskPlay, now: number, prog: DeskProgress): string {
  if (plantWilted(p, now)) return '水のやりすぎです';
  const n = plantFacesToNext(prog.cleared, prog.total);
  return n === 0 ? '満開' : `次の葉まで あと ${n} 面`;
}

function pressPlant(p: DeskPlay, now: number, prog: DeskProgress): PressResult {
  const pl = p.plant;
  if (plantWilted(p, now)) return { event: 'plant-wilted', line: plantLine(p, now, prog) };
  pl.presses = [...pl.presses.filter((t) => now - t <= PLANT_WINDOW_MS), now];
  if (pl.presses.length >= PLANT_WILT_PRESSES) {
    pl.presses = [];
    pl.wiltUntil = now + PLANT_WILT_MS;
    return { event: 'plant-wilt', line: plantLine(p, now, prog) };
  }
  return { event: 'plant-water', line: plantLine(p, now, prog) };
}

// ---- はんだごて ----

/** いまの段 0〜3(押さないと IRON_COOL_MS ごとに 1 段下がる)。 */
export function ironLevel(p: DeskPlay, now: number): number {
  const drop = Math.floor(Math.max(0, now - p.iron.lastAt) / IRON_COOL_MS);
  return Math.max(0, p.iron.level - drop);
}

function ironLine(level: number): string {
  return `${IRON_TEMPS[level] ?? IRON_TEMPS[0]} ℃`;
}

function pressIron(p: DeskPlay, now: number): PressResult {
  const level = ironLevel(p, now);
  p.iron.lastAt = now;
  if (level >= IRON_MAX) {
    p.iron.level = IRON_MAX;
    return { event: 'iron-sizzle', line: ironLine(IRON_MAX) };
  }
  p.iron.level = level + 1;
  return { event: 'iron-heat', line: ironLine(level + 1) };
}

// ---- ブレッドボード ----

export function boardFlowing(p: DeskPlay, now: number): boolean {
  return now < p.board.flowUntil;
}

function boardLine(p: DeskPlay): string {
  return `LED ${p.board.leds} / ${BOARD_LEDS}`;
}

function pressBoard(p: DeskPlay, now: number): PressResult {
  const b = p.board;
  if (boardFlowing(p, now)) return { event: 'board-busy', line: boardLine(p) };
  if (b.leds >= BOARD_LEDS) {
    b.leds = 0;
    return { event: 'board-reset', line: boardLine(p) };
  }
  b.leds += 1;
  if (b.leds === BOARD_LEDS) {
    b.flowUntil = now + BOARD_FLOW_MS;
    return { event: 'board-flow', line: boardLine(p) };
  }
  return { event: 'board-led', line: boardLine(p) };
}

// ---- 真空管 ----

export type TubePhase = 'off' | 'warm' | 'lit';

export function tubePhase(p: DeskPlay, now: number): TubePhase {
  if (p.tube.onAt === null) return 'off';
  const t = now - p.tube.onAt;
  if (t < TUBE_WARM_MS) return 'warm';
  return t < TUBE_WARM_MS + TUBE_LIT_MS ? 'lit' : 'off';
}

export function tubeDistorting(p: DeskPlay, now: number): boolean {
  return tubePhase(p, now) === 'lit' && now < p.tube.distortUntil;
}

const TUBE_LINES: Record<TubePhase, string> = { warm: '温めています', lit: '点灯中', off: '冷めています' };

function tubeLine(p: DeskPlay, now: number): string {
  return TUBE_LINES[tubePhase(p, now)];
}

function pressTube(p: DeskPlay, now: number): PressResult {
  const t = p.tube;
  const phase = tubePhase(p, now);
  if (phase === 'off') {
    t.onAt = now;
    t.taps = [];
    t.distortUntil = 0;
    return { event: 'tube-on', line: TUBE_LINES.warm };
  }
  if (phase === 'warm') return { event: 'tube-warming', line: TUBE_LINES.warm };
  if (now < t.distortUntil) return { event: 'tube-tap', line: TUBE_LINES.lit };
  t.taps = [...t.taps.filter((at) => now - at <= TUBE_TAP_WINDOW_MS), now];
  if (t.taps.length < TUBE_TAPS) return { event: 'tube-tap', line: TUBE_LINES.lit };
  t.taps = [];
  t.distortUntil = now + TUBE_DISTORT_MS;
  return { event: 'tube-distort', line: TUBE_LINES.lit };
}

function tubeChange(p: DeskPlay, now: number): number | null {
  const phase = tubePhase(p, now);
  if (p.tube.onAt === null || phase === 'off') return null;
  if (phase === 'warm') return p.tube.onAt + TUBE_WARM_MS;
  const off = p.tube.onAt + TUBE_WARM_MS + TUBE_LIT_MS;
  return tubeDistorting(p, now) ? Math.min(off, p.tube.distortUntil) : off;
}

// ---- オシロスコープ ----

export function scopeSpinning(p: DeskPlay, now: number): boolean {
  return now < p.scope.spinUntil;
}

/** いまの比(1 回目の押下が 1:1)。 */
export function scopeRatio(p: DeskPlay): readonly [number, number] {
  return SCOPE_RATIOS[(Math.max(1, p.scope.presses) - 1) % SCOPE_RATIOS.length] ?? [1, 1];
}

function scopeLine(prog: DeskProgress): string {
  return `最長ラリー ${prog.tennisBest ?? '—'}`;
}

function pressScope(p: DeskPlay, now: number, prog: DeskProgress): PressResult {
  p.scope.presses += 1;
  p.scope.spinUntil = now + SCOPE_SPIN_MS;
  return { event: 'scope-spin', line: scopeLine(prog) };
}

// ---- 金のトロフィーと、8 つそろったときの連鎖 ----

export function chaining(p: DeskPlay, now: number): boolean {
  return p.chain.startedAt !== null && now < p.chain.startedAt + CHAIN_MS;
}

/** いまの連鎖の、飾りごとの番が来る時刻(連鎖していなければ空)。 */
export function chainSchedule(p: DeskPlay, now: number): ChainStep[] {
  return chaining(p, now) && p.chain.startedAt !== null ? chainSteps(p.chain.startedAt) : [];
}

/** 連鎖を始める。各飾りの様子は、ここで元に戻しておく(マグは連鎖の終わりに満たした扱い)。 */
function startChain(p: DeskPlay, now: number): void {
  const fresh = createDeskPlay(now);
  fresh.mug.filledAt = now + CHAIN_MS;
  fresh.scope.presses = p.scope.presses;
  Object.assign(p, fresh);
  p.chain.startedAt = now;
}

function trophyLine(prog: DeskProgress): string {
  return `クリア ${prog.cleared} / ${prog.total}・★ ${prog.stars ?? 0}`;
}

function pressTrophy(p: DeskPlay, now: number, prog: DeskProgress): PressResult {
  if (!prog.full) return { event: 'trophy-shine', line: trophyLine(prog) };
  startChain(p, now);
  return { event: 'chain-start', line: '連鎖！' };
}

// ---- 飾りの表 ----

type Press = (p: DeskPlay, now: number, prog: DeskProgress) => PressResult;
type Line = (p: DeskPlay, now: number, prog: DeskProgress) => string;
/** 次に見た目が変わる時刻(なければ null)。 */
type Change = (p: DeskPlay, now: number) => number | null;

const PRESSES: Record<string, Press> = {
  'desk-mug': pressMug,
  'desk-plant': pressPlant,
  'desk-iron': pressIron,
  'desk-breadboard': pressBoard,
  'desk-tube': pressTube,
  'desk-scope': pressScope,
  'desk-trophy': pressTrophy,
};

const LINES: Record<string, Line> = {
  'desk-mug': mugLine,
  'desk-plant': plantLine,
  'desk-iron': (p, now) => ironLine(ironLevel(p, now)),
  'desk-breadboard': (p) => boardLine(p),
  'desk-tube': tubeLine,
  'desk-scope': (_p, _now, prog) => scopeLine(prog),
  'desk-trophy': (_p, _now, prog) => trophyLine(prog),
};

const CHANGES: Record<string, Change> = {
  'desk-mug': (p, now) => (mugHot(p, now) ? p.mug.filledAt + MUG_COOL_MS : null),
  'desk-plant': (p, now) => (plantWilted(p, now) ? p.plant.wiltUntil : null),
  'desk-iron': (p, now) => {
    const level = ironLevel(p, now);
    if (level === 0) return null;
    const drop = Math.floor((now - p.iron.lastAt) / IRON_COOL_MS) + 1;
    return p.iron.lastAt + drop * IRON_COOL_MS;
  },
  'desk-breadboard': (p, now) => (boardFlowing(p, now) ? p.board.flowUntil : null),
  'desk-tube': tubeChange,
  'desk-scope': (p, now) => (scopeSpinning(p, now) ? p.scope.spinUntil : null),
  'desk-trophy': (p, now) => (chaining(p, now) && p.chain.startedAt !== null ? p.chain.startedAt + CHAIN_MS : null),
};

/** 飾りを押す。動かない飾り(まだ動きのないもの)は null。連鎖の途中はどれを押しても何も起きない。 */
export function pressDesk(id: string, p: DeskPlay, now: number, prog: DeskProgress): PressResult | null {
  if (chaining(p, now)) return { event: 'chain-busy', line: '' };
  return PRESSES[id]?.(p, now, prog) ?? null;
}

/** 飾りの今の様子の行。ない飾りは null。 */
export function deskLine(id: string, p: DeskPlay, now: number, prog: DeskProgress): string | null {
  return LINES[id]?.(p, now, prog) ?? null;
}

/** 次に見た目が変わる時刻(ms)のうち一番早いもの。何もなければ null(タイマーを回さない)。 */
export function nextChangeAt(p: DeskPlay, now: number): number | null {
  let next: number | null = null;
  for (const change of Object.values(CHANGES)) {
    const t = change(p, now);
    if (t !== null && (next === null || t < next)) next = t;
  }
  return next;
}

/** 見た目に要る今の状態(画面が絵に当てる)。 */
export interface DeskView {
  mug: { level: number; hot: boolean };
  plant: { stage: number; wilted: boolean };
  iron: { level: number };
  board: { leds: number; flowing: boolean };
  tube: { phase: TubePhase; distort: boolean };
  scope: { spinning: boolean; ratio: readonly [number, number] };
}

export function deskView(p: DeskPlay, now: number, prog: DeskProgress): DeskView {
  return {
    mug: { level: p.mug.left, hot: mugHot(p, now) },
    plant: { stage: plantStage(prog.cleared, prog.total), wilted: plantWilted(p, now) },
    iron: { level: ironLevel(p, now) },
    board: { leds: p.board.leds, flowing: boardFlowing(p, now) },
    tube: { phase: tubePhase(p, now), distort: tubeDistorting(p, now) },
    scope: { spinning: scopeSpinning(p, now), ratio: scopeRatio(p) },
  };
}
