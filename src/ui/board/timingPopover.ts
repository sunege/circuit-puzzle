// 「タイミング」のポップアップ(T70): スイッチ・切替スイッチの最初の状態と、切り替える時刻。
import { MAX_FLIPS } from '../../board/model';
import type { PartType, PlacedPart, SwitchTiming } from '../../board/model';
import { isTimingLocked } from '../../stages/types';
import type { StageDef } from '../../stages/types';
import { h } from '../dom';
import { openPopover } from '../popover';
import type { AnchorRect, Popover, PopoverOptions } from '../popover';
import { createTimingDrag } from './timingDrag';
import { addFlip, canStepFlip, removeFlip, sameTimingValue, segmentsOf, setStart, stepFlip, timingOfEvents } from './timingModel';

const HOLD_DELAY_MS = 400;
const REPEAT_MS = 120;

/** 状態 0・1 の呼び方(スイッチは開・閉、切替スイッチは上・下)。 */
export function stateNames(type: PartType): [string, string] {
  return type === 'spdt' ? ['上', '下'] : ['開', '閉'];
}

export interface TimingViewOptions {
  type: PartType;
  durationS: number;
  /** 読み取り専用(時刻が決まっている面・固定のスイッチ)。 */
  readOnly: boolean;
  /** 動かしている間(仮の盤面で描き直すだけ。履歴には積まない)。 */
  preview(timing: SwitchTiming): void;
  /** 決まったとき(履歴に 1 件)。 */
  commit(timing: SwitchTiming): void;
}

export interface TimingView {
  el: HTMLElement;
  /** 表示を timing に合わせる(いま表示しているものと同じなら何もしない。長押し中の再描画を避ける)。 */
  show(timing: SwitchTiming): void;
  destroy(): void;
}

const fmtT = (t: number): string => `${t.toFixed(1)} 秒`;

/** 帯(`.timing-strip`): 観測時間ぶんを、状態ごとに色を塗って 0.5 秒か 1 秒ごとの目盛りを付ける。 */
function renderStrip(strip: HTMLElement, timing: SwitchTiming, type: PartType, durationS: number): void {
  const names = stateNames(type);
  const pct = (t: number): string => `${(t / durationS) * 100}%`;
  const segs = segmentsOf(timing, durationS).map((s) =>
    h('div', { class: `timing-seg state-${s.state}`, style: `left:${pct(s.from)};width:${((s.to - s.from) / durationS) * 100}%` }, h('span', {}, names[s.state])),
  );
  const step = durationS <= 4 ? 0.5 : 1;
  const ticks: HTMLElement[] = [];
  for (let t = 0; t <= durationS + 1e-9; t += step) {
    const whole = Math.abs(t - Math.round(t)) < 1e-9;
    ticks.push(h('div', { class: 'timing-tick', style: `left:${pct(t)}` }, whole ? h('span', {}, String(Math.round(t))) : null));
  }
  strip.replaceChildren(h('div', { class: 'timing-bar' }, ...segs), h('div', { class: 'timing-axis' }, ...ticks));
  strip.setAttribute(
    'aria-label',
    segmentsOf(timing, durationS)
      .map((s) => `${s.from.toFixed(1)}〜${s.to.toFixed(1)} 秒は${names[s.state]}`)
      .join('、'),
  );
}

/** −/＋: クリックは 1 段ずつ確定。長押しは動かしている間 preview、離したときに 1 回だけ確定する。 */
function holdButton(btn: HTMLButtonElement, step: () => boolean, preview: () => void, commit: () => void): () => void {
  let holdTimer: number | null = null;
  let repeatTimer: number | null = null;
  let repeating = false;
  let skipClick = false;
  const stop = (): void => {
    if (holdTimer !== null) window.clearTimeout(holdTimer);
    if (repeatTimer !== null) window.clearInterval(repeatTimer);
    holdTimer = null;
    repeatTimer = null;
  };
  const end = (fromPointerUp: boolean): void => {
    stop();
    if (!repeating) return;
    repeating = false;
    skipClick = fromPointerUp;
    commit();
  };
  btn.addEventListener('click', () => {
    if (skipClick) {
      skipClick = false;
      return;
    }
    if (step()) commit();
  });
  btn.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || btn.disabled) return;
    stop();
    repeating = false;
    skipClick = false;
    holdTimer = window.setTimeout(() => {
      holdTimer = null;
      repeating = true;
      const tick = (): void => {
        if (step()) preview();
      };
      tick();
      repeatTimer = window.setInterval(tick, REPEAT_MS);
    }, HOLD_DELAY_MS);
  });
  btn.addEventListener('pointerup', () => end(true));
  btn.addEventListener('pointercancel', () => end(false));
  btn.addEventListener('pointerleave', () => end(false));
  btn.addEventListener('contextmenu', (e) => e.preventDefault());
  return () => {
    stop();
    repeating = false;
  };
}

/** ポップアップの中身。 */
export function createTimingView(o: TimingViewOptions): TimingView {
  const names = stateNames(o.type);
  const strip = h('div', { class: 'timing-strip', role: 'img' });
  const root = h('div', { class: 'timing' });
  let timing: SwitchTiming = { start: 0, flips: [] };
  const cleanups: (() => void)[] = [];

  if (o.readOnly) {
    root.append(strip, h('div', { class: 'timing-note' }, 'このステージでは時刻が決まっています'));
    return {
      el: root,
      show(next) {
        timing = next;
        renderStrip(strip, next, o.type, o.durationS);
      },
      destroy: () => root.remove(),
    };
  }

  const startBtns = ([0, 1] as const).map((s) => {
    const b = h('button', { class: 'btn timing-start', type: 'button', 'data-start': String(s) }, names[s]);
    b.addEventListener('click', () => o.commit(setStart(timing, s)));
    return b;
  });
  const startRow = h('div', { class: 'timing-row timing-start-row' }, h('span', { class: 'timing-label' }, '最初'), ...startBtns);
  const list = h('div', { class: 'timing-list' });
  const addBtn = h('button', { class: 'btn timing-add', type: 'button', 'data-action': 'add-flip' }, '＋ 切り替えを足す');
  addBtn.addEventListener('click', () => {
    const next = addFlip(timing, o.durationS);
    if (next) o.commit(next);
  });
  const drag = createTimingDrag({
    durationS: o.durationS,
    strip,
    get: () => timing,
    move: (next) => {
      timing = next;
      sync();
      o.preview(timing);
    },
    active: (index) => rows.forEach((r, i) => r.el.classList.toggle('moving', i === index)),
    commit: () => o.commit(timing),
  });
  root.append(drag.el, startRow, list, addBtn);

  /** 行の部品(切り替えの数が変わったときだけ作り直す)。 */
  let rows: { el: HTMLElement; time: HTMLElement; minus: HTMLButtonElement; plus: HTMLButtonElement; label: HTMLElement }[] = [];

  const sync = (): void => {
    renderStrip(strip, timing, o.type, o.durationS);
    drag.sync();
    startBtns.forEach((b, s) => {
      b.setAttribute('aria-pressed', String(timing.start === s));
      b.classList.toggle('on', timing.start === s);
    });
    rows.forEach((r, i) => {
      const nowState = (timing.start + i + 1) % 2;
      r.time.textContent = fmtT(timing.flips[i]);
      r.label.textContent = `→ ${names[nowState]}`;
      r.minus.disabled = !canStepFlip(timing, i, -1, o.durationS);
      r.plus.disabled = !canStepFlip(timing, i, 1, o.durationS);
    });
    addBtn.disabled = addFlip(timing, o.durationS) === null;
    addBtn.title = timing.flips.length >= MAX_FLIPS ? `切り替えは ${MAX_FLIPS} 回までです` : '';
  };

  const buildRows = (): void => {
    for (const c of cleanups.splice(0)) c();
    rows = timing.flips.map((_, i) => {
      const time = h('span', { class: 'timing-time' });
      const label = h('span', { class: 'timing-to' });
      const minus = h('button', { class: 'btn btn-icon adjust-step', type: 'button', 'aria-label': `${i + 1} 回目を 0.1 秒早く` }, '−');
      const plus = h('button', { class: 'btn btn-icon adjust-step', type: 'button', 'aria-label': `${i + 1} 回目を 0.1 秒遅く` }, '＋');
      const del = h('button', { class: 'btn btn-icon timing-del', type: 'button', 'aria-label': `${i + 1} 回目の切り替えを消す` }, '✕');
      del.addEventListener('click', () => o.commit(removeFlip(timing, i)));
      for (const [btn, dir] of [
        [minus, -1],
        [plus, 1],
      ] as const) {
        cleanups.push(
          holdButton(
            btn,
            () => {
              const next = stepFlip(timing, i, dir, o.durationS);
              if (next === timing) return false;
              timing = next;
              sync();
              return true;
            },
            () => o.preview(timing),
            () => o.commit(timing),
          ),
        );
      }
      const el = h('div', { class: 'timing-row timing-flip', 'data-index': String(i) }, time, label, minus, plus, del);
      list.append(el);
      return { el, time, minus, plus, label };
    });
  };

  return {
    el: root,
    show(next) {
      if (sameTimingValue(timing, next) && rows.length === next.flips.length && strip.firstChild) return;
      const rebuild = rows.length !== next.flips.length || !strip.firstChild;
      timing = next;
      if (rebuild) {
        list.replaceChildren();
        buildRows();
      }
      sync();
    },
    destroy() {
      for (const c of cleanups.splice(0)) c();
      root.remove();
    },
  };
}

export interface TimingPopoverOptions
  extends Pick<PopoverOptions, 'prefer' | 'onPlace' | 'ignoreOutside' | 'onClose'>,
    Omit<TimingViewOptions, never> {
  host: HTMLElement;
  anchor(): AnchorRect | null;
  timing: SwitchTiming;
}

export interface TimingPopover {
  popover: Popover;
  view: TimingView;
}

export function openTimingPopover(o: TimingPopoverOptions): TimingPopover {
  const view = createTimingView(o);
  view.show(o.timing);
  const popover = openPopover(o.host, o.anchor, view.el, {
    title: 'スイッチのタイミング',
    className: 'timing-popover',
    width: 340,
    prefer: o.prefer,
    onPlace: o.onPlace,
    ignoreOutside: o.ignoreOutside,
    onClose: () => {
      view.destroy();
      o.onClose?.();
    },
  });
  return { popover, view };
}

/** 面と部品から開く。時刻が決まっている面・固定の部品は読み取り専用で、面の switchEvents の時刻を帯に出す。 */
export function openPartTimingPopover(
  o: Omit<TimingPopoverOptions, 'type' | 'durationS' | 'readOnly' | 'timing'> & { stage: StageLike; part: PlacedPart },
): TimingPopover {
  const { stage, part } = o;
  const locked = isTimingLocked(stage);
  return openTimingPopover({
    ...o,
    type: part.type,
    durationS: stage.durationS,
    readOnly: locked || part.fixed === true,
    timing: displayTiming(stage, part),
  });
}

type StageLike = Pick<StageDef, 'durationS' | 'switchEvents'>;

/** 帯に出す timing。時刻が決まっている面は switchEvents から、決められる面は部品の timing(なければ開・a のまま)。 */
export function displayTiming(stage: Pick<StageDef, 'switchEvents'>, part: PlacedPart): SwitchTiming {
  if (isTimingLocked(stage)) return timingOfEvents(part.type === 'spdt' ? 'spdt' : 'switch', stage.switchEvents ?? {});
  return part.timing ?? { start: 0, flips: [] };
}
