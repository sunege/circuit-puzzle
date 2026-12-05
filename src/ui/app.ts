import { loadSave, writeSave } from '../game/save';
import type { KeyValueStorage } from '../game/save';
import { watchLabShare } from './labShareLoader';
import { applyLooks } from './looks';
import { mountLabExamples } from './screens/labExamples';
import { mountLearn } from './screens/learn';
import { mountPlay } from './screens/play';
import { mountShop } from './screens/shop';
import { mountStageSelect } from './screens/stageSelect';
import { createAppStore } from './state';
import type { AppState, AppStore, MountScreen } from './state';

/** 画面を切り替える単位。同じ画面でも面が変わったら作り直す。 */
function screenKey(s: AppState): string {
  if (s.screen === 'play') return s.play ? `play:${s.play.stageId}` : 'stageSelect';
  if (s.screen === 'learn') return `learn:${s.learn?.lessonId ?? 'list'}`;
  return s.screen;
}

function mountFor(s: AppState): MountScreen {
  if (s.screen === 'play' && s.play) return mountPlay;
  if (s.screen === 'shop') return mountShop;
  if (s.screen === 'labExamples') return mountLabExamples;
  if (s.screen === 'learn') return mountLearn;
  return mountStageSelect;
}

/** ブラウザの localStorage。使えない環境(プライベートモードなど)では null。 */
export function browserStorage(): KeyValueStorage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

/** root にアプリを描き、ストアを返す。storage があれば進行データを読み込み、変わるたびに保存する。 */
export function startApp(root: HTMLElement, storage: KeyValueStorage | null = null): AppStore {
  const store = createAppStore(storage ? loadSave(storage) : undefined);
  if (storage) {
    // 保存に失敗しても(容量超過・無効化)遊びは続ける
    store.subscribe((state, prev) => {
      if (state.save === prev.save) return;
      try {
        writeSave(storage, state.save);
      } catch {
        /* 保存せずに続ける */
      }
    });
  }
  // 見た目の品物(T185): 起動時と、save が変わったときに <html> へ当てる
  applyLooks(document.documentElement, store.getState().save);
  store.subscribe((state, prev) => {
    if (state.save !== prev.save) applyLooks(document.documentElement, state.save);
  });
  let key = '';
  let unmount: (() => void) | null = null;

  const render = (): void => {
    const state = store.getState();
    const next = screenKey(state);
    if (next === key) return;
    key = next;
    unmount?.();
    root.replaceChildren();
    unmount = mountFor(state)(root, store);
  };

  store.subscribe(render);
  render();
  watchLabShare(store);
  return store;
}
