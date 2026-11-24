import './ui/styles.css';
import { startApp } from './ui/app';
import { gotoStage, loadReference } from './ui/state';
import type { AppState } from './ui/state';

declare global {
  interface Window {
    /** 開発時だけ出すデバッグ用の入口。 */
    __cp?: { goto(stageId: number): void; loadReference(stageId: number): void; getState(): AppState };
  }
}

const root = document.querySelector<HTMLDivElement>('#app');
if (root) {
  const store = startApp(root);
  if (import.meta.env.DEV) {
    window.__cp = {
      goto: (stageId) => gotoStage(store, stageId),
      loadReference: (stageId) => loadReference(store, stageId),
      getState: () => store.getState(),
    };
  }
}
