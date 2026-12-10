// 鍵盤のパネルの画面の鍵(T285): 白鍵・黒鍵を並べ、押す・押したまま別の鍵へ滑らせる・離す、を onPress / onRelease に渡す。
import { h } from '../dom';
import { keyLabel, keyLayout, whiteCount } from '../livePanelModel';

export interface ScreenKeysOptions {
  /** pointerId の指・マウスが midi の鍵を押した(同じ pointerId が滑って次の鍵へ移ったときも呼ぶ。前の鍵は離したことにする)。fresh は pointerdown の押し(滑って移ったときは false) */
  onPress(pointerId: number, midi: number, fresh: boolean): void;
  /** pointerId の指・マウスが鍵を離れた(離した・キャンセル・鍵の外へ出た) */
  onRelease(pointerId: number): void;
}

export interface ScreenKeys {
  el: HTMLElement;
  /** いちばん下の鍵と鍵の数。並べ直す */
  setRange(low: number, count: number): void;
  /** 押している鍵に `.down` を付ける */
  setDown(midis: ReadonlySet<number>): void;
  /** 指・マウスの押しを全部離したことにする(onRelease を呼ぶ) */
  releaseAll(): void;
  destroy(): void;
}

export function createScreenKeys(o: ScreenKeysOptions): ScreenKeys {
  const el = h('div', { class: 'live-keys', role: 'group', 'aria-label': '鍵盤' });
  let byMidi = new Map<number, HTMLElement>();
  /** 押している指・マウス → 今押している鍵(鍵の外にいるときは null) */
  const held = new Map<number, number | null>();

  const keyAt = (x: number, y: number): number | null => {
    const hit = document.elementFromPoint(x, y)?.closest<HTMLElement>('.live-key');
    if (!hit || !el.contains(hit)) return null;
    return Number(hit.dataset.midi);
  };

  el.style.touchAction = 'none';
  el.style.userSelect = 'none';
  el.style.setProperty('-webkit-user-select', 'none');
  el.style.setProperty('-webkit-touch-callout', 'none');
  el.addEventListener('contextmenu', (e) => e.preventDefault());

  const move = (id: number, midi: number | null, fresh = false): void => {
    if (held.get(id) === midi) return;
    held.set(id, midi);
    if (midi === null) o.onRelease(id);
    else o.onPress(id, midi, fresh);
  };
  el.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const midi = keyAt(e.clientX, e.clientY);
    if (midi === null) return;
    e.preventDefault();
    held.set(e.pointerId, null);
    move(e.pointerId, midi, true);
  });
  const onMove = (e: PointerEvent): void => {
    if (held.has(e.pointerId)) move(e.pointerId, keyAt(e.clientX, e.clientY));
  };
  const onEnd = (e: PointerEvent): void => {
    if (!held.has(e.pointerId)) return;
    held.delete(e.pointerId);
    o.onRelease(e.pointerId);
  };
  // 画面の外で離したときも拾うため、move・up は window で受ける
  window.addEventListener('pointermove', onMove);
  window.addEventListener('pointerup', onEnd);
  window.addEventListener('pointercancel', onEnd);

  const releaseAll = (): void => {
    for (const id of [...held.keys()]) {
      held.delete(id);
      o.onRelease(id);
    }
  };

  return {
    el,
    setRange(low, count) {
      releaseAll();
      const cells = keyLayout(low, count);
      const total = whiteCount(cells);
      el.style.setProperty('--whites', String(total));
      byMidi = new Map();
      const keys = cells.map((c) => {
        const k = h('div', { class: c.black ? 'live-key black' : 'live-key white', 'data-midi': String(c.midi) });
        k.style.left = `${(c.x / total) * 100}%`;
        k.style.width = `${(c.w / total) * 100}%`;
        const label = c.black ? '' : keyLabel(c.midi);
        if (label) k.append(h('span', { class: 'live-key-label' }, label));
        byMidi.set(c.midi, k);
        return k;
      });
      el.replaceChildren(...keys);
    },
    setDown(midis) {
      for (const [midi, k] of byMidi) k.classList.toggle('down', midis.has(midi));
    },
    releaseAll,
    destroy() {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onEnd);
      window.removeEventListener('pointercancel', onEnd);
    },
  };
}
