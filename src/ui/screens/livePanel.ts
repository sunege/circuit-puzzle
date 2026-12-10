// 実験室の鍵盤のパネル(T285): 盤に鍵盤があるとき、画面の鍵・パソコンのキー・波の形・つまみ・音量・小さな波形を出し、弾いたその場で鳴らす。
// 鳴らす仕組みは T284 の livePlayer(Worker + AudioWorklet)。ここは画面と、鍵・盤の変更・休みの受け渡し。
import type { BoardState } from '../../board/model';
import type { StageDef } from '../../stages/types';
import { h } from '../dom';
import { s } from '../board/svg';
import { buildLive } from '../live/liveBuild';
import { noteHz, createNoteStack } from '../live/liveEngine';
import { LIVE_DEFAULT_VOLUME, createLivePlayer } from '../live/livePlayer';
import {
  NARROW_KEYS, NARROW_QUERY, SCOPE_H, SCOPE_W, TIP_PC_KEYS, UNDERRUN_HOLD_MS, UNDERRUN_SLOW_PER_S, WIDE_KEYS,
  createUnderrunMeter, holdToggle, keyToOctave, keyToOffset, keyboardOf, liveNotice, scopePoints, shiftLow,
} from '../livePanelModel';
import type { AppStore } from '../state';
import { createPanelControls } from './livePanelControls';
import { createPartHighlight } from './livePanelHighlight';
import { createScreenKeys } from './livePanelKeys';

export interface LivePanelOptions {
  store: AppStore;
  stage: StageDef;
  /** 盤の svg(つまみにさわっている間、その部品を目立たせる) */
  svg: SVGSVGElement;
  toast(text: string): void;
  /** つまみをつかんでいる間 true(離したら false)。play.ts が盤の評価を休ませる(T289) */
  onKnobDrag(on: boolean): void;
}

export interface LivePanel {
  el: HTMLElement;
  destroy(): void;
}

/** 鍵を押さずにこの時間たつと計算を休む [ms] */
export const LIVE_IDLE_MS = 30_000;
const HOLD = 'hold'; // ホールドで押さえている鍵の押している元
let tipShown = false; // 「パソコンなら…」は、ページを開いてから最初に鳴らしたときの 1 回だけ

/** 文字を打つ欄(スライダー・ボタンは鍵のキーを邪魔しない) */
function isTyping(t: EventTarget | null): boolean {
  if (t instanceof HTMLInputElement) return !['range', 'checkbox', 'radio', 'button'].includes(t.type);
  return t instanceof HTMLTextAreaElement || t instanceof HTMLSelectElement || (t instanceof HTMLElement && t.isContentEditable);
}

export function createLivePanel(o: LivePanelOptions): LivePanel {
  const { store, stage } = o;
  const presentBoard = (): BoardState | null => store.getState().play?.history.present ?? null;
  const player = createLivePlayer();
  const meter = createUnderrunMeter();
  let stack = createNoteStack();
  /** 鍵を押している元(画面の指 `p<id>`・パソコンのキー `k:<code>`)→ 鍵 */
  const sources = new Map<string, number>();

  let kbId: string | null = null;
  let tap: 'ok' | 'noTap' | 'invalid' = 'ok';
  let seen: BoardState | null = null;
  let starting = false;
  let generation = 0; // 止めるたびに増やす。古い start の結果は捨てる
  let paused = false;
  let idleTimer: ReturnType<typeof setTimeout> | null = null;
  let slowUntil = 0;
  let collapsed = false;
  let hold = false; // ホールド(セーブしない)。押さえている鍵は sources の 'hold'
  let latestScope: Float32Array = new Float32Array(0);
  let raf = 0;

  // ---- 画面 ----
  const keys = createScreenKeys({
    onPress: (id, midi, fresh) => {
      if (!hold) press(`p${id}`, midi);
      else if (fresh) toggleHold(midi); // ホールド中は、押した瞬間だけが切り替え(滑らせる・離すは無視)
    },
    onRelease: (id) => release(`p${id}`),
  });
  const mq = typeof window.matchMedia === 'function' ? window.matchMedia(NARROW_QUERY) : null;
  const preset = (): { count: number; low: number } => (mq?.matches ? NARROW_KEYS : WIDE_KEYS);
  let { count, low } = preset();
  const down = h('button', { class: 'btn live-oct', type: 'button', 'aria-label': 'オクターブを下げる(Z)', title: 'オクターブを下げる(Z)' }, '◀');
  const up = h('button', { class: 'btn live-oct', type: 'button', 'aria-label': 'オクターブを上げる(X)', title: 'オクターブを上げる(X)' }, '▶');
  const holdBtn = h('button', { class: 'btn live-hold', type: 'button', 'aria-pressed': 'false', title: '鍵を押さえたままにする(もう一度押すと離す)' }, 'ホールド');
  const stopBtn = h('button', { class: 'btn live-stop', type: 'button', 'aria-label': '音を止める', title: '音を止める', disabled: '' }, '■');
  const fold = h('button', { class: 'live-fold', type: 'button', 'aria-expanded': 'true', 'aria-label': '鍵盤のパネルをたたむ' }, '▾');
  const noticeEl = h('p', { class: 'live-notice', role: 'status' });
  const line = s('polyline', { class: 'live-scope-line', points: scopePoints([]), 'vector-effect': 'non-scaling-stroke' });
  const scopeEl = s('svg', { class: 'live-scope', viewBox: `0 0 ${SCOPE_W} ${SCOPE_H}`, preserveAspectRatio: 'none', role: 'img', 'aria-label': '出力の波形(直近 20 ms)' }, line);
  const highlight = createPartHighlight(o.svg);
  const controls = createPanelControls({ store, initialVolume: LIVE_DEFAULT_VOLUME, onVolume: (v) => player.setVolume(v), onKnobTouch: (id) => highlight.set(id), onKnobDrag: o.onKnobDrag });
  const body = h('div', { class: 'live-body' }, keys.el, h('div', { class: 'live-lower' }, controls.el, scopeEl), noticeEl);
  const el = h('section', { class: 'live-panel', hidden: '', 'aria-label': '鍵盤' }, h('div', { class: 'live-head' }, h('h3', { class: 'live-title' }, '🎹 鍵盤'), down, up, holdBtn, stopBtn, fold), body);

  const showKeys = (): void => {
    keys.setRange(low, count);
    down.disabled = shiftLow(low, -1) === low;
    up.disabled = shiftLow(low, 1) === low;
    keys.setDown(new Set(sources.values()));
  };
  const shiftOctave = (dir: -1 | 1): void => {
    const next = shiftLow(low, dir);
    if (next === low) return;
    low = next;
    showKeys();
  };
  down.addEventListener('click', () => shiftOctave(-1));
  up.addEventListener('click', () => shiftOctave(1));
  const onMedia = (): void => {
    ({ count, low } = preset());
    showKeys();
  };
  mq?.addEventListener('change', onMedia);
  showKeys();

  const renderStop = (): void => {
    stopBtn.disabled = !player.running(); // 休んでいる間も押せる
  };
  const visible = (): boolean => !el.hidden && !collapsed && !document.hidden;
  const renderNotice = (): void => {
    const text = liveNotice({ tap, slow: performance.now() < slowUntil }) ?? '';
    if (noticeEl.textContent !== text) noticeEl.textContent = text;
    noticeEl.hidden = text === '';
  };
  const draw = (): void => {
    raf = 0;
    if (visible()) line.setAttribute('points', scopePoints(latestScope));
  };
  player.onStatus((st) => {
    latestScope = st.scope;
    renderStop();
    const now = performance.now();
    if (meter.push(st.underruns, now) >= UNDERRUN_SLOW_PER_S) slowUntil = now + UNDERRUN_HOLD_MS;
    renderNotice();
    if (raf === 0 && visible()) raf = requestAnimationFrame(draw);
  });
  renderNotice();

  // ---- 鍵 ----
  const sounding = (): void => {
    const cur = stack.current();
    if (kbId !== null) player.key(kbId, cur === null ? null : noteHz(cur));
    keys.setDown(new Set(sources.values()));
  };
  const armIdle = (): void => {
    if (idleTimer !== null) clearTimeout(idleTimer);
    idleTimer = null;
    if (sources.size > 0 || !player.running()) return;
    idleTimer = setTimeout(() => {
      paused = true;
      player.pause();
    }, LIVE_IDLE_MS);
  };
  /** 最初に鍵を押したとき(クリック・タッチ・キーの中)に鳴らし始める。休んでいたら続きから */
  const wake = (): void => {
    if (paused) {
      paused = false;
      player.resume();
    }
    const board = presentBoard();
    if (player.running() || starting || tap !== 'ok' || !board) return;
    starting = true;
    seen = board;
    const mine = generation;
    const started = player.start(board, stage);
    renderStop();
    void started.then((r) => {
      if (mine !== generation) return;
      starting = false;
      renderStop();
      if (r === 'ok') {
        const now = presentBoard();
        if (now && now !== seen) player.update(now); // 始まるまでの間に変わった盤
        armIdle();
        if (!tipShown) {
          tipShown = true;
          o.toast(TIP_PC_KEYS);
        }
        return;
      }
      if (r === 'noTap' || r === 'invalid') tap = r;
      else o.toast(`音を出せませんでした(${r.error})`);
      renderNotice();
    });
  };
  function press(source: string, midi: number): void {
    release(source, false);
    sources.set(source, midi);
    stack.press(midi);
    wake();
    sounding();
    armIdle();
  }
  function release(source: string, update = true): void {
    const midi = sources.get(source);
    if (midi === undefined) return;
    sources.delete(source);
    if (![...sources.values()].includes(midi)) stack.release(midi);
    if (update) {
      sounding();
      armIdle();
    }
  }
  /** 鍵を全部離す。keepHold なら押さえている鍵(ホールド)は残す */
  const releaseAll = (keepHold = false): void => {
    keys.releaseAll();
    for (const k of [...sources.keys()]) if (!(keepHold && k === HOLD)) release(k);
  };
  function toggleHold(midi: number): void {
    const next = holdToggle(sources.get(HOLD) ?? null, midi);
    if (next === null) release(HOLD);
    else press(HOLD, next);
  }
  /** 計算を止めて、押している鍵も忘れる */
  const stopAll = (): void => {
    generation++;
    starting = false;
    paused = false;
    if (idleTimer !== null) clearTimeout(idleTimer);
    idleTimer = null;
    keys.releaseAll();
    sources.clear();
    stack = createNoteStack();
    player.stop();
    keys.setDown(new Set());
    renderStop();
  };

  // ---- パソコンのキー(パネルが出ているときだけ。F・T などの盤のキーより先に取る) ----
  const active = (): boolean => !el.hidden && !collapsed && kbId !== null;
  const onKeyDown = (e: KeyboardEvent): void => {
    if (!active() || e.ctrlKey || e.metaKey || e.altKey || isTyping(e.target) || document.querySelector('.sheet-overlay:not(.peek), .dialog-overlay')) return;
    const dir = keyToOctave(e.code);
    const offset = keyToOffset(e.code);
    if (dir === null && offset === null) return;
    e.preventDefault();
    if (e.repeat) return;
    if (dir !== null) shiftOctave(dir);
    else if (offset !== null) {
      if (hold) toggleHold(low + offset);
      else press(`k:${e.code}`, low + offset);
    }
  };
  const onKeyUp = (e: KeyboardEvent): void => release(`k:${e.code}`);
  const onBlur = (): void => releaseAll(true);
  const onVisibility = (): void => {
    if (document.hidden) stopAll();
  };
  window.addEventListener('keydown', onKeyDown, true);
  window.addEventListener('keyup', onKeyUp, true);
  window.addEventListener('blur', onBlur);
  document.addEventListener('visibilitychange', onVisibility);

  fold.addEventListener('click', () => {
    collapsed = !collapsed;
    body.hidden = collapsed;
    fold.setAttribute('aria-expanded', String(!collapsed));
    fold.textContent = collapsed ? '▸' : '▾';
    fold.setAttribute('aria-label', collapsed ? '鍵盤のパネルを開く' : '鍵盤のパネルをたたむ');
    if (collapsed) releaseAll();
  });
  holdBtn.addEventListener('click', () => {
    hold = !hold;
    holdBtn.setAttribute('aria-pressed', String(hold));
    releaseAll(); // オンにする前の押しも、オフにして押さえていた鍵も、いったん離す
  });
  stopBtn.addEventListener('click', stopAll);

  // ---- 盤の変更 ----
  const sync = (): void => {
    const board = presentBoard();
    const kb = board ? keyboardOf(board) : null;
    if (!board || !kb) {
      if (kbId !== null) stopAll(); // 鍵盤を盤から消したら、パネルを消して音を止める
      kbId = null;
      el.hidden = true;
      return;
    }
    if (kbId !== null && kbId !== kb.id) stopAll();
    kbId = kb.id;
    el.hidden = false;
    controls.sync(board);
    const built = buildLive(board, stage);
    tap = typeof built === 'string' ? built : 'ok';
    if (player.running() && board !== seen) player.update(board); // 値だけなら状態を保ち、形が変われば最初から(livePlayer が決める)
    seen = board;
    renderNotice();
  };
  const unsubscribe = store.subscribe((state, prev) => {
    if (state.play?.history.present !== prev.play?.history.present) sync();
  });
  sync();

  return {
    el,
    destroy() {
      unsubscribe();
      window.removeEventListener('keydown', onKeyDown, true);
      window.removeEventListener('keyup', onKeyUp, true);
      window.removeEventListener('blur', onBlur);
      document.removeEventListener('visibilitychange', onVisibility);
      mq?.removeEventListener('change', onMedia);
      if (raf !== 0) cancelAnimationFrame(raf);
      stopAll();
      keys.destroy();
      controls.destroy();
      highlight.destroy();
    },
  };
}
