// オシロでテニスの絵(T304)。毎フレーム薄い黒で塗り重ねて残像(りん光)を残し、緑の光る線で描く。
import { BALL_RADIUS, NET_HEIGHT } from '../tennisModel';
import type { TennisBall, TennisState } from '../tennisModel';

export const SCREEN_W = 960;
export const SCREEN_H = 480;

const MARGIN_X = 36;
const GROUND_Y = SCREEN_H * 0.84;
const HEIGHT_PX = SCREEN_H * 0.74;
const GREEN = '124 255 176';
const FADE = 'rgb(1 10 5 / 0.22)';

const px = (x: number): number => MARGIN_X + ((x + 1) / 2) * (SCREEN_W - 2 * MARGIN_X);
const py = (y: number): number => GROUND_Y - y * HEIGHT_PX;

export interface Ring {
  x: number;
  y: number;
  age: number;
}

export interface TennisPainter {
  /** 1 フレーム描く。dt は秒(輪の広がりに使う)。 */
  paint(state: TennisState, dt: number): void;
  /** 打った所に輪を出す。 */
  ring(ball: TennisBall): void;
  /** 全部消す(開き直し・もう一度)。 */
  clear(): void;
}

export function createPainter(ctx: CanvasRenderingContext2D): TennisPainter {
  let rings: Ring[] = [];
  let prev: { x: number; y: number } | null = null;

  const line = (x0: number, y0: number, x1: number, y1: number, alpha: number, width: number, glow = 0): void => {
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x1, y1);
    ctx.strokeStyle = `rgb(${GREEN} / ${alpha})`;
    ctx.lineWidth = width;
    ctx.shadowBlur = glow;
    ctx.shadowColor = `rgb(${GREEN})`;
    ctx.stroke();
  };

  const grid = (): void => {
    for (let i = 1; i < 8; i++) {
      const x = (SCREEN_W / 8) * i;
      line(x, 0, x, SCREEN_H, 0.06, 1);
    }
    for (let i = 1; i < 5; i++) {
      const y = py(i * 0.2);
      line(0, y, SCREEN_W, y, 0.06, 1);
    }
  };

  const court = (): void => {
    line(0, GROUND_Y, SCREEN_W, GROUND_Y, 0.85, 2, 8); // 地面
    line(px(-1), GROUND_Y - 8, px(-1), GROUND_Y + 8, 0.7, 2); // コートの端
    line(px(1), GROUND_Y - 8, px(1), GROUND_Y + 8, 0.7, 2);
    line(px(0), GROUND_Y, px(0), py(NET_HEIGHT), 0.95, 3, 10); // ネット
  };

  const ball = (s: TennisState): void => {
    const x = px(s.ball.x);
    const y = py(s.ball.y);
    if (prev && Math.hypot(prev.x - x, prev.y - y) < SCREEN_W / 2) line(prev.x, prev.y, x, y, 0.9, BALL_RADIUS * SCREEN_W * 0.5, 14); // 動いた跡をつなぐ
    ctx.beginPath();
    ctx.arc(x, y, BALL_RADIUS * SCREEN_W * 0.5, 0, Math.PI * 2);
    ctx.fillStyle = 'rgb(220 255 235)';
    ctx.shadowBlur = 18;
    ctx.shadowColor = `rgb(${GREEN})`;
    ctx.fill();
    prev = { x, y };
  };

  const ringsDraw = (dt: number): void => {
    rings = rings.filter((r) => r.age < 0.28);
    for (const r of rings) {
      r.age += dt;
      const k = r.age / 0.28;
      ctx.beginPath();
      ctx.arc(px(r.x), py(r.y), 10 + 34 * k, 0, Math.PI * 2);
      ctx.strokeStyle = `rgb(${GREEN} / ${(1 - k) * 0.9})`;
      ctx.lineWidth = 2;
      ctx.shadowBlur = 8;
      ctx.shadowColor = `rgb(${GREEN})`;
      ctx.stroke();
    }
  };

  return {
    paint(state, dt) {
      ctx.save();
      ctx.shadowBlur = 0;
      ctx.fillStyle = FADE;
      ctx.fillRect(0, 0, SCREEN_W, SCREEN_H);
      grid();
      court();
      ringsDraw(dt);
      ball(state);
      ctx.restore();
    },
    ring(b) {
      rings.push({ x: b.x, y: b.y, age: 0 });
    },
    clear() {
      rings = [];
      prev = null;
      ctx.save();
      ctx.fillStyle = 'rgb(1 10 5)';
      ctx.fillRect(0, 0, SCREEN_W, SCREEN_H);
      ctx.restore();
    },
  };
}
