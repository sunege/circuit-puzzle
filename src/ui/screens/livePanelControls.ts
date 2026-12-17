// 鍵盤のパネルの手元の操作(T285): 波の形のチップ・つまみ(盤の可変抵抗・可変コンデンサ)・音量。
import { DEFAULT_KEYBOARD_PARAMS, KEYBOARD_AMPLITUDE } from '../../board/keyboard';
import { setPartParams, setPartSetting } from '../../board/model';
import type { BoardState } from '../../board/model';
import type { Wave } from '../../sim/types';
import { h } from '../dom';
import { keyboardOf, knobsOf } from '../livePanelModel';
import type { Knob } from '../livePanelModel';
import { pushBoard, replaceBoard } from '../state';
import type { AppStore } from '../state';
import { waveIcon } from '../waveIcons';
import { KEYBOARD_WAVES } from './keyboardSheet';

export const LIVE_NO_KNOBS = '盤に可変抵抗を置くと、ここにつまみが出ます';

export interface PanelControlsOptions {
  store: AppStore;
  /** 音量(0〜1)が変わった */
  onVolume(v: number): void;
  /** つまみにさわっている部品(離したら null)。盤で目立たせる */
  onKnobTouch(partId: string | null): void;
  /** つまみをつかんでいる間 true(離したら false)。盤の評価を休ませるのに使う(T289)。キーボードで動かしたときは最後の入力の 200 ms 後に false */
  onKnobDrag(on: boolean): void;
  initialVolume: number;
}

export interface PanelControls {
  el: HTMLElement;
  /** 盤が変わった。波のチップとつまみを合わせる(つまみをつかんでいる間は並べ直さない) */
  sync(board: BoardState): void;
  /** 評価の休みを必ず戻す */
  destroy(): void;
}

/** キーボードでつまみを動かしたあと、評価を戻すまでの待ち [ms] */
export const KNOB_KEY_IDLE_MS = 200;

export function createPanelControls(o: PanelControlsOptions): PanelControls {
  const present = (): BoardState | null => o.store.getState().play?.history.present ?? null;

  // 波の形(部品の設定のシートと同じ値。1 回の変更が履歴 1 件)
  const chips = KEYBOARD_WAVES.map((c) => {
    const b = h('button', { class: 'lab-chip', type: 'button', 'aria-pressed': 'false', 'aria-label': c.label, title: c.label, 'data-wave': c.wave }, waveIcon(c.wave));
    b.addEventListener('click', () => setWave(c.wave));
    return b;
  });
  const waveRow = h('div', { class: 'live-row' }, h('span', { class: 'live-row-title' }, '波の形'), h('div', { class: 'live-chips' }, ...chips));
  const setWave = (wave: Wave): void => {
    const board = present();
    const kb = board ? keyboardOf(board) : null;
    if (!board || !kb) return;
    const edited = setPartParams(board, kb.id, { ...DEFAULT_KEYBOARD_PARAMS, ...kb.params, amplitude: KEYBOARD_AMPLITUDE, wave });
    if (edited !== board) pushBoard(o.store, edited);
  };

  // つまみ(つかんでから離すまでが履歴 1 件)
  const knobsEl = h('div', { class: 'live-knobs' });
  let signature = '';
  let grabbed = false; // 今のつかみで、もう履歴に積んだか
  let touching = false;
  let dragging = false; // ポインタでつかんでいる
  let keyTimer = 0; // キーボード操作のあと評価を戻す待ち
  const release = (): void => {
    if (!dragging && !keyTimer) o.onKnobDrag(false);
  };
  const end = (): void => {
    touching = false;
    o.onKnobTouch(null);
  };
  const onPointerEnd = (): void => {
    dragging = false;
    end();
    release();
  };
  const sliders = new Map<string, HTMLInputElement>();
  const makeKnob = (k: Knob): HTMLElement => {
    const input = h('input', { type: 'range', min: '0', max: '1', step: '0.001', value: String(k.setting), 'aria-label': k.label }) as HTMLInputElement;
    sliders.set(k.id, input);
    input.addEventListener('input', () => {
      const board = present();
      if (!board) return;
      if (!dragging) {
        // キーボード(矢印)。最後の入力から KNOB_KEY_IDLE_MS たつまで評価を休む
        o.onKnobDrag(true);
        window.clearTimeout(keyTimer);
        keyTimer = window.setTimeout(() => {
          keyTimer = 0;
          release();
        }, KNOB_KEY_IDLE_MS);
      }
      const edited = setPartSetting(board, k.id, Number(input.value));
      if (edited === board) return;
      if (grabbed) replaceBoard(o.store, edited);
      else pushBoard(o.store, edited);
      grabbed = true;
    });
    input.addEventListener('change', () => (grabbed = false));
    const start = (): void => {
      touching = true;
      o.onKnobTouch(k.id);
    };
    input.addEventListener('pointerdown', () => {
      start();
      dragging = true;
      o.onKnobDrag(true);
      window.addEventListener('pointerup', onPointerEnd, { once: true });
      window.addEventListener('pointercancel', onPointerEnd, { once: true });
    });
    input.addEventListener('focus', start);
    input.addEventListener('blur', end);
    return h('label', { class: 'live-knob' }, h('span', { class: 'live-knob-name' }, k.label), input);
  };
  const syncKnobs = (board: BoardState): void => {
    const knobs = knobsOf(board);
    const sig = knobs.map((k) => `${k.id}:${k.label}`).join('|');
    if (sig !== signature && !touching) {
      signature = sig;
      sliders.clear();
      knobsEl.replaceChildren(...(knobs.length === 0 ? [h('p', { class: 'live-hint' }, LIVE_NO_KNOBS)] : knobs.map(makeKnob)));
      return;
    }
    for (const k of knobs) {
      const input = sliders.get(k.id);
      if (input && !grabbed && Math.abs(Number(input.value) - k.setting) > 1e-9) input.value = String(k.setting); // 元に戻す・やり直すで動いたとき
    }
  };

  // 音量(セーブしない)
  const volume = h('input', { type: 'range', min: '0', max: '1', step: '0.01', value: String(o.initialVolume), 'aria-label': '音量' }) as HTMLInputElement;
  volume.addEventListener('input', () => o.onVolume(Number(volume.value)));
  const volumeRow = h('label', { class: 'live-knob' }, h('span', { class: 'live-knob-name' }, '音量'), volume);

  return {
    el: h('div', { class: 'live-controls' }, waveRow, knobsEl, volumeRow),
    sync(board) {
      const kb = keyboardOf(board);
      const wave = kb?.params?.wave ?? DEFAULT_KEYBOARD_PARAMS.wave;
      for (const b of chips) b.setAttribute('aria-pressed', String(b.dataset.wave === wave));
      syncKnobs(board);
    },
    destroy() {
      window.removeEventListener('pointerup', onPointerEnd);
      window.removeEventListener('pointercancel', onPointerEnd);
      window.clearTimeout(keyTimer);
      keyTimer = 0;
      dragging = false;
      o.onKnobDrag(false);
    },
  };
}
