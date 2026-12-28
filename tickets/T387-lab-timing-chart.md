# T387: 実験室のタイミングチャート

## 目的
実験室の「グラフの種類」に、信号ごとに段を並べる「タイミング」を足す。

## 読むもの
- `docs/spec/3.76-lab-scope-timing.md` の「3. タイミングチャート」
- `docs/spec/3.76-proto/proto.patch` の `graphLabTiming.ts`・`compactPlay.ts`・`compact.css`・`measureController.ts` の分
- `docs/arch/ui-graph.md` の「グラフの描画」「演出と再生」、T377 の段分け(`src/ui/graphLanes.ts`)
- `src/ui/graphProbes.ts`・`graphLab.ts`・`graphRenderers.ts`・`screens/graphModeButton.ts`・`graphCursor.ts` の `placeReads`

## 作るもの
- `GraphMode` に `'timing'`(表記「タイミング」、段差の絵)。`GraphGeometry.kind` にも `'timing'` を足すと、水平カーソルは今の判定のまま出なくなる
- 段の並び・縦の範囲(純粋、テストつき): 隠した段を除く、0 を含む、20 mV・20 µA の下限
- `renderLabTimingGraph(svg, GraphInput): GraphGeometry`。`paths`・`valueAt` は測定点の番号の順(隠した段は空)、CH は `scopePaths`。描き方の種類の表 `RENDERERS.timing` は論理のパズルの面も使うので、`stage.lab` で分ける
- 時刻の線の値: `readouts` に CH の分も入れる(色のために class を持たせてよい)。窓の端の半列ぶん外の時刻は端の値を返す
- 段の数に合わせたグラフの領域の高さ(ほかの種類に変えたら戻す)。`measureController.ts` は 399 行なので、呼ぶだけにして中身は新しいファイルに置く
- 狭い画面の帯: `.timing-body` で凡例を隠し、中で縦にスクロール(縦のスクロールと、横になぞって時刻を動かす操作の両方が効く)
- 「表示」: タイミングのときは「電圧」と CH の行を出さない
- 文書: `docs/arch/ui-graph.md` か `ui-lab-sound.md`(30 KB を超えるなら、実験室のタイミングの節を新しいファイルに分け、`architecture.md` の表に足す)

## 受け入れ基準
- [ ] `npm run check` が通る
- [ ] プレビューの 375×553・PC の幅で、出力の前・演出中・出力のあと・再生・なぞる・盤を変えたあと・拡大中・全画面の 8 つの状態を見る。札・数字・線が重ならない
- [ ] 電流計のある回路(回路例「カレントミラー」id 138 = ステージ 72)で電流の段が mA で出る。凡例で段を隠すと残りが高くなる
- [ ] 3 OUT + 電流計 2 つ + 2 CH(7 段)でも全部の段が見られる(狭い画面の帯はスクロール)
- [ ] ほかの種類(波形・XY・I-V・スペクトル・周波数特性)に変えると、高さも操作も元に戻る
- [ ] 論理のパズルの面(id 71 = ステージ 86)のタイミングチャートが変わらない

## 対象外
- 0・1 の数字(T388)、パズルの面・単元の面、段の並べ替え、細かく計算した線

## 実装メモ
- 計画の試作で画面を見ていないもの: 電流の段、段の名前の下の値、焼けた印。ここは実装で初めて確かめる
