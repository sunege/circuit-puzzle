# T385: 実験室にオシロのピンを出す

## 目的
パズルの「オシロ」のピン 2 本を実験室でも使えるようにする。

## 読むもの
- `docs/spec/3.76-lab-scope-timing.md` の「1. オシロのピン」
- `docs/arch/ui-tools.md` の「8.10b オシロ」
- `src/ui/puzzleView.ts`・`scopeModel.ts`・`graphScope.ts`・`screens/scopeTool.ts`、`src/ui/graph.ts` の `scopeTraces` と `scopeLegendItems` の行、`src/ui/screens/labMeasureButton.ts`

## 作るもの
- `canScope` に実験室を入れる(`puzzleView.test.ts` の「実験室・単元の面には出さない」を「単元の面には出さない」に直す。試作で落ちたテストはこれだけ)
- 実験室では、CH の点列を OUT と同じ列ごとの最小・最大で取る(`graph.ts` の `scopeTraces` の最後の引数に `trace.envCols`)
- 実験室の凡例の名前を「CH1」「CH2」にする(パズルは「オシロ1」「オシロ2」のまま)
- 音響モードの波形では、CH を塗りつぶしの帯で描く(`graphEnvelope.ts` の `outputBandPolygon` と同じ形・同じ不透明度、色は `--scope-1`・`--scope-2`)
- 自動測定の表に、立っていて隠していない CH の列を足す。評価は `ScopeTool.lines` が選ぶもの(グラフの線と同じ)。まだ出力していなくても、CH の列だけで表を出す
- 文書: `docs/arch/ui-tools.md` の 8.10b(出す面)、`docs/arch/ui-lab-sound.md`(凡例の名前・自動測定)、`docs/spec/3.49-trial-and-error.md` の「実験室は…出さない」に「3.76 で出すようにした」の 1 行

## 受け入れ基準
- [x] `npm run check` が通る
- [x] プレビューの実験室(幅 375 px と PC の幅)で、ピンを立てると出力の前でも線が出る。部品の値を変えると線がすぐ変わる
- [x] 観測 1 秒に 200 Hz の正弦波で、CH の線が OUT(同じ点)と同じ帯に見える(山が抜けない)
- [x] 音響モードの回路例(id 101 = ステージ 124)で、CH と OUT のどちらも見分けられる
- [x] 自動測定の CH の列が、同じ点に置いた OUT の列と同じ値になる
- [x] 320 px 幅で道具の行がはみ出さない(試作では 9 個で 1 個 32 px)
- [x] パズルの面(id 40・71・129)のオシロの見た目が変わらない

## 対象外
- CH ごとの縦軸(T386)、CSV・🔊・XY・スペクトル・細かい計算への CH の追加、ピンの保存

## 実装メモ

- `scopeValues`(scopeModel)・`scopeLabel(ch, lab)`・`bandPolygon`・`ScopeTool.current()`/`onLines` を足した。実験室で「測定点」を押すとオシロの立てる状態を切る。
- 自動測定の表は列が多いと 320 px で行の名前が折れるので、セルを折らずに横へ送る(`labCursor.css`)。5 列の幅は DOM に列を足して確かめた。
- 確認: ステージ 124 の音響モードは CH を OUT の上に同じ濃さで重ねる(±5 V の CH が OUT を覆っても色が混じって見える)。パズルは id 40(ステージ 56)・71(86)・129(50)。
