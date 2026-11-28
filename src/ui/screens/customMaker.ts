// 問題を作る画面(T109): 実験室の盤の上で「プレイヤーに置かせる部品」を押して選び、下のパネルで題などを決める。
import type { BoardState } from '../../board/model';
import { CUSTOM_HINTS_MAX, CUSTOM_TOLERANCES } from '../../stages/custom';
import { CUSTOM_PREVIEW_ID, CUSTOM_TITLE_MAX, stageFromDraft, toggleRemoved } from '../../stages/customDraft';
import type { CustomDraft } from '../../stages/customDraft';
import { setDynamicStage } from '../../stages/dynamic';
import { DEFAULT_LAB_SETTINGS, LAB_STAGE_ID } from '../../stages/lab';
import { addCustomStage } from '../../game/customStages';
import { endDraft } from '../customDraftStore';
import { h } from '../dom';
import { dockOverlay } from '../layout';
import { gotoStage, gotoStageSelect, saveBoardNow, updateSave } from '../state';
import type { AppStore } from '../state';
import { choiceRow } from './labMode';
import type { BoardBanner } from './boardBanner';

export interface CustomMakerDeps {
  store: AppStore;
  draft: CustomDraft;
  screen: HTMLElement;
  /** 盤を載せている要素(.board-area) */
  boardArea: HTMLElement;
  svg: SVGSVGElement;
  banner: BoardBanner;
}

const X_MARK = 'M-9 -9L9 9M-9 9L9 -9';
const SVG_NS = 'http://www.w3.org/2000/svg';

/** 実験室を入り直す(問題を作る状態は下書きが残っていれば続く)。 */
export function reenterLab(store: AppStore): void {
  gotoStageSelect(store);
  gotoStage(store, LAB_STAGE_ID);
}

/** 問題を作る状態を画面に重ねる。戻り値は後片付け。 */
export function mountCustomMaker({ store, draft, screen, boardArea, svg, banner }: CustomMakerDeps): () => void {
  screen.classList.add('making');
  banner.setCoach('プレイヤーに置かせる部品を押して選ぶ');
  const board = (): BoardState => store.getState().play?.history.present ?? { parts: [], wires: [] };
  const settings = (): typeof DEFAULT_LAB_SETTINGS => store.getState().save.lab?.settings ?? DEFAULT_LAB_SETTINGS;

  // 外す部品の印(薄く + ×)。盤を描き直すたびに付け直す
  const paint = (): void => {
    svg.querySelectorAll<SVGGElement>('g.part[data-part]').forEach((g) => {
      const out = draft.removed.includes(g.dataset.part ?? '');
      g.classList.toggle('maker-out', out);
      const mark = g.querySelector(':scope > .maker-x');
      if (out && !mark) {
        const x = document.createElementNS(SVG_NS, 'g');
        x.setAttribute('class', 'maker-x');
        x.setAttribute('transform', 'translate(40 0)');
        const path = document.createElementNS(SVG_NS, 'path');
        path.setAttribute('d', X_MARK);
        x.append(path);
        g.append(x);
      } else if (!out && mark) mark.remove();
    });
  };
  const observer = new MutationObserver(paint);
  observer.observe(svg, { childList: true });
  paint();

  // 盤の操作は止める。タップした位置にいちばん近い部品を切り替える
  const capture = h('div', { class: 'maker-capture', 'aria-hidden': 'true' });
  svg.after(capture);
  capture.addEventListener('click', (e) => {
    let best: { id: string; d: number } | null = null;
    svg.querySelectorAll<SVGGElement>('g.part[data-part]').forEach((g) => {
      const r = g.getBoundingClientRect();
      const pad = 8;
      if (e.clientX < r.left - pad || e.clientX > r.right + pad || e.clientY < r.top - pad || e.clientY > r.bottom + pad) return;
      const d = Math.hypot(e.clientX - (r.left + r.right) / 2, e.clientY - (r.top + r.bottom) / 2);
      if (!best || d < best.d) best = { id: g.dataset.part ?? '', d };
    });
    if (best === null) return;
    draft.removed = toggleRemoved(board(), draft.removed, (best as { id: string }).id);
    paint();
  });

  // 下のパネル(シートと同じ置き場所・高さ)
  const message = h('p', { class: 'lab-error maker-message', role: 'alert' });
  const text = (label: string, value: string, max: number, set: (v: string) => void, extra: Record<string, string> = {}): HTMLElement => {
    const input = h('input', { class: 'lab-name-input', type: 'text', maxlength: String(max), 'aria-label': label, value, ...extra });
    input.addEventListener('input', () => set(input.value));
    input.addEventListener('keydown', (e) => e.stopPropagation());
    return h('label', { class: 'lab-row' }, h('span', { class: 'lab-row-title' }, label), input);
  };
  const yesNo = (title: string, get: () => boolean, set: (v: boolean) => void, yes: string, no: string): HTMLElement =>
    choiceRow(title, [{ value: false, label: no }, { value: true, label: yes }], (v) => get() === v, set);
  const body = h(
    'div',
    { class: 'lab-source maker-form' },
    text('題(必須、20 文字まで)', draft.title, CUSTOM_TITLE_MAX, (v) => (draft.title = v), { 'data-field': 'title' }),
    text('目標の文', draft.goal, 100, (v) => (draft.goal = v), { 'data-field': 'goal' }),
    choiceRow('作り方', [{ value: 'blank' as const, label: '白紙(配線もプレイヤー)' }, { value: 'fill' as const, label: '穴埋め(配線は残す)' }], (v) => draft.mode === v, (v) => (draft.mode = v)),
    yesNo('同じ種類なら何個でも置ける', () => draft.sameTypeUnlimited, (v) => (draft.sameTypeUnlimited = v), '置ける', 'ふやさない'),
    choiceRow('合格の幅', [{ value: CUSTOM_TOLERANCES[0], label: 'ふつう(5%)' }, { value: CUSTOM_TOLERANCES[1], label: 'やさしい(10%)' }], (v) => draft.tolerance === v, (v) => (draft.tolerance = v)),
    yesNo('判定の始まり', () => draft.half, (v) => (draft.half = v), '半分から', 'はじめから'),
    ...draft.hints.slice(0, CUSTOM_HINTS_MAX).map((hint, i) => text(`ヒント ${i + 1}(空でよい)`, hint, 100, (v) => (draft.hints[i] = v), { 'data-field': `hint${i + 1}` })),
    message,
  );
  const make = (): ReturnType<typeof stageFromDraft> => stageFromDraft(draft, settings(), board());
  const trial = h('button', { class: 'btn', type: 'button', 'data-action': 'maker-try' }, '試しに遊ぶ');
  const save = h('button', { class: 'btn btn-primary', type: 'button', 'data-action': 'maker-save' }, '保存');
  const quit = h('button', { class: 'btn', type: 'button', 'data-action': 'maker-quit' }, 'やめる');
  trial.addEventListener('click', () => {
    const r = make();
    if ('error' in r) {
      message.textContent = r.error;
      return;
    }
    setDynamicStage({ ...r.stage, id: CUSTOM_PREVIEW_ID });
    saveBoardNow(store, LAB_STAGE_ID, board());
    gotoStageSelect(store);
    gotoStage(store, CUSTOM_PREVIEW_ID);
  });
  save.addEventListener('click', () => {
    const r = make();
    if ('error' in r) {
      message.textContent = r.error;
      return;
    }
    const added = addCustomStage(store.getState().save, r.stage, Date.now());
    updateSave(store, () => added.save);
    message.classList.add('ok');
    message.textContent = added.added ? '保存しました。面の一覧の『自作の問題』から遊べます' : '同じ問題がもう保存されています。面の一覧の『自作の問題』から遊べます';
  });
  quit.addEventListener('click', () => {
    endDraft();
    reenterLab(store);
  });
  for (const b of [trial, save, quit]) b.addEventListener('click', () => message.classList.remove('ok'), true);
  const box = h('div', { class: 'sheet maker-sheet', role: 'region', 'aria-label': '問題を作る' }, h('h2', { class: 'sheet-title' }, '問題を作る'), body, h('div', { class: 'sheet-actions' }, quit, trial, save));
  const overlay = h('div', { class: 'sheet-overlay maker-overlay' }, box);
  screen.append(overlay);
  const undock = dockOverlay(screen, overlay, box);

  return () => {
    undock();
    overlay.remove();
    capture.remove();
    observer.disconnect();
    banner.setCoach(null);
    screen.classList.remove('making');
  };
}
