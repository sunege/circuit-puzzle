import { CATALOG } from '../../board/catalog';
import { parseItemKey } from '../../board/items';
import { PART_DEBUT_STAGE } from '../../game/economy';
import type { PartType } from '../../board/model';
import { canPlay, canPlayLab, isCleared, LAB_UNLOCK_STAGE, unlockSources } from '../../game/progress';
import type { SaveData } from '../../game/progress';
import { allStages } from '../../stages';
import { LAB_STAGE_ID } from '../../stages/lab';
import type { StageDef } from '../../stages/types';
import { practiceTag } from '../practiceTag';
import { displayNo, groupByWorld } from '../../stages/worlds';
import type { WorldDef } from '../../stages/worlds';
import { createCoinChip } from '../coins';
import { chaptersForWorld } from '../../learn/chapters';
import { worldLearnTarget } from '../../learn/progress';
import { h } from '../dom';
import type { Sheet } from '../sheet';
import { clearSelectFocus, gotoLearn, gotoShop, gotoStage, setNotice } from '../state';
import type { AppStore, MountScreen } from '../state';
import { symbolIcon } from '../tray';
import { openDataSheet } from './dataSheet';
import { openChapter } from './learn';
import { customList } from './customList';
import { createDesk } from './desk';
import { homeTabs } from './homeTabs';
import { starsView, thumbOf } from './stageCardParts';

const STAR_KEYS = ['clear', 'precision', 'cost'] as const;

/** そのワールドで取った星の数と、取れる星の数(面の数 × 3)。 */
export function worldStars(save: SaveData, stages: readonly StageDef[]): { got: number; total: number } {
  let got = 0;
  for (const stage of stages) {
    const stars = save.stages[stage.id]?.stars;
    got += STAR_KEYS.filter((k) => stars?.[k]).length;
  }
  return { got, total: stages.length * STAR_KEYS.length };
}

/** ワールドの見出しの星の文「★ 12 / 15」。 */
export function worldStarsText(stars: { got: number; total: number }): string {
  return `★ ${stars.got} / ${stars.total}`;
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
  return `${unlockSources(stageId).map((id) => `面 ${displayNo(id)}`).join(' か')} をクリアすると解放`;
}

function stageCard(save: SaveData, stage: StageDef, onPick: () => void): HTMLElement {
  const playable = canPlay(save, stage.id);
  const cleared = isCleared(save, stage.id);
  const cls = ['stage-card', playable ? '' : 'locked', cleared ? 'cleared' : ''].filter(Boolean).join(' ');
  const button = h(
    'button',
    { class: cls, type: 'button', 'data-stage-id': String(stage.id) },
    h(
      'span',
      { class: 'stage-card-head' },
      h('span', { class: 'stage-no' }, String(displayNo(stage.id))),
      stage.practice ? practiceTag() : null,
      h('span', { class: 'stage-name' }, stage.title),
    ),
    h(
      'span',
      { class: 'stage-thumb' },
      thumbOf(stage),
      playable ? null : h('span', { class: 'stage-lock' }, h('span', { class: 'stage-lock-icon' }, '🔒'), lockText(stage.id)),
    ),
    h('span', { class: 'stage-card-foot' }, playable ? starsView(isCleared(save, stage.id), save.stages[stage.id]?.stars) : null, debutEl(stage)),
  );
  if (playable) button.addEventListener('click', onPick);
  else button.disabled = true;
  return h('li', {}, button);
}

/** 一覧の先頭の「実験室」のカード(T72)。面 10 をクリアするまでは薄くして押せない。 */
function labCard(save: SaveData, onPick: () => void): HTMLElement {
  const open = canPlayLab(save);
  const button = h(
    'button',
    { class: open ? 'stage-card stage-lab-card' : 'stage-card stage-lab-card locked', 'data-stage-id': String(LAB_STAGE_ID) },
    h('span', { class: 'stage-lab-name' }, '🔬 実験室'),
    h('span', { class: 'stage-lab-sub' }, open ? '目標なしで、自由に組んで波形を見る' : `面 ${displayNo(LAB_UNLOCK_STAGE)} をクリアすると開く`),
  );
  if (open) button.addEventListener('click', onPick);
  else button.disabled = true;
  return h('section', { class: 'stage-lab', 'aria-label': '実験室' }, button);
}

/** 見出しの「学ぶ」。学ぶの一覧でその章を開いて、そこへ送る(T145・T153)。 */
export function learnButton(chapterId: number, title: string, store: AppStore): HTMLElement {
  const b = h('button', { class: 'stage-world-learn', type: 'button', 'aria-label': `第 ${chapterId} 章 ${title} を学ぶ` }, '学ぶ');
  b.addEventListener('click', () => {
    openChapter(store, chapterId);
    gotoLearn(store);
    requestAnimationFrame(() => document.getElementById(`learn-chapter-${chapterId}`)?.scrollIntoView({ block: 'start' }));
  });
  return b;
}

function worldLearnButtons(worldId: number, save: SaveData, store: AppStore): HTMLElement[] {
  const chapters = chaptersForWorld(worldId);
  if (chapters.length === 0) return [];
  const c = worldLearnTarget(chapters, save);
  return [learnButton(c.id, c.title, store)];
}

/** ワールドの見出しと、その面のカードのグリッド(T55)。 */
function worldSection(store: AppStore, save: SaveData, world: WorldDef, stages: StageDef[], onPick: (stage: StageDef) => void): HTMLElement {
  const stars = worldStars(save, stages);
  const headId = `world-${world.id}`;
  return h(
    'section',
    { class: 'stage-world', 'aria-labelledby': headId },
    h(
      'h2',
      { class: 'stage-world-head', id: headId },
      h('span', { class: 'stage-world-no' }, String(world.id)),
      h('span', { class: 'stage-world-title' }, world.title),
      h('span', { class: 'stage-world-range' }, `面 ${displayNo(world.stages[0])}〜${displayNo(world.stages[world.stages.length - 1])}`),
      ...(world.opensAfter !== undefined && !canPlay(save, world.stages[0])
        ? [h('span', { class: 'stage-world-opens' }, `面 ${displayNo(world.opensAfter)} をクリアで開く`)]
        : []),
      ...worldLearnButtons(world.id, save, store),
      h(
        'span',
        {
          class: stars.got === stars.total ? 'stage-world-stars complete' : 'stage-world-stars',
          'aria-label': `星 ${stars.got} / ${stars.total}`,
        },
        worldStarsText(stars),
      ),
    ),
    h('ul', { class: 'stage-grid' }, ...stages.map((stage) => stageCard(save, stage, () => onPick(stage)))),
  );
}

export const mountStageSelect: MountScreen = (root, store) => {
  // スクロールするのはワールドをまとめた箱(描き直しても位置を保つ)
  const list = h('div', { class: 'stage-worlds' });
  const banner = h('p', { class: 'lab-error stage-notice', role: 'alert' });
  const paintNotice = (): void => {
    banner.textContent = store.getState().notice ?? '';
  };
  banner.addEventListener('click', () => setNotice(store, null));
  paintNotice();

  const renderList = (): void => {
    const t0 = performance.now();
    const save = store.getState().save;
    const pick = (stage: StageDef): void => gotoStage(store, stage.id);
    list.replaceChildren(labCard(save, () => gotoStage(store, LAB_STAGE_ID)), ...customList(store, () => screen), ...groupByWorld(allStages()).map((g) => worldSection(store, save, g.world, g.stages, pick)));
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

  const desk = createDesk(store, () => screen);
  const screen = h(
    'div',
    { class: 'screen stage-select' },
    h('header', { class: 'header' }, h('h1', { class: 'header-title' }, '回路パズル'), coins.el, shop, settings),
    homeTabs(store, 'puzzle'),
    desk.el,
    banner,
    list,
  );
  root.append(screen);

  // 面から戻ったときは、その面のカードを画面の中ほどに出す(T205)。ホームのタブから来たときは合わせない
  const focusId = store.getState().selectFocus;
  if (focusId !== undefined) {
    clearSelectFocus(store);
    requestAnimationFrame(() => list.querySelector(`[data-stage-id="${focusId}"]`)?.scrollIntoView({ block: 'center' }));
  }

  const unsubscribe = store.subscribe((state, prev) => {
    if (state.notice !== prev.notice) paintNotice();
    if (state.save === prev.save) return;
    coins.set(state.save.coins);
    desk.render(state.save);
    renderList();
  });
  return () => {
    unsubscribe();
    sheet?.close();
    desk.destroy();
    screen.remove();
  };
};
