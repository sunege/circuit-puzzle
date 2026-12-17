import type { PlacedPart } from '../../board/model';
import { h } from '../dom';
import { DOUBLE_TAP_MS } from '../hit';
import type { Rect } from './geometry';
import { placeToolbar } from './toolbarPlace';

/** ツールバーに出す選択中のもの。部品か配線(配線は削除だけ)。 */
export type ToolbarTarget =
  | { kind: 'part'; part: PlacedPart }
  | { kind: 'wire' }
  /** まとめて選んだもの(削除だけ)。count は部品+配線の数、wiresOnly は配線だけか。 */
  | { kind: 'multi'; count: number; wiresOnly: boolean }
  /** 実験室で選んだ測定点(削除だけ。最後の 1 つは押せない。T90)。 */
  | { kind: 'marker'; label: string; last: boolean };

/** ツールバーのボタン 1 つ。段の中で並べる順に渡す(T45 の「調整」もこの形で足す)。 */
export interface ToolbarAction {
  /** `data-action` に入れる名前。 */
  id: string;
  /** 段。'value' は上段(値と設定)、'part' は下段(部品そのものの操作)。 */
  row: ToolbarRow;
  /** よく使うボタン(回転・交換): 段の右端に寄せ、幅を広くする。段の最後に渡す。 */
  main?: boolean;
  icon: string;
  label: string;
  /** ボタンに小さく出す短い文字(44 px 角に収める)。title・aria-label は label のまま。なければ label。 */
  short?: string;
  /** 対象によって文字を変えるとき(例: 「削除(3 個)」)。なければ label。 */
  text?(target: ToolbarTarget): string;
  /** 対象によってアイコンを変えるとき。なければ icon。 */
  iconOf?(target: ToolbarTarget): string;
  /** このボタンを出すか。 */
  visible(target: ToolbarTarget): boolean;
  /** 押せないとき、その理由(title・aria-label に添える)。押せるなら null。 */
  disabledReason?(target: ToolbarTarget): string | null;
  /** title(マウスを置くと出る説明)を、押せない理由があるときだけにするか。説明が盤の値の文字に重なるボタンで使う。 */
  quiet?: boolean;
  /** ボタンのすぐ右に出す文字(今の値など。押せない)。null なら出さない。 */
  readout?(target: ToolbarTarget): string | null;
  onClick(target: ToolbarTarget): void;
}

/** 上から並べる順。 */
const ROWS = ['value', 'part'] as const;
export type ToolbarRow = (typeof ROWS)[number];

export interface PartToolbar {
  /** `.part-toolbar`。`.board-area` の中に入れる(絶対配置)。 */
  el: HTMLElement;
  /** 選択中のものを表示する。null なら隠す。 */
  show(target: ToolbarTarget | null): void;
  /**
   * 置き直す。anchor は選んだ部品の枠(表示領域の画面 px)、area は表示領域の大きさ、avoid は重ねない長方形。
   * anchor が null・表示領域の外なら隠す。
   */
  place(anchor: Rect | null, area: { w: number; h: number }, avoid: readonly Rect[]): void;
  /** ドラッグ中・パン中などに一時的に隠す(場所は取ったまま)。 */
  conceal(on: boolean): void;
  /** ボタンが開いているもの(交換のポップアップなど)を示す(`aria-expanded`)。 */
  setExpanded(id: string, on: boolean): void;
  /** 今出している側(隠れている・表示領域の外なら null)。 */
  side(): 'above' | 'below' | null;
  destroy(): void;
}

/**
 * 選んだ部品・配線のすぐ横に出す小さなツールバー。ボタン(44 px 角のアイコン + 小さな文字)を 2 段(値と設定 / 部品の操作)に並べる。
 * ボタンが 1 つもない段は出さない。
 * 位置は `place` で決める(上に入らなければ下、左右・避ける長方形は内側へ)。
 */
export function createPartToolbar(actions: readonly ToolbarAction[]): PartToolbar {
  let target: ToolbarTarget | null = null;
  let lastPlace: { anchor: Rect | null; area: { w: number; h: number }; avoid: readonly Rect[] } | null = null;

  const buttons = actions.map((a) => {
    const text = h('span', { class: 'tool-label' }, a.label);
    const icon = h('span', { class: 'tool-icon', 'aria-hidden': 'true' }, a.icon);
    const button = h('button', { class: a.main ? 'tool-btn main' : 'tool-btn', type: 'button', 'data-action': a.id, 'aria-label': a.label }, icon, text);
    button.addEventListener('click', () => {
      if (target) a.onClick(target);
    });
    const readout = a.readout ? h('output', { class: 'tool-value', 'data-readout': a.id }) : null;
    return { action: a, button, text, icon, readout };
  });
  const rows = ROWS.map((name) => {
    const own = buttons.filter((b) => b.action.row === name);
    const el = h('div', { class: 'tool-row', 'data-row': name }, ...own.flatMap((b) => (b.readout ? [b.button, b.readout] : [b.button])));
    return { el, own };
  });
  const el = h('div', { class: 'part-toolbar', role: 'toolbar', 'aria-label': '選んだ部品の操作', hidden: '' }, ...rows.map((r) => r.el));
  let side: 'above' | 'below' | null = null;
  let settleTimer: ReturnType<typeof setTimeout> | undefined;

  const relayout = (): void => {
    if (!lastPlace || el.hidden) return;
    const { anchor, area, avoid } = lastPlace;
    const spot = anchor ? placeToolbar(anchor, { w: el.offsetWidth, h: el.offsetHeight }, area, avoid) : null;
    el.classList.toggle('offscreen', spot === null);
    side = spot?.side ?? null;
    if (!spot) return;
    el.style.transform = `translate(${Math.round(spot.x)}px, ${Math.round(spot.y)}px)`;
    el.dataset.side = spot.side;
  };

  return {
    el,
    show(next) {
      target = next;
      // 配線を選んだ直後(ダブルタップの 2 回目が、配線の真ん中のツールバーに当たらないよう)は、触れても下の盤面に通す
      clearTimeout(settleTimer);
      el.classList.toggle('settling', next?.kind === 'wire');
      if (next?.kind === 'wire') settleTimer = setTimeout(() => el.classList.remove('settling'), DOUBLE_TAP_MS + 30);
      el.hidden = next === null;
      if (!next) {
        side = null;
        return;
      }
      for (const { action, button, text, icon, readout } of buttons) {
        button.hidden = !action.visible(next);
        const reason = action.disabledReason?.(next) ?? null;
        button.disabled = reason !== null;
        const label = action.text?.(next) ?? action.label;
        text.textContent = action.text ? label : (action.short ?? label);
        icon.textContent = action.iconOf?.(next) ?? action.icon;
        button.title = reason ?? (action.quiet ? '' : label);
        button.setAttribute('aria-label', reason ? `${label}(${reason})` : label);
        if (readout) {
          const value = button.hidden ? null : (action.readout?.(next) ?? null);
          readout.hidden = value === null;
          readout.textContent = value ?? '';
        }
      }
      for (const r of rows) r.el.hidden = r.own.every((b) => b.button.hidden);
      // 右端のボタンがあるときは幅の下限を決め、回転・交換が部品ごとに大きく動かないようにする
      el.classList.toggle('has-main', buttons.some((b) => b.action.main && !b.button.hidden));
      relayout();
    },
    place(anchor, area, avoid) {
      lastPlace = { anchor, area, avoid };
      relayout();
    },
    conceal(on) {
      el.classList.toggle('concealed', on);
    },
    setExpanded(id, on) {
      buttons.find((b) => b.action.id === id)?.button.setAttribute('aria-expanded', String(on));
    },
    side: () => (el.hidden ? null : side),
    destroy() {
      clearTimeout(settleTimer);
      el.remove();
    },
  };
}
