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
- [x] `npm run check` が通る
- [x] プレビューの 375×553・PC の幅で、出力の前・演出中・出力のあと・再生・なぞる・盤を変えたあと・拡大中・全画面の 8 つの状態を見る。札・数字・線が重ならない(例外: 時刻の札は一番上の段の線にかかる。実装メモ)
- [x] 電流計のある回路(回路例「カレントミラー」id 138 = ステージ 72)で電流の段が mA で出る。凡例で段を隠すと残りが高くなる
- [x] 3 OUT + 電流計 2 つ + 2 CH(7 段)でも全部の段が見られる(狭い画面の帯はスクロール)
- [x] ほかの種類(波形・XY・I-V・スペクトル・周波数特性)に変えると、高さも操作も元に戻る
- [x] 論理のパズルの面(id 71 = ステージ 86)のタイミングチャートが変わらない

## 対象外
- 0・1 の数字(T388)、パズルの面・単元の面、段の並べ替え、細かく計算した線

## 実装メモ
- 描く前の高さ合わせは `screens/graphDraw.ts`。本体の高さは隠した段も数える(試作は出している段だけ。それだと狭い画面で段を隠しても残りが高くならない)。帯の中だけ出している段の数
- 左の縦軸の数字は 9 px(10 px だと 24 px の段で「700 mV」が「OUT2」に触れた)。値の読みは 20 µV・20 nA 未満を 0 とする(「−6.34e-9 mA」と出たため)
- 焼けた印の文字は一番下の段の中ほどに置く(下端だと 0 の線に重なる)。時刻の札は波形・論理のチャートと同じく一番上の段の線にかかる → ゲート 93 で見てもらう
- 指での縦スクロールは実機で未確認(プレビューではマウスのなぞり・タップ・scrollTop と `touch-action: pan-y` まで確かめた)
- T388 へ: 数字は段の `ranges` と `yIn` を使って足す。段の種類は `LabLane.kind`(電流には出さない)
