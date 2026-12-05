// パズルのグラフの「目標」「許容幅」の出し隠し(凡例のトグル)。状態は面を開いている間だけ(セーブしない)。
export interface TargetView {
  targetHidden: boolean;
  bandHidden: boolean;
  toggleTarget(): void;
  toggleBand(): void;
}

export interface TargetToggle {
  /** グラフに渡す現在の状態。 */
  view(): TargetView;
  /** 「出力」で両方を表示に戻す(戻したら true)。 */
  show(): boolean;
  /** グラフを描き直すかどうかの判定の文字。 */
  key(): string;
}

export function createTargetToggle(refresh: () => void): TargetToggle {
  let targetHidden = false;
  let bandHidden = false;
  return {
    view: () => ({
      targetHidden,
      bandHidden,
      toggleTarget: () => ((targetHidden = !targetHidden), refresh()),
      toggleBand: () => ((bandHidden = !bandHidden), refresh()),
    }),
    show() {
      const changed = targetHidden || bandHidden;
      targetHidden = bandHidden = false;
      return changed;
    },
    key: () => `${targetHidden ? 't' : ''}${bandHidden ? 'b' : ''}`,
  };
}
