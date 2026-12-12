// オシロでテニス(T304、純粋)。横から見たコートの模型。DOM・時刻の関数には触れない。
// 座標はコートの幅が −1〜1(左が自分、右がコンピュータ、ネットは x = 0)・高さが 0〜1。時間は秒。
// 乱数は引数 `rng`(0 以上 1 未満)で受けるので、テストで打ち損じるか・どこへ返すかを決められる。

export type Side = 'player' | 'cpu';
export type PointReason = 'double' | 'out' | 'net' | 'short' | 'miss';

export interface TennisBall {
  x: number;
  y: number;
  vx: number;
  vy: number;
}

export interface TennisState {
  /** wait: 次のサーブを待つ(球は転がるだけ)・play: ラリー中・over: 試合が終わった */
  phase: 'wait' | 'play' | 'over';
  ball: TennisBall;
  /** 最後に打った側(サーブも打った扱い)。 */
  lastHitter: Side | null;
  /** 最後に打たれてから、受ける側のコートではねた回数。 */
  bounces: number;
  /** 自分がこの飛来で打てるか(コンピュータが打ってから、まだ打っていない)。 */
  canHit: boolean;
  /** コンピュータの構え: pending まだ決めていない・let 外へ出る球を見送る・miss 打ち損じる・done 打った */
  cpuPlan: 'pending' | 'let' | 'miss' | 'done';
  score: Record<Side, number>;
  /** いまのラリー(打った回数。サーブは数えない)と、この試合の最長。 */
  rally: number;
  best: number;
  server: Side;
  /** 次のサーブまでの残り(秒)。 */
  serveIn: number;
  winner: Side | null;
}

export type TennisEvent =
  | { kind: 'serve'; by: Side }
  | { kind: 'hit'; by: Side }
  | { kind: 'bounce' }
  | { kind: 'whiff' }
  | { kind: 'net' }
  | { kind: 'point'; by: Side; reason: PointReason }
  | { kind: 'over'; winner: Side };

// ---- 数値(遊んで決めた初期値。テストは振る舞いで確かめる) ----
export const GRAVITY = 2.2;
/** 地面ではね返る係数。 */
export const BOUNCE = 0.78;
/** はねるたびに横の速さが残る割合。 */
export const BOUNCE_SLIDE = 0.86;
export const NET_HEIGHT = 0.16;
export const BALL_RADIUS = 0.022;
export const WIN_POINTS = 5;
export const SERVE_WAIT = 1;
/** コンピュータがこの x より右へ来た球を打つ。 */
export const CPU_REACH = 0.55;
const SUBSTEP = 1 / 120;

export function createTennis(server: Side = 'cpu'): TennisState {
  return {
    phase: 'wait',
    ball: serveSpot(server),
    lastHitter: null,
    bounces: 0,
    canHit: false,
    cpuPlan: 'done',
    score: { player: 0, cpu: 0 },
    rally: 0,
    best: 0,
    server,
    serveIn: SERVE_WAIT,
    winner: null,
  };
}

function serveSpot(side: Side): TennisBall {
  return { x: side === 'player' ? -0.86 : 0.86, y: 0.42, vx: 0, vy: 0 };
}

/** 高さ y から、時間 T のあとに x = tx の地面へ落ちる初速。ネットを越えなければ T を伸ばす。 */
export function launchTo(from: { x: number; y: number }, tx: number, flight: number): { vx: number; vy: number } {
  let t = flight;
  for (let i = 0; i < 10; i++) {
    const vx = (tx - from.x) / t;
    const vy = (GRAVITY * t * t * 0.5 - from.y) / t;
    const tNet = -from.x / vx; // ネット(x = 0)に着く時刻
    const yNet = from.y + vy * tNet - GRAVITY * tNet * tNet * 0.5;
    const crosses = tNet > 0 && tNet < t;
    if (!crosses || yNet > NET_HEIGHT + 0.08) return { vx, vy };
    t *= 1.12;
  }
  return { vx: (tx - from.x) / t, vy: (GRAVITY * t * t * 0.5 - from.y) / t };
}

/** 地面に落ちる x(いまの速さのまま)。 */
export function landingX(b: TennisBall): number {
  const t = (b.vy + Math.sqrt(b.vy * b.vy + 2 * GRAVITY * Math.max(0, b.y))) / GRAVITY;
  return b.x + b.vx * t;
}

/** コンピュータが打ち損じる確率。ラリーが長いほど・球が速いほど上がる(最初はほぼ返し、10 回を超えるとだいぶ外す)。 */
export function cpuMissChance(rally: number, speed: number): number {
  const p = 0.04 + 0.06 * Math.max(0, rally - 3) + 0.3 * Math.max(0, speed - 1.5);
  return Math.min(0.92, p);
}

/** 自分が打つ球: ボールが高いほど速く低い球、低いほど高く上がる球。 */
export function playerShot(b: TennisBall): { vx: number; vy: number } {
  const h = Math.min(1, Math.max(0, b.y));
  const speed = 1.25 + 0.45 * h;
  const angle = ((50 - 30 * h) * Math.PI) / 180;
  return { vx: speed * Math.cos(angle), vy: speed * Math.sin(angle) };
}

const sideOf = (x: number): Side => (x < 0 ? 'player' : 'cpu');
const other = (s: Side): Side => (s === 'player' ? 'cpu' : 'player');

function awardPoint(s: TennisState, by: Side, reason: PointReason, out: TennisEvent[]): void {
  s.score[by] += 1;
  s.phase = 'wait';
  s.canHit = false;
  s.server = other(by);
  s.serveIn = SERVE_WAIT;
  out.push({ kind: 'point', by, reason });
  if (s.score[by] >= WIN_POINTS) {
    s.phase = 'over';
    s.winner = by;
    out.push({ kind: 'over', winner: by });
  }
}

function registerHit(s: TennisState, by: Side): void {
  s.lastHitter = by;
  s.bounces = 0;
  s.rally += 1;
  s.best = Math.max(s.best, s.rally);
  s.canHit = by === 'cpu';
  s.cpuPlan = by === 'player' ? 'pending' : 'done';
}

function serve(s: TennisState, rng: () => number, out: TennisEvent[]): void {
  const by = s.server;
  s.ball = serveSpot(by);
  const target = by === 'player' ? 0.3 + 0.5 * rng() : -(0.3 + 0.5 * rng());
  const v = launchTo(s.ball, target, 1.5 + 0.3 * rng());
  s.ball.vx = v.vx;
  s.ball.vy = v.vy;
  s.phase = 'play';
  s.rally = 0;
  s.bounces = 0;
  s.lastHitter = by;
  s.canHit = by === 'cpu';
  s.cpuPlan = by === 'player' ? 'pending' : 'done';
  out.push({ kind: 'serve', by });
}

/** コンピュータが球を打ち返す(狙いは自分のコートのどこか)。 */
function cpuReturn(s: TennisState, rng: () => number, out: TennisEvent[]): void {
  const b = s.ball;
  const target = -(0.25 + 0.65 * rng());
  const flight = 1.6 - 0.8 * Math.min(1, Math.max(0, b.y)) + 0.2 * rng();
  const v = launchTo(b, target, Math.max(0.6, flight));
  b.vx = v.vx;
  b.vy = v.vy;
  registerHit(s, 'cpu');
  out.push({ kind: 'hit', by: 'cpu' });
}

function cpuDecide(s: TennisState, rng: () => number, out: TennisEvent[]): void {
  const b = s.ball;
  if (s.bounces === 0 && landingX(b) > 1) {
    s.cpuPlan = 'let'; // 外へ落ちる球は見送る
    return;
  }
  if (rng() < cpuMissChance(s.rally, Math.hypot(b.vx, b.vy))) {
    s.cpuPlan = 'miss';
    return;
  }
  cpuReturn(s, rng, out);
}

/** 1 回分(SUBSTEP)の動き。 */
function advance(s: TennisState, dt: number, rng: () => number, out: TennisEvent[]): void {
  const b = s.ball;
  const prevX = b.x;
  b.vy -= GRAVITY * dt;
  b.x += b.vx * dt;
  b.y += b.vy * dt;
  const playing = s.phase === 'play';

  // 地面ではねる
  if (b.y <= 0 && b.vy < 0) {
    b.y = 0;
    b.vy = -b.vy * BOUNCE;
    b.vx *= BOUNCE_SLIDE;
    if (Math.abs(b.vy) < 0.05) b.vy = 0;
    if (playing) {
      out.push({ kind: 'bounce' });
      const side = sideOf(b.x);
      if (s.lastHitter !== null && side === s.lastHitter) {
        awardPoint(s, other(side), 'short', out); // 自分のコートで先にはねた
      } else if (s.cpuPlan === 'miss' && side === 'cpu') {
        awardPoint(s, 'player', 'miss', out);
      } else {
        s.bounces += 1;
        if (s.bounces >= 2 && s.lastHitter !== null) awardPoint(s, s.lastHitter, 'double', out);
      }
    }
  }
  if (!playing && b.y === 0 && b.vy === 0) {
    b.vx *= 1 - Math.min(1, 2 * dt); // 点が入ったあとは転がって止まる
    if (Math.abs(b.vx) < 0.02) b.vx = 0;
  }

  // ネット
  if (playing && (prevX < 0) !== (b.x < 0) && b.y < NET_HEIGHT) {
    out.push({ kind: 'net' });
    b.x = prevX < 0 ? -0.001 : 0.001;
    b.vx *= -0.2;
    if (s.lastHitter !== null) awardPoint(s, other(s.lastHitter), 'net', out);
  }

  // 端から出る
  if (s.phase === 'play') {
    if (b.x < -1) awardPoint(s, 'cpu', 'out', out);
    else if (b.x > 1) awardPoint(s, s.cpuPlan === 'miss' ? 'player' : 'cpu', s.cpuPlan === 'miss' ? 'miss' : 'out', out);
  }

  // コンピュータの番
  if (s.phase === 'play' && s.lastHitter === 'player' && s.cpuPlan === 'pending' && b.x >= CPU_REACH) cpuDecide(s, rng, out);
}

/** dt 秒進める。起きたこと(音・表示用)を順に返す。 */
export function step(s: TennisState, dt: number, rng: () => number): TennisEvent[] {
  const out: TennisEvent[] = [];
  if (s.phase === 'over' && s.ball.y === 0 && s.ball.vy === 0 && s.ball.vx === 0) return out;
  let left = Math.max(0, dt);
  while (left > 1e-9) {
    const d = Math.min(SUBSTEP, left);
    left -= d;
    if (s.phase === 'wait') {
      s.serveIn -= d;
      if (s.serveIn <= 0) {
        serve(s, rng, out);
        continue;
      }
    }
    advance(s, d, rng, out);
  }
  return out;
}

/** 自分が打つ(押す・スペース)。打てなければ空振り(ラリー中だけ音を返す)。 */
export function hit(s: TennisState): TennisEvent[] {
  if (s.phase !== 'play') return [];
  if (!s.canHit || s.ball.x >= 0) return [{ kind: 'whiff' }];
  const v = playerShot(s.ball);
  s.ball.vx = v.vx;
  s.ball.vy = v.vy;
  registerHit(s, 'player');
  return [{ kind: 'hit', by: 'player' }];
}
