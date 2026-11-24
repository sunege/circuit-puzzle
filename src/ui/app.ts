import { mountPlay } from './screens/play';
import { mountShop } from './screens/shop';
import { mountStageSelect } from './screens/stageSelect';
import { createAppStore } from './state';
import type { AppState, AppStore, MountScreen } from './state';

/** 画面を切り替える単位。同じ画面でも面が変わったら作り直す。 */
function screenKey(s: AppState): string {
  if (s.screen === 'play') return s.play ? `play:${s.play.stageId}` : 'stageSelect';
  return s.screen;
}

function mountFor(s: AppState): MountScreen {
  if (s.screen === 'play' && s.play) return mountPlay;
  if (s.screen === 'shop') return mountShop;
  return mountStageSelect;
}

/** root にアプリを描き、ストアを返す。 */
export function startApp(root: HTMLElement): AppStore {
  const store = createAppStore();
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
  return store;
}
