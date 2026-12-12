// オシロでテニス(T304)。画面全体に重ねる黒い板に、緑の光るコートを描く。純粋な模型は `tennisModel.ts`、絵は `tennisDraw.ts`。
// 押す・スペースで打つ。× と Esc で閉じて止まる。タブが隠れたら一時停止。最長ラリーは点が入るたびと閉じるときに保存する。
import { recordTennisBest } from '../../game/deskSave';
import type { DeskSound } from '../deskSound';
import { tennisSound } from '../deskSound';
import { h } from '../dom';
import { updateSave } from '../state';
import type { AppStore } from '../state';
import { createTennis, hit, step } from '../tennisModel';
import type { TennisEvent, TennisState } from '../tennisModel';
import { SCREEN_H, SCREEN_W, createPainter } from './tennisDraw';

export interface TennisGame {
  close(): void;
}

export interface TennisOptions {
  store: AppStore;
  sound: DeskSound;
  /** 閉じたあとに呼ぶ(1 回だけ)。 */
  onClose?(): void;
}

export function openTennis(opts: TennisOptions): TennisGame {
  const { store, sound } = opts;
  let state: TennisState = createTennis();
  const savedBefore = store.getState().save.desk?.tennisBest ?? 0;

  const scoreEl = h('span', { class: 'tennis-score', 'aria-live': 'polite' });
  const rallyEl = h('span', { class: 'tennis-rally' });
  const closeBtn = h('button', { class: 'tennis-close', type: 'button', 'aria-label': '閉じる' }, '✕');
  const canvas = h('canvas', { class: 'tennis-canvas', width: String(SCREEN_W), height: String(SCREEN_H), 'aria-hidden': 'true' });
  const resultTitle = h('strong', { class: 'tennis-result-title' });
  const resultBest = h('p', { class: 'tennis-result-best' });
  const again = h('button', { class: 'btn tennis-again', type: 'button' }, 'もう一度');
  const result = h('div', { class: 'tennis-result' }, resultTitle, resultBest, again);
  result.hidden = true;
  const hint = h('p', { class: 'tennis-hint' }, '画面を押す・スペースキーで打ち返す。自分の側で 2 回はねると相手の点');
  const box = h(
    'div',
    { class: 'tennis-box', tabindex: '-1' },
    h('div', { class: 'tennis-head' }, scoreEl, rallyEl, closeBtn),
    h('div', { class: 'tennis-screen' }, canvas, result),
    hint,
  );
  const overlay = h('div', { class: 'tennis-overlay', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'オシロでテニス' }, box);

  const ctx = canvas.getContext('2d');
  const painter = ctx ? createPainter(ctx) : null;
  painter?.clear();

  const paintText = (): void => {
    scoreEl.textContent = `あなた ${state.score.player} − ${state.score.cpu} オシロ`;
    rallyEl.textContent = `ラリー ${state.rally}`;
  };
  paintText();

  const persist = (): void => updateSave(store, (s) => recordTennisBest(s, state.best));

  const handle = (events: TennisEvent[]): void => {
    for (const e of events) {
      const snd = tennisSound(e);
      if (snd) sound.play(snd.name, snd.arg);
      if (e.kind === 'hit') painter?.ring(state.ball);
      if (e.kind === 'point') persist();
      if (e.kind === 'over') {
        const won = e.winner === 'player';
        resultTitle.textContent = won ? '勝ち！' : '負け…';
        resultBest.textContent = `最長ラリー ${state.best}${state.best > savedBefore && state.best > 0 ? '(新記録！)' : ''}`;
        result.hidden = false;
        result.classList.toggle('won', won);
        again.focus();
      }
    }
    if (events.length > 0) paintText();
  };

  let raf = 0;
  let last = 0;
  let closed = false;
  const frame = (now: number): void => {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
    last = now;
    handle(step(state, dt, Math.random));
    painter?.paint(state, dt);
  };
  const start = (): void => {
    cancelAnimationFrame(raf);
    last = performance.now();
    raf = requestAnimationFrame(frame);
  };
  const onVisibility = (): void => {
    if (closed) return;
    if (document.hidden) cancelAnimationFrame(raf); // 隠れている間は止める
    else start();
  };

  const swing = (): void => handle(hit(state));

  const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  const close = (): void => {
    if (closed) return;
    closed = true;
    cancelAnimationFrame(raf);
    window.removeEventListener('keydown', onKey, true);
    window.removeEventListener('keyup', onKeyUp, true);
    document.removeEventListener('visibilitychange', onVisibility);
    persist();
    overlay.remove();
    previous?.focus();
    opts.onClose?.();
  };
  const onKey = (e: KeyboardEvent): void => {
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      close();
    } else if (e.key === ' ' && state.phase !== 'over') {
      e.preventDefault();
      e.stopPropagation();
      if (!e.repeat) swing();
    } else if (e.key !== 'Tab' && e.key !== 'Enter' && e.key !== ' ') {
      e.stopPropagation(); // 後ろの画面のキー操作に渡さない
    }
  };
  const onKeyUp = (e: KeyboardEvent): void => {
    if (e.key === ' ' && state.phase !== 'over') e.preventDefault(); // 開いたときにフォーカスのあるボタンを押したことにしない
  };

  closeBtn.addEventListener('click', close);
  again.addEventListener('click', () => {
    state = createTennis();
    result.hidden = true;
    painter?.clear();
    paintText();
    box.focus();
  });
  overlay.addEventListener('pointerdown', (e) => {
    if (e.target instanceof Element && e.target.closest('button')) return;
    swing();
  });
  window.addEventListener('keydown', onKey, true);
  window.addEventListener('keyup', onKeyUp, true);
  document.addEventListener('visibilitychange', onVisibility);

  document.body.append(overlay);
  box.focus();
  start();
  return { close };
}
