import './ui/styles/index.css';
import type { ExplainChange, ExplainTryResult } from './learn/explainTry';
import { browserStorage, startApp } from './ui/app';
import { runMeasureHook } from './ui/devHooks';
import { devPlace } from './ui/devPlace';
import { addCoins, setUnlockAll, gotoStage, loadReference, resetSave } from './ui/state';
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
      /** デバッグ用の全開放を付け外しする(T79)。 */
      unlockAll(on?: boolean): void;
      /** 演出なしで「出力」を押して、結果まで進める。 */
      measure(): void;
      /** 面の上限・手持ちを無視して、今の盤に部品を 1 個足す(履歴に 1 件)。置けなければ console に理由。 */
      place(type: string, x: number, y: number, rot?: number, value?: number): void;
      /** 想定解に変更を加えて計算し、測定点・印の数値と本物の判定を返す(解説を書くため。T344)。セーブには触れない。 */
      explainTry(stageId: number, change?: ExplainChange): Promise<ExplainTryResult>;
      /** そのワールドの解説の全カードを縦に並べて重ねる。もう一度呼ぶと閉じる(T344)。 */
      explainPage(worldId: number): Promise<string>;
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
      unlockAll: (on = true) => setUnlockAll(store, on),
      measure: () => runMeasureHook(),
      place: (type, x, y, rot = 0, value) => devPlace(store, type, x, y, rot, value),
      explainTry: async (stageId, change) => (await import('./ui/devExplain')).explainTry(stageId, change),
      explainPage: async (worldId) => (await import('./ui/devExplain')).explainPage(worldId),
    };
  }
}
