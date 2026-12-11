# T125: 実験室のグラフの表示の状態と、凡例のトグル

## 目的
実験室のグラフで、チャンネル(測定点)ごとに表示・非表示を切り替えられるようにする。グラフの凡例をそのままトグルボタンにする。あわせて、T126〜T131 の計測器が使う「グラフの表示の状態」を用意する。

## 読むもの
- `docs/architecture.md` の 8.5・8.14・10「第 7 回の改善」の「グラフの表示の状態」
- `tickets/done/T124-lab-timestep-envelope.md` の実装メモ
- `src/ui/graph.ts`・`src/ui/graphLab.ts`(T124)・`src/ui/graphLegend.ts`、`src/ui/screens/measureController.ts`(398 行。`draw`)、`src/ui/screens/graphScrub.ts`、`src/ui/screens/play.ts`(実験室のグラフの部品を作る所)

## 作るもの
- **表示の状態**(純粋。新しいファイル `src/ui/labView.ts`):
  ```ts
  export interface LabGraphView {
    hidden: readonly boolean[];                 // 測定点の並び(probeLabels)ごと。T125
    time: { center: number; div: number } | null; // T126。null = 全体
    volt: { div: number } | null;                 // T126。null = 自動
    cursors: readonly number[];                   // T127。0〜2 本 [V]
  }
  export const DEFAULT_LAB_VIEW: LabGraphView
  export function toggleHidden(view, p): LabGraphView
  ```
  実験室を開いている間だけ覚える(セーブしない)。測定点を足す・消すと並びが変わるので、`hidden` は長さが足りなければ false とみなす。
- **持つ場所**: 新しいファイル `src/ui/screens/labScope.ts` に `createLabScope(onChange): { get(): LabGraphView; set(view): void; ... }` を作り、play.ts は実験室のときだけ作って measureController に渡す(`MeasureControllerOptions.labView?: () => LabGraphView`)。measureController.ts は 398 行なので、足すのは数行にとどめ、超えるなら `draw` の引数づくりを別ファイルに出す。
- **描画**: `GraphInput.labView?: LabGraphView` を足す。実験室で `hidden[p]` の測定点は、出力・試しの線を描かず、縦軸の範囲にも入れず、時刻の線の丸も出さない(`GraphGeometry.paths[p]` は空の配列)。
- **凡例のトグル**(実験室だけ。`graphLegend.ts`):
  - 凡例の項目ごとに `<g class="g-legend-item" role="button" tabindex="0" aria-pressed="true|false" aria-label="OUT1 を隠す|出す">` で包み、押す(クリック・Enter・Space)と `toggleHidden` → 描き直す。隠した項目は見本の線と文字を薄く(`opacity: 0.35`)し、文字に取り消し線。
  - 押す範囲は項目の幅 × 高さ 24 px 以上(透明な rect を下に敷く)。
  - 凡例の上の `pointerdown` は `stopPropagation` して、グラフをなぞる操作(graphScrub)を始めない。
  - XY 表示では今までどおり凡例を出さない(XY は隠した測定点に関係なく 1 つ目と 2 つ目を使う)。
- ふつうの面の凡例は今のまま(押せない)。
- architecture.md の 8.14 を書き換え、10「第 7 回の改善」の「グラフの表示の状態」に「T125 実装済み(hidden・凡例)」と書く。

## テスト
- `toggleHidden`: 2 回で元に戻る。長さの足りない `hidden` に対して p = 2 を押すと、長さ 3 で `[false, false, true]`。
- `renderGraph` は DOM が要るので、隠したときの「縦軸の範囲から外す」部分を純粋な関数に分けてテストする(例: 2 つの測定点 0〜1 V と 0〜9 V で、2 つ目を隠すと範囲の上が 9 V にならない)。

## 受け入れ基準
- [ ] プレビューの実験室で測定点を 2 つ以上つないで「出力」し、凡例の OUT2 を押すと OUT2 の線が消え、もう一度押すと戻る
- [ ] 凡例を押しても再生の時刻が動かない
- [ ] 隠した測定点の時刻の丸が出ない
- [ ] `npm run check` が成功する

## 対象外
- ふつうの面の凡例のトグル
- 拡大・カーソル(T126・T127)

## 実装メモ
- `ui/labView.ts`(`isHidden`・`visibleItems` も)、`screens/labScope.ts`、`LegendToggle`(graphLegend.ts)。測定点を隠すと `paths[p]` は空で、graphCursor の丸も自動で消える。
- measureController.ts は 400 行対策でインターフェースを `measureTypes.ts` に出した(325 行。re-export あり)。graph.ts は 359 行。
- 隠したときの縦軸は `visibleItems` で範囲から外す(ripple の拡大・通常の両方)。凡例を押して描き直すと、キーボードの焦点は外れる。
- プレビューでの画面確認はしていない(テスト・型のみ)。→ T126 の前にプレビューで確認した(OUT2 を押すと線と丸が消え、時刻は動かない。不具合なし)。
