import './ui/styles/index.css';
import { browserStorage, startApp } from './ui/app';
import { runMeasureHook } from './ui/devHooks';
import { addCoins, gotoStage, loadReference, resetSave } from './ui/state';
import type { AppState } from './ui/state';

declare global {
  interface Window {
    /** 開発時だけ出すデバッグ用の入口。 */
    __cp?: {
      goto(stageId: number): void;
      loadReference(stageId: number): void;
      getState(): AppState;
      addCoins(n: number): void;
      resetSave(): void;
      /** 演出なしで「出力」を押して、結果まで進める。 */
      measure(): void;
    };
  }
}

const root = document.querySelector<HTMLDivElement>('#app');
if (root) {
  const store = startApp(root, browserStorage());
  if (import.meta.env.DEV) {
    window.__cp = {
      goto: (stageId) => gotoStage(store, stageId),
      loadReference: (stageId) => loadReference(store, stageId),
      getState: () => store.getState(),
      addCoins: (n) => addCoins(store, n),
      resetSave: () => resetSave(store),
      measure: () => runMeasureHook(),
    };
  }
}
