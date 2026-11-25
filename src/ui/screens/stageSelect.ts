import { CATALOG } from '../../board/catalog';
import { parseItemKey } from '../../board/items';
import { PART_DEBUT_STAGE } from '../../game/economy';
import type { PartType } from '../../board/model';
import { canPlay, isCleared, unlockSources } from '../../game/progress';
import type { SaveData } from '../../game/progress';
import { allStages } from '../../stages';
import type { StageDef } from '../../stages/types';
import { createCoinChip } from '../coins';
import { h } from '../dom';
import type { Sheet } from '../sheet';
import { gotoShop, gotoStage } from '../state';
import type { MountScreen } from '../state';
import { stageThumb } from '../thumb';
import { symbolIcon } from '../tray';
import { openDataSheet } from './dataSheet';
import { remainingStarsText } from './result';

const STAR_KEYS = ['clear', 'precision', 'cost'] as const;

/** サムネイルは面ごとに 1 回だけ作り、描き直しのたびに複製する(getTarget もメモ化されている)。 */
const thumbCache = new Map<StageDef, SVGSVGElement>();
function thumbOf(stage: StageDef): SVGSVGElement {
  let svg = thumbCache.get(stage);
  if (!svg) {
    svg = stageThumb(stage);
    thumbCache.set(stage, svg);
  }
  return svg.cloneNode(true) as SVGSVGElement;
}

function starsEl(save: SaveData, stage: StageDef): HTMLElement {
  const stars = save.stages[stage.id]?.stars;
  const got = STAR_KEYS.filter((k) => stars?.[k]).length;
  const star = h(
    'span',
    { class: 'stage-stars', role: 'img', 'aria-label': `星 ${got} / 3` },
    ...STAR_KEYS.map((k) => h('span', { class: stars?.[k] ? 'on' : 'off' }, stars?.[k] ? '★' : '☆')),
  );
  const rest = remainingStarsText(isCleared(save, stage.id), stars);
  return h('span', { class: 'stage-progress' }, star, rest ? h('span', { class: 'stage-rest' }, rest) : null);
}

/** 新登場の種類(支給の品物のうち、その面が初登場の種類だけ。面 3 の 1.8 kΩ のような値の追加は出さない)。 */
function debutTypes(stage: StageDef): PartType[] {
  const types: PartType[] = [];
  for (const key of Object.keys(stage.debut ?? {})) {
    const type = parseItemKey(key)?.type;
    if (!type || types.includes(type)) continue;
    if ((PART_DEBUT_STAGE as Partial<Record<PartType, number>>)[type] === stage.id) types.push(type);
  }
  return types;
}

function debutEl(stage: StageDef): HTMLElement | null {
  const types = debutTypes(stage);
  if (types.length === 0) return null;
  return h(
    'span',
    { class: 'stage-debut' },
    h('span', { class: 'stage-debut-label' }, '新登場'),
    ...types.map((t) => h('span', { class: 'stage-debut-item' }, symbolIcon(t), CATALOG[t].label)),
  );
}

/** 鍵の文: 「面 4 をクリアすると解放」、条件が 2 つなら「面 3 か面 4 をクリアすると解放」。 */
export function lockText(stageId: number): string {
  return `${unlockSources(stageId).map((n) => `面 ${n}`).join(' か')} をクリアすると解放`;
}

function stageCard(save: SaveData, stage: StageDef, onPick: () => void): HTMLElement {
  const playable = canPlay(save, stage.id);
  const cleared = isCleared(save, stage.id);
  const cls = ['stage-card', playable ? '' : 'locked', cleared ? 'cleared' : ''].filter(Boolean).join(' ');
  const button = h(
    'button',
    { class: cls, type: 'button' },
    h(
      'span',
      { class: 'stage-card-head' },
      h('span', { class: 'stage-no' }, String(stage.id)),
      h('span', { class: 'stage-name' }, stage.title),
    ),
    h(
      'span',
      { class: 'stage-thumb' },
      thumbOf(stage),
      playable ? null : h('span', { class: 'stage-lock' }, h('span', { class: 'stage-lock-icon' }, '🔒'), lockText(stage.id)),
    ),
    h('span', { class: 'stage-card-foot' }, playable ? starsEl(save, stage) : null, debutEl(stage)),
  );
  if (playable) button.addEventListener('click', onPick);
  else button.disabled = true;
  return h('li', {}, button);
}

export const mountStageSelect: MountScreen = (root, store) => {
  const list = h('ul', { class: 'stage-grid' });

  const renderList = (): void => {
    const t0 = performance.now();
    const save = store.getState().save;
    list.replaceChildren(...allStages().map((stage) => stageCard(save, stage, () => gotoStage(store, stage.id))));
    if (import.meta.env.DEV) console.debug(`一覧の描画 ${(performance.now() - t0).toFixed(1)} ms`);
  };
  renderList();

  const coins = createCoinChip(store.getState().save.coins);
  const shop = h('button', { class: 'btn', type: 'button' }, 'ショップ');
  shop.addEventListener('click', () => gotoShop(store));
  const settings = h('button', { class: 'btn btn-icon', type: 'button', 'aria-label': '設定' }, '⚙');
  let sheet: Sheet | null = null;
  settings.addEventListener('click', () => {
    sheet?.close();
    sheet = openDataSheet(screen, store);
  });

  const screen = h(
    'div',
    { class: 'screen stage-select' },
    h('header', { class: 'header' }, h('h1', { class: 'header-title' }, '回路パズル'), coins.el, shop, settings),
    list,
  );
  root.append(screen);

  const unsubscribe = store.subscribe((state, prev) => {
    if (state.save === prev.save) return;
    coins.set(state.save.coins);
    renderList();
  });
  return () => {
    unsubscribe();
    sheet?.close();
    screen.remove();
  };
};
