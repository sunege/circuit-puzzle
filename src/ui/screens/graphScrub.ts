// グラフをなぞって再生の時刻を動かす(T84)。pointer events。
// 縦の動きはページのスクロールに任せる(CSS の touch-action: pan-y)ので、横に SCRUB_START_PX 動いたら時刻の操作とみなす。
// マウスは押した所へすぐ移る。タッチは、ただのタップ(動きが SCRUB_START_PX 未満)か、横に動いたときに移る。

/** 横にこれだけ動いたらなぞりとみなす [px]。 */
export const SCRUB_START_PX = 6;

export interface GraphScrubOptions {
  /** グラフ本体(ここへのポインタを受ける)。 */
  body: HTMLElement;
  /** グラフの svg(x の原点)。 */
  svg: SVGSVGElement;
  /** 今なぞれるか(再生の行が出ていて、1 回目の再生や合格の演出の最中でない)。 */
  canScrub(): boolean;
  /** svg の座標の x → 時刻(まだ描いていなければ null)。 */
  timeAtX(x: number): number | null;
  /** その時刻へ移す(paused になる)。 */
  seekTo(t: number): void;
}

/** 戻り値で外す。 */
export function attachGraphScrub(o: GraphScrubOptions): () => void {
  let id: number | null = null;
  let startX = 0;
  let startY = 0;
  let scrubbing = false;

  const seekAt = (clientX: number): void => {
    const t = o.timeAtX(clientX - o.svg.getBoundingClientRect().left);
    if (t !== null) o.seekTo(t);
  };
  const onDown = (e: PointerEvent): void => {
    if (id !== null || !e.isPrimary || e.button !== 0 || !o.canScrub()) return;
    if (e.target instanceof Element && e.target.closest('button')) return; // 見せ方・試しのボタン
    id = e.pointerId;
    startX = e.clientX;
    startY = e.clientY;
    scrubbing = false;
    if (e.pointerType === 'mouse') {
      scrubbing = true;
      o.body.setPointerCapture(e.pointerId);
      seekAt(e.clientX);
    }
  };
  const onMove = (e: PointerEvent): void => {
    if (e.pointerId !== id) return;
    if (!scrubbing) {
      if (Math.abs(e.clientX - startX) < SCRUB_START_PX) return;
      scrubbing = true;
      o.body.setPointerCapture(e.pointerId);
    }
    if (o.canScrub()) seekAt(e.clientX);
  };
  const onUp = (e: PointerEvent): void => {
    if (e.pointerId !== id) return;
    id = null;
    if (e.type === 'pointercancel') return; // ブラウザが縦のスクロールを始めた
    const tap = !scrubbing && Math.abs(e.clientX - startX) < SCRUB_START_PX && Math.abs(e.clientY - startY) < SCRUB_START_PX;
    scrubbing = false;
    if (tap && o.canScrub()) seekAt(e.clientX);
  };

  o.body.addEventListener('pointerdown', onDown);
  o.body.addEventListener('pointermove', onMove);
  o.body.addEventListener('pointerup', onUp);
  o.body.addEventListener('pointercancel', onUp);
  return () => {
    o.body.removeEventListener('pointerdown', onDown);
    o.body.removeEventListener('pointermove', onMove);
    o.body.removeEventListener('pointerup', onUp);
    o.body.removeEventListener('pointercancel', onUp);
  };
}
