import { describe, expect, it } from 'vitest';
import {
  CPU_REACH,
  NET_HEIGHT,
  SERVE_WAIT,
  WIN_POINTS,
  cpuMissChance,
  createTennis,
  hit,
  landingX,
  playerShot,
  step,
} from './tennisModel';
import type { TennisEvent, TennisState } from './tennisModel';

const never = (): number => 0.999; // 打ち損じない(確率より大きい)
const always = (): number => 0; // 必ず打ち損じる(確率より小さい)
const mid = (): number => 0.5;

/** ラリー中の状態を直接作る。 */
function rally(patch: Omit<Partial<TennisState>, 'ball'> & { ball?: Partial<TennisState['ball']> } = {}): TennisState {
  const s = createTennis();
  s.phase = 'play';
  s.lastHitter = 'cpu';
  s.canHit = true;
  s.cpuPlan = 'done';
  const { ball, ...rest } = patch;
  Object.assign(s, rest);
  s.ball = { x: -0.5, y: 0.3, vx: -0.3, vy: 0, ...ball };
  return s;
}

const run = (s: TennisState, seconds: number, rng: () => number = mid): TennisEvent[] => {
  const all: TennisEvent[] = [];
  for (let t = 0; t < seconds; t += 1 / 60) all.push(...step(s, 1 / 60, rng));
  return all;
};
const points = (events: TennisEvent[]) => events.filter((e) => e.kind === 'point');

describe('サーブ', () => {
  it('最初は 1 s 待ってからコンピュータが出し、自分の側へ飛んでくる', () => {
    const s = createTennis();
    expect(s.phase).toBe('wait');
    expect(run(s, SERVE_WAIT - 0.1)).toEqual([]);
    const events = run(s, 0.2);
    expect(events).toContainEqual({ kind: 'serve', by: 'cpu' });
    expect(s.phase).toBe('play');
    expect(s.canHit).toBe(true);
    expect(s.ball.vx).toBeLessThan(0);
  });

  it('点を取られた側が出す(自分が失点するとサーブは自分から、自動で相手の側へ)', () => {
    const s = rally({ ball: { x: -0.95, y: 0.3, vx: -0.5, vy: 0 } });
    run(s, 0.3); // 左の端から出る → 自分の失点
    expect(s.score).toEqual({ player: 0, cpu: 1 });
    expect(s.server).toBe('player');
    const events = run(s, SERVE_WAIT + 0.1);
    expect(events).toContainEqual({ kind: 'serve', by: 'player' });
    expect(s.ball.vx).toBeGreaterThan(0);
    expect(s.canHit).toBe(false); // 自分のサーブは打ち返さない
  });

  it('コンピュータが失点するとコンピュータが出す', () => {
    const s = rally({ lastHitter: 'player', canHit: false, cpuPlan: 'miss', ball: { x: 0.7, y: 0.05, vx: 0.3, vy: -0.5 } });
    run(s, 0.2);
    expect(s.score.player).toBe(1);
    expect(s.server).toBe('cpu');
  });

  it('サーブは自動で、ラリーの数に入らない', () => {
    const s = createTennis('player');
    run(s, SERVE_WAIT + 0.1);
    expect(s.rally).toBe(0);
  });
});

describe('打つ', () => {
  it('自分の側にあるボールは打てる。同じ飛来で 2 回は打てない', () => {
    const s = rally();
    expect(hit(s)).toEqual([{ kind: 'hit', by: 'player' }]);
    expect(s.ball.vx).toBeGreaterThan(0);
    expect(s.canHit).toBe(false);
    expect(hit(s)).toEqual([{ kind: 'whiff' }]);
  });

  it('相手の側にあるときは打てない(空振り)', () => {
    const s = rally({ ball: { x: 0.4 } });
    const before = { ...s.ball };
    expect(hit(s)).toEqual([{ kind: 'whiff' }]);
    expect(s.ball).toEqual(before);
    expect(s.rally).toBe(0);
  });

  it('サーブを待っている間・試合のあとは何も起きない', () => {
    expect(hit(createTennis())).toEqual([]);
    const over = rally({ phase: 'over' });
    expect(hit(over)).toEqual([]);
  });

  it('高いところで打つほうが、低いところで打つより打ち出しの角度が低く、速い', () => {
    const angle = (y: number): number => {
      const v = playerShot({ x: -0.5, y, vx: 0, vy: 0 });
      return Math.atan2(v.vy, v.vx);
    };
    const speed = (y: number): number => Math.hypot(playerShot({ x: -0.5, y, vx: 0, vy: 0 }).vx, playerShot({ x: -0.5, y, vx: 0, vy: 0 }).vy);
    expect(angle(0.7)).toBeLessThan(angle(0.1));
    expect(speed(0.7)).toBeGreaterThan(speed(0.1));
    expect(angle(0.7)).toBeGreaterThan(0);
  });

  it('打つと、ラリーが 1 つ増え、この試合の最長になる', () => {
    const s = rally();
    hit(s);
    expect(s.rally).toBe(1);
    expect(s.best).toBe(1);
  });
});

describe('失点', () => {
  it('自分の側で 2 回はねると相手の点', () => {
    const s = rally({ ball: { x: -0.2, y: 0.4, vx: -0.2, vy: 0 } });
    const events = run(s, 3);
    expect(events.filter((e) => e.kind === 'bounce').length).toBe(2);
    expect(points(events)).toEqual([{ kind: 'point', by: 'cpu', reason: 'double' }]);
    expect(s.score).toEqual({ player: 0, cpu: 1 });
  });

  it('自分の側で 1 回はねたあとは、まだ打てる', () => {
    const s = rally({ ball: { x: -0.2, y: 0.15, vx: -0.1, vy: -0.5 } });
    run(s, 0.3);
    expect(s.bounces).toBe(1);
    expect(s.phase).toBe('play');
    expect(hit(s)).toEqual([{ kind: 'hit', by: 'player' }]);
    expect(s.bounces).toBe(0);
  });

  it('左の端から出ると相手の点', () => {
    const s = rally({ ball: { x: -0.98, y: 0.6, vx: -1, vy: 0 } });
    expect(points(run(s, 0.2))).toEqual([{ kind: 'point', by: 'cpu', reason: 'out' }]);
  });

  it('打った球がネットに当たると、打った側の失点', () => {
    const s = rally();
    s.ball.x = -0.05;
    s.ball.y = 0.02;
    hit(s);
    s.ball.y = 0.02;
    s.ball.vy = 0;
    s.ball.vx = 1;
    const events = run(s, 0.2);
    expect(events).toContainEqual({ kind: 'net' });
    expect(points(events)).toEqual([{ kind: 'point', by: 'cpu', reason: 'net' }]);
  });

  it('コンピュータの球がネットに当たれば自分の点', () => {
    const s = rally({ lastHitter: 'cpu', canHit: true, ball: { x: 0.05, y: 0.05, vx: -1, vy: 0 } });
    expect(points(run(s, 0.2))).toEqual([{ kind: 'point', by: 'player', reason: 'net' }]);
  });

  it('ネットの上を越えれば何も起きない', () => {
    const s = rally({ ball: { x: 0.05, y: NET_HEIGHT + 0.3, vx: -0.8, vy: 0 } });
    expect(points(run(s, 0.1))).toEqual([]);
  });

  it('打った球が相手のコートの外へ落ちる(右の端から出る)と、自分の失点', () => {
    const s = rally({ lastHitter: 'player', canHit: false, cpuPlan: 'let', ball: { x: 0.95, y: 0.5, vx: 1, vy: 0.2 } });
    expect(points(run(s, 0.3))).toEqual([{ kind: 'point', by: 'cpu', reason: 'out' }]);
  });

  it('自分のコートで先にはねた打球も失点', () => {
    const s = rally({ lastHitter: 'player', canHit: false, cpuPlan: 'pending', ball: { x: -0.5, y: 0.05, vx: 0.3, vy: -0.5 } });
    expect(points(run(s, 0.2))).toEqual([{ kind: 'point', by: 'cpu', reason: 'short' }]);
  });
});

describe('コンピュータ', () => {
  const incoming = (): TennisState =>
    rally({ lastHitter: 'player', canHit: false, cpuPlan: 'pending', rally: 1, ball: { x: CPU_REACH - 0.03, y: 0.3, vx: 0.8, vy: 0.1 } });

  it('打ち損じない乱数なら返す(自分の側へ飛んでくる)', () => {
    const s = incoming();
    const events = run(s, 0.1, never);
    expect(events).toContainEqual({ kind: 'hit', by: 'cpu' });
    expect(s.ball.vx).toBeLessThan(0);
    expect(s.canHit).toBe(true);
    expect(s.rally).toBe(2);
    expect(points(events)).toEqual([]);
  });

  it('返した球は、ネットを越えて自分のコートの中へ落ちる', () => {
    const s = incoming();
    run(s, 0.05, never);
    expect(landingX(s.ball)).toBeLessThan(0);
    expect(landingX(s.ball)).toBeGreaterThan(-1);
  });

  it('打ち損じる乱数なら自分の点', () => {
    const s = incoming();
    const events = run(s, 2, always);
    expect(points(events)).toEqual([{ kind: 'point', by: 'player', reason: 'miss' }]);
    expect(s.score).toEqual({ player: 1, cpu: 0 });
  });

  it('外へ落ちる球は見送る(打ち損じない乱数でも返さず、自分の失点)', () => {
    const s = rally({ lastHitter: 'player', canHit: false, cpuPlan: 'pending', ball: { x: CPU_REACH - 0.02, y: 0.7, vx: 1.5, vy: 0.4 } });
    const events = run(s, 1, never);
    expect(events.some((e) => e.kind === 'hit')).toBe(false);
    expect(points(events)).toEqual([{ kind: 'point', by: 'cpu', reason: 'out' }]);
  });

  it('打ち損じる確率は、ラリーが長いほど・球が速いほど上がる', () => {
    expect(cpuMissChance(1, 1)).toBeLessThan(0.1);
    expect(cpuMissChance(11, 1)).toBeGreaterThan(0.4);
    expect(cpuMissChance(8, 1)).toBeGreaterThan(cpuMissChance(4, 1));
    expect(cpuMissChance(4, 2.2)).toBeGreaterThan(cpuMissChance(4, 1.2));
    expect(cpuMissChance(99, 9)).toBeLessThanOrEqual(1);
  });
});

describe('ラリーと試合', () => {
  it('打つたびにラリーが数えられ、点が入ってもラリーは次のサーブまで残る。最長は試合を通して残る', () => {
    const s = rally({ lastHitter: 'cpu', rally: 6, best: 6 });
    hit(s);
    expect(s.rally).toBe(7);
    expect(s.best).toBe(7);
    s.ball = { x: -0.99, y: 0.5, vx: -1, vy: 0 }; // コンピュータが打ったことにして、自分は見逃す
    s.lastHitter = 'cpu';
    run(s, 0.1);
    expect(s.rally).toBe(7);
    run(s, SERVE_WAIT + 0.05);
    expect(s.rally).toBe(0);
    expect(s.best).toBe(7);
  });

  it(`${WIN_POINTS} 点で試合が終わり、勝った側が決まる`, () => {
    const s = rally({ score: { player: WIN_POINTS - 1, cpu: 2 }, lastHitter: 'player', canHit: false, cpuPlan: 'miss', ball: { x: 0.7, y: 0.05, vx: 0.3, vy: -0.5 } });
    const events = run(s, 0.3);
    expect(events).toContainEqual({ kind: 'over', winner: 'player' });
    expect(s.phase).toBe('over');
    expect(s.winner).toBe('player');
    // 終わったあとはサーブが出ない
    expect(run(s, 3).some((e) => e.kind === 'serve')).toBe(false);
  });

  it('コンピュータが先に 5 点なら負け', () => {
    const s = rally({ score: { player: 1, cpu: WIN_POINTS - 1 }, ball: { x: -0.98, y: 0.5, vx: -1, vy: 0 } });
    run(s, 0.2);
    expect(s.winner).toBe('cpu');
  });

  it('大きな dt でも、細かく刻んで同じ結果になる', () => {
    const a = rally({ lastHitter: 'player', canHit: false, cpuPlan: 'pending', ball: { x: 0.2, y: 0.5, vx: 0.8, vy: 0.3 } });
    const b = rally({ lastHitter: 'player', canHit: false, cpuPlan: 'pending', ball: { x: 0.2, y: 0.5, vx: 0.8, vy: 0.3 } });
    step(a, 0.5, never);
    run(b, 0.5, never);
    expect(a.ball.x).toBeCloseTo(b.ball.x, 1);
    expect(a.rally).toBe(b.rally);
  });
});
