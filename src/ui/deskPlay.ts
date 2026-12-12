// 動く机の飾り(T301、純粋)。飾りごとの「その場かぎりの状態」と、押したときの変化・時間で変わる分・様子の行の文。
// DOM にも時計にも触れない(時刻 `now`(ms)は引数で受ける)。T302(真空管・オシロ・トロフィー・連鎖)・T303(テスター)は、
// `DeskPlay` に状態を足し、`PRESSES`・`LINES`・`CHANGES`・`viewOf` に 1 行ずつ足す。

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

/** 飾りごとの状態(ホームを開いている間だけ。保存しない)。 */
export interface DeskPlay {
  mug: { left: number; filledAt: number };
  plant: { presses: number[]; wiltUntil: number };
  iron: { level: number; lastAt: number };
  board: { leds: number; flowUntil: number };
}

export function createDeskPlay(now: number): DeskPlay {
  return {
    mug: { left: MUG_SIPS, filledAt: now },
    plant: { presses: [], wiltUntil: 0 },
    iron: { level: 0, lastAt: now },
    board: { leds: 0, flowUntil: 0 },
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
  | 'board-reset';

export interface PressResult {
  event: DeskEvent;
  /** 押した直後の様子の行(ポップオーバーの本文の下)。 */
  line: string;
}

/** 数え方(クリアした面の数と、一覧に並ぶ面の数)。 */
export interface DeskProgress {
  cleared: number;
  total: number;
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
};

const LINES: Record<string, Line> = {
  'desk-mug': mugLine,
  'desk-plant': plantLine,
  'desk-iron': (p, now) => ironLine(ironLevel(p, now)),
  'desk-breadboard': (p) => boardLine(p),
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
};

/** 飾りを押す。動かない飾り(まだ動きのないもの)は null。 */
export function pressDesk(id: string, p: DeskPlay, now: number, prog: DeskProgress): PressResult | null {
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
}

export function deskView(p: DeskPlay, now: number, prog: DeskProgress): DeskView {
  return {
    mug: { level: p.mug.left, hot: mugHot(p, now) },
    plant: { stage: plantStage(prog.cleared, prog.total), wilted: plantWilted(p, now) },
    iron: { level: ironLevel(p, now) },
    board: { leds: p.board.leds, flowing: boardFlowing(p, now) },
  };
}
