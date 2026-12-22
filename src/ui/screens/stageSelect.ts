import { CATALOG } from '../../board/catalog';
import { parseItemKey } from '../../board/items';
import { PART_DEBUT_STAGE } from '../../game/economy';
import type { PartType } from '../../board/model';
import { canPlay, isCleared, nextPick, unlockSources } from '../../game/progress';
import type { SaveData } from '../../game/progress';
import { allStages } from '../../stages';
import type { StageDef } from '../../stages/types';
import { displayNo, groupByWorld, worldOf } from '../../stages/worlds';
import type { WorldDef } from '../../stages/worlds';
import { chaptersForWorld } from '../../learn/chapters';
import { worldLearnTarget } from '../../learn/progress';
import { navIcon } from '../deskIcons';
import { h } from '../dom';
import { clearSelectFocus, gotoLearn, gotoStage, setNotice } from '../state';
import type { AppStore, MountScreen } from '../state';
import { symbolIcon } from '../tray';
import { customList } from './customList';
import { createDesk } from './desk';
import { homeHeader } from './homeHeader';
import { lockIcon, starIcon, starsView, thumbOf } from './stageCardParts';
import { createSectionNav } from './sectionNavView';
import { totalStars, worldNavItems, worldStars, worldStarsText } from '../worldNav';
import { worldIcon } from '../worldIcons';

export { worldStars, worldStarsText };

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

/** 鍵のかかったカードの短い文: 「22 か 23 をクリア」。 */
export function shortLockText(stageId: number): string {
  return `${unlockSources(stageId).map((id) => displayNo(id)).join(' か ')} をクリア`;
}

/** 鍵の文: 「面 4 をクリアすると解放」、条件が 2 つなら「面 3 か面 4 をクリアすると解放」。 */
export function lockText(stageId: number): string {
  return `${unlockSources(stageId).map((id) => `ステージ ${displayNo(id)}`).join(' か ')} をクリアすると解放`;
}

function stageCard(save: SaveData, stage: StageDef, next: boolean, onPick: () => void): HTMLElement {
  const playable = canPlay(save, stage.id);
  const cleared = playable && isCleared(save, stage.id); // 鍵が先(読み込んだセーブで、クリア済みなのに鍵の面がありうる)
  const cls = ['stage-card', playable ? '' : 'locked', cleared ? 'cleared' : '', next ? 'next' : ''].filter(Boolean).join(' ');
  // 下の行の右: つぎの面の「つぎはここ」が「練習」より先
  const tag = next ? h('b', { class: 'stage-next-tag' }, 'つぎはここ') : stage.practice ? h('span', { class: 'stage-card-practice' }, '練習') : null;
  const button = h(
    'button',
    { class: cls, type: 'button', 'data-stage-id': String(stage.id) },
    h(
      'span',
      { class: 'stage-card-head' },
      h('span', { class: 'stage-no' }, String(displayNo(stage.id))),
      h('span', { class: 'stage-name' }, stage.title),
    ),
    h('span', { class: 'stage-thumb' }, thumbOf(stage)),
    playable && !cleared ? debutEl(stage) : null,
    h(
      'span',
      { class: 'stage-card-foot' },
      playable
        ? starsView(cleared, save.stages[stage.id]?.stars)
        : h('span', { class: 'stage-lk', role: 'img', 'aria-label': lockText(stage.id) }, lockIcon(), shortLockText(stage.id)),
      tag,
    ),
  );
  if (playable) button.addEventListener('click', onPick);
  else button.disabled = true;
  return h('li', {}, button);
}

/** 見出しの「学ぶ」。学ぶの一覧のその章の見出しへ送る(T145・T153・T236)。 */
export function learnButton(chapterId: number, title: string, store: AppStore): HTMLElement {
  const b = h('button', { class: 'stage-world-learn', type: 'button', 'aria-label': `第 ${chapterId} 章 ${title} を学ぶ` }, navIcon('learn'), h('span', {}, '学ぶ'));
  b.addEventListener('click', () => gotoLearn(store, null, chapterId));
  return b;
}

function worldLearnButtons(worldId: number, save: SaveData, store: AppStore): HTMLElement[] {
  const chapters = chaptersForWorld(worldId);
  if (chapters.length === 0) return [];
  const c = worldLearnTarget(chapters, save);
  return [learnButton(c.id, c.title, store)];
}

/** ワールドの見出しと、その面のカードのグリッド(T55)。 */
function worldSection(store: AppStore, save: SaveData, world: WorldDef, stages: StageDef[], next: number | null, onPick: (stage: StageDef) => void): HTMLElement {
  const stars = worldStars(save, stages);
  const headId = `world-${world.id}`;
  return h(
    'section',
    { class: 'stage-world', 'aria-labelledby': headId },
    h(
      'h2',
      { class: 'stage-world-head', id: headId },
      worldIcon(world.id),
      h(
        'span',
        { class: 'stage-world-title' },
        h('span', { class: 'stage-world-no' }, String(world.id)),
        world.title,
        world.opensAfter !== undefined && !canPlay(save, world.stages[0])
          ? h('span', { class: 'stage-world-opens' }, `ステージ ${displayNo(world.opensAfter)} をクリアで開く`)
          : null,
      ),
      h(
        'span',
        {
          class: stars.got === stars.total ? 'stage-world-stars complete' : 'stage-world-stars',
          role: 'img',
          'aria-label': `星 ${stars.got} / ${stars.total}`,
        },
        starIcon(true),
        `${stars.got} / ${stars.total}`,
      ),
      ...worldLearnButtons(world.id, save, store),
    ),
    h('ul', { class: 'stage-grid' }, ...stages.map((stage) => stageCard(save, stage, stage.id === next, () => onPick(stage)))),
  );
}

export const mountStageSelect: MountScreen = (root, store) => {
  // スクロールするのはワールドをまとめた箱(描き直しても位置を保つ)
  // 作業机は一覧の先頭に置き、一覧と一緒に流す(PC 幅では CSS の position: fixed で両脇へ出る)。
  // 描き直すのは cards の中だけにして、棚のスクロールの位置と飾りの動きを途切れさせない(T371)
  const cards = h('div', { class: 'stage-cards' });
  const list = h('div', { class: 'stage-worlds' });
  const desk = createDesk(store, () => screen, list);
  list.append(desk.el, cards);
  const nav = createSectionNav(list, {
    ariaLabel: 'ワールドの目次',
    headSelector: '.stage-world-head[id^="world-"]',
    idOfHead: (head) => Number(head.id.slice('world-'.length)),
    label: (it) => `ワールド ${it.id} ${it.title} ${it.sub} ${worldStarsText(it)}${it.locked ? '(鍵)' : it.complete ? '(全部取った)' : ''}`,
    statText: (it) => `${it.got}/${it.total}`,
    icon: (it) => worldIcon(it.id),
  });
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
    const groups = groupByWorld(allStages());
    const next = nextPick(save);
    cards.replaceChildren(...customList(store, () => screen), ...groups.map((g) => worldSection(store, save, g.world, g.stages, next, pick)));
    const items = worldNavItems(save, groups);
    const sum = totalStars(items);
    nav.render(items, { text: h('span', {}, starIcon(true), h('b', {}, String(sum.got)), ` / ${sum.total}`), label: `星の合計 ${sum.got} / ${sum.total}` });
    if (import.meta.env.DEV) console.debug(`一覧の描画 ${(performance.now() - t0).toFixed(1)} ms`);
  };
  renderList();

  const header = homeHeader(store, () => screen, 'puzzle');
  const screen = h(
    'div',
    { class: 'screen stage-select home-look' },
    header.el,
    banner,
    // 目次と一覧(幅 900 px 以上は左右に、未満は目次のバーが上。T235)
    h('div', { class: 'stage-body' }, nav.el, list),
    header.bottomNav,
  );
  root.append(screen);
  header.showIntroIfNew(); // 新しいセーブだけ、はじめての案内(T279)

  // 面から戻ったときは、その面のカードを画面の中ほどに出す(T205)。ホームの行き先のボタンから来たときは合わせない
  const focusId = store.getState().selectFocus;
  if (focusId !== undefined) {
    clearSelectFocus(store);
    requestAnimationFrame(() => {
      list.querySelector(`[data-stage-id="${focusId}"]`)?.scrollIntoView({ block: 'center' });
      const world = worldOf(focusId);
      if (world) nav.pin(world.id);
      else nav.sync();
    });
  } else requestAnimationFrame(() => nav.sync());

  const unsubscribe = store.subscribe((state, prev) => {
    if (state.notice !== prev.notice) paintNotice();
    if (state.save === prev.save) return;
    header.setCoins(state.save.coins);
    desk.render(state.save);
    renderList();
  });
  return () => {
    unsubscribe();
    header.destroy();
    desk.destroy();
    nav.destroy();
    screen.remove();
  };
};
