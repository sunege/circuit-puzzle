// 実験室の回路例の画面(T243): 見本とクリアした面の想定回路を、面の一覧と同じ並び・目次で選んで実験室に開く。
import { CATALOG } from '../../board/catalog';
import { isFavorite, pinnedGroups, toggleFavorite } from '../../game/labExamplePins';
import { filterGroups, usedPartTypes } from '../../game/labExamplesFilter';
import { KIT_GROUP_ID, KIT_PEN_GROUP_ID, KIT_TRACER_GROUP_ID, canOpenExample, labExampleGroups, labExampleParts, labHasWork, openLabExample, partChips } from '../../game/labExamples';
import type { LabExampleGroup, LabExampleItem } from '../../game/labExamples';
import { isCleared } from '../../game/progress';
import type { SaveData } from '../../game/progress';
import { allStages } from '../../stages';
import { deskKitIcon } from '../deskIcons';
import { DESK_KITS } from '../deskModel';
import { confirmDialog } from '../dialog';
import { h } from '../dom';
import { backFromLabExamples, leaveLabExamples, updateSave } from '../state';
import type { AppStore, MountScreen } from '../state';
import { symbolIcon } from '../tray';
import type { SectionNavItem } from '../sectionNav';
import { sumItems } from '../sectionNav';
import { createFilterBar } from './labExamplesFilterBar';
import { createSectionNav } from './sectionNavView';
import { lockIcon, thumbOf } from './stageCardParts';

const HEAD_ID = 'lab-ex-world-';
const PIN_HEAD_ID = 'lab-ex-pin-';
/** キットを持っていないときのカードの文(T286)。 */
export const KIT_LOCK_TEXT = 'ショップのシンセサイザーのキットで並びます';
/** トレーサーのキットを持っていないときのカードの文(T295)。 */
export const TRACER_LOCK_TEXT = 'ショップのカーブトレーサーのキットで並びます';
/** お絵かきのキットを持っていないときのカードの文(T300)。 */
export const PEN_LOCK_TEXT = 'ショップのお絵かきのキットで並びます';
export const REPLACE_MESSAGE = '今のボードは置き換わります(保存した回路は残ります)';

/** 見本・キットの欄(ワールドではない)。 */
const isNoteGroup = (id: number): boolean => id === 0 || id === KIT_GROUP_ID || id === KIT_TRACER_GROUP_ID || id === KIT_PEN_GROUP_ID;

const openCount = (g: LabExampleGroup): number => g.items.filter((i) => i.open).length;

/** 目次の項目: 数は「開ける数 / 全部」。 */
export function labExampleNavItems(groups: readonly LabExampleGroup[]): SectionNavItem[] {
  return groups.map((g) => {
    const got = openCount(g);
    const stageNos = g.items.map((i) => i.no).filter((n): n is number => n !== null);
    return {
      id: g.id,
      no: g.id === 0 ? '見' : g.id === KIT_GROUP_ID ? '鍵' : g.id === KIT_TRACER_GROUP_ID ? '特' : g.id === KIT_PEN_GROUP_ID ? '絵' : String(g.id),
      title: g.title,
      sub: isNoteGroup(g.id) ? `${g.items.length} 件` : `ステージ ${stageNos[0]}〜${stageNos[stageNos.length - 1]}`,
      got,
      total: g.items.length,
      complete: got === g.items.length,
      locked: got === 0,
    };
  });
}

const statText = (it: { got: number; total: number }): string => `${it.got} / ${it.total}`;

function partsEl(key: string): HTMLElement | null {
  const { shown, more } = partChips(labExampleParts(key));
  if (shown.length === 0) return null;
  return h(
    'span',
    { class: 'stage-debut lab-ex-parts' },
    ...shown.map((t) => h('span', { class: 'stage-debut-item' }, symbolIcon(t), CATALOG[t].label)),
    more > 0 ? h('span', { class: 'lab-ex-more' }, `ほか ${more}`) : null,
  );
}

function card(item: LabExampleItem, fav: boolean, cleared: boolean, onPick: () => void, onStar: () => void): HTMLElement {
  const stage = item.stageId === undefined ? undefined : allStages().find((s) => s.id === item.stageId);
  const cls = ['stage-card', 'lab-ex-card', item.open ? '' : 'locked', item.kind === 'stage' ? '' : 'sample', cleared ? 'cleared' : ''].filter(Boolean).join(' ');
  const button = h(
    'button',
    { class: cls, type: 'button', 'data-example-key': item.key, 'data-action': 'lab-example' },
    h(
      'span',
      { class: 'stage-card-head' },
      h('span', { class: 'stage-no' }, item.no === null ? (item.kind === 'kit' || item.kind === 'tracer' || item.kind === 'pen' ? 'キット' : '見本') : String(item.no)),
      h('span', { class: 'stage-name' }, item.name),
    ),
    item.kind !== 'stage'
      ? h(
          'span',
          { class: 'lab-ex-body' },
          h('span', { class: 'lab-ex-note' }, item.note ?? ''),
          item.kind !== 'sample' && !item.open ? h('span', { class: 'lab-ex-kit-lock' }, lockIcon(), item.kind === 'kit' ? KIT_LOCK_TEXT : item.kind === 'tracer' ? TRACER_LOCK_TEXT : PEN_LOCK_TEXT) : null,
        )
      : h(
          'span',
          { class: 'stage-thumb' },
          stage ? thumbOf(stage) : null,
        ),
    h(
      'span',
      { class: 'stage-card-foot' },
      item.open ? partsEl(item.key) : null,
      !item.open && item.kind === 'stage' ? h('span', { class: 'stage-lk' }, lockIcon(), `ステージ ${item.no} をクリアすると並びます`) : null, item.sound ? h('span', { class: 'lab-ex-sound', title: '音のステージ', 'aria-label': '音のステージ' }, '♪') : null,
    ),
  );
  if (item.open) button.addEventListener('click', onPick);
  else button.disabled = true;
  if (!item.open) return h('li', { class: 'lab-ex-item' }, button);
  const star = h(
    'button',
    { class: 'lab-ex-star', type: 'button', 'data-star-key': item.key, 'aria-pressed': String(fav), 'aria-label': `${item.name}をお気に入り${fav ? 'から外す' : 'に入れる'}`, title: fav ? 'お気に入りから外す' : 'お気に入りに入れる' },
    fav ? '★' : '☆',
  );
  star.addEventListener('click', onStar);
  return h('li', { class: 'lab-ex-item' }, button, star);
}

function section(group: LabExampleGroup, favs: (key: string) => boolean, cleared: (item: LabExampleItem) => boolean, onPick: (item: LabExampleItem) => void, onStar: (item: LabExampleItem) => void): HTMLElement {
  const pinned = group.id < 0;
  const headId = `${pinned ? PIN_HEAD_ID : HEAD_ID}${pinned ? -group.id : group.id}`;
  const nos = group.items.map((i) => i.no).filter((n): n is number => n !== null);
  const kit = DESK_KITS.find((k) => k.groupId === group.id); // ショップで買うキットの欄には、机と同じ絵
  return h(
    'section',
    { class: 'stage-world', 'aria-labelledby': headId },
    h(
      'h2',
      { class: 'stage-world-head', id: headId },
      group.id <= 0 || isNoteGroup(group.id) ? null : h('span', { class: 'stage-world-no' }, String(group.id)),
      kit ? deskKitIcon(kit.id) : null,
      h('span', { class: 'stage-world-title' }, group.title),
      h('span', { class: 'stage-world-range' }, group.id <= 0 || isNoteGroup(group.id) ? `${group.items.length} 件` : `ステージ ${nos[0]}〜${nos[nos.length - 1]}`),
      pinned ? null : h('span', { class: 'stage-world-stars' }, `開ける ${statText({ got: openCount(group), total: group.items.length })}`),
    ),
    h('ul', { class: 'stage-grid' }, ...group.items.map((item) => card(item, favs(item.key), cleared(item), () => onPick(item), () => onStar(item)))),
  );
}

/** 開く(盤に置き換わる物があれば確かめてから)。 */
async function pickLabExample(store: AppStore, host: HTMLElement, key: string): Promise<void> {
  const save: SaveData = store.getState().save;
  if (!canOpenExample(save, key)) return;
  if (labHasWork(save) && !(await confirmDialog(host, REPLACE_MESSAGE, '開く'))) return;
  updateSave(store, (s) => openLabExample(s, key, Date.now()));
  leaveLabExamples(store);
}

export const mountLabExamples: MountScreen = (root, store) => {
  const sections = h('div', { class: 'lab-ex-sections' }); // 描き直す欄だけを入れる(探す欄は作り直さない)
  const list = h('div', { class: 'stage-worlds' }); // スクロールする箱。説明・探す欄も一緒に流れる
  const nav = createSectionNav(list, {
    ariaLabel: '回路例の目次',
    headSelector: `.stage-world-head[id^="${HEAD_ID}"]`,
    idOfHead: (head) => Number(head.id.slice(HEAD_ID.length)),
    label: (it) => `${isNoteGroup(it.id) ? '' : `ワールド ${it.id} `}${it.title} ${it.sub} 開ける ${statText(it)}${it.locked ? '(まだ開けない)' : ''}`,
    statText,
  });
  const screen = h('div', { class: 'screen stage-select lab-examples home-look' });
  const types = usedPartTypes(labExampleGroups(store.getState().save));
  const bar = createFilterBar(types, () => refresh());
  const onStar = (item: LabExampleItem, sectionHead: string): void => {
    updateSave(store, (s) => toggleFavorite(s, item.key));
    refresh();
    list.querySelector<HTMLElement>(`#${sectionHead} ~ ul [data-star-key="${CSS.escape(item.key)}"]`)?.focus();
  };
  const empty = h('p', { class: 'lab-ex-empty' }, '合う回路例がありません');
  function refresh(): void {
    const save = store.getState().save;
    const query = bar.query();
    const groups = labExampleGroups(save);
    const shown = filterGroups(groups, query);
    const pinned = filterGroups(pinnedGroups(groups, save), query);
    const favs = (key: string): boolean => isFavorite(save, key);
    const heads = (g: LabExampleGroup): string => (g.id < 0 ? `${PIN_HEAD_ID}${-g.id}` : `${HEAD_ID}${g.id}`);
    const cleared = (item: LabExampleItem): boolean => item.stageId !== undefined && isCleared(save, item.stageId);
    sections.replaceChildren(
      ...[...pinned, ...shown].map((g) => section(g, favs, cleared, (item) => void pickLabExample(store, screen, item.key), (item) => onStar(item, heads(g)))),
      ...(pinned.length + shown.length === 0 ? [empty] : []),
    );
    const items = labExampleNavItems(shown);
    const sum = sumItems(items);
    nav.render(items, { text: `開ける ${statText(sum)}`, label: `開ける回路例 ${sum.got} / ${sum.total}` });
    nav.sync();
  }
  list.append(
    h('p', { class: 'lab-ex-lead' }, '見本と、クリアしたステージの想定回路です。開くと実験室のボードに写り、値を変えたり部品を足したりして遊べます。'),
    bar.el,
    sections,
  );
  refresh();
  const focus = store.getState().labExamplesFocus;
  const back = h('button', { class: 'btn btn-icon', type: 'button', 'aria-label': focus === undefined ? '実験室へ戻る' : 'ホームへ戻る', 'data-action': 'lab-examples-back' }, '←');
  back.addEventListener('click', () => backFromLabExamples(store));
  screen.append(
    h('header', { class: 'header' }, back, h('h1', { class: 'header-title' }, '回路例')),
    h('div', { class: 'stage-body' }, nav.el, list),
  );
  root.append(screen);
  // 机のキットから来たときは、その欄の見出しを一番上に
  requestAnimationFrame(() => (focus === undefined ? nav.sync() : nav.jump(focus)));
  return () => {
    nav.destroy();
    screen.remove();
  };
};
