import { autoPanDelta } from './viewState';
import type { Viewport } from './viewport';

export interface AutoPan {
  /** ドラッグ中の指の最新位置(client 座標)を覚える。 */
  track(clientX: number, clientY: number): void;
  start(): void;
  stop(): void;
}

/**
 * 指が表示領域の端に近い間、1 フレームごとに表示を動かす(部品・OUT の移動中・配線中。gesture.ts から分けた。T88)。
 * active が false になったら止まる。表示が動いたら onPan(指の client 座標)で仮の盤面やプレビューを直す。
 */
export function createAutoPan(svg: SVGSVGElement, viewport: Viewport, active: () => boolean, onPan: (clientX: number, clientY: number) => void): AutoPan {
  let last = { x: 0, y: 0 };
  let frame = 0;
  const tick = (): void => {
    frame = 0;
    if (!active()) return;
    const r = svg.getBoundingClientRect();
    const d = autoPanDelta({ x: last.x - r.left, y: last.y - r.top }, { w: r.width, h: r.height });
    if (d.dx !== 0 || d.dy !== 0) {
      const before = viewport.getView();
      viewport.panBy(d.dx, d.dy);
      const after = viewport.getView();
      if (after.x !== before.x || after.y !== before.y) onPan(last.x, last.y);
    }
    frame = requestAnimationFrame(tick);
  };
  return {
    track(clientX, clientY) {
      last = { x: clientX, y: clientY };
    },
    start() {
      if (!frame) frame = requestAnimationFrame(tick);
    },
    stop() {
      if (frame) cancelAnimationFrame(frame);
      frame = 0;
    },
  };
}
