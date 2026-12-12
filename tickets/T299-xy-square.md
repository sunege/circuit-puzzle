# T299: XY の「縦横をそろえる」とペンの絵

## 目的
XY 表示に「縦横をそろえる」を足し、正方形の枠・同じ縮尺・固定の範囲で描けるようにする(半分にした絵が半分に、円が円に見える)。盤にペンがあるときは、ペンの絵を灰色で重ねる。仕様は `docs/spec/3.61-xy-drawing.md` の「XY の縦横をそろえる」「ペンの絵を重ねる」「XY の点の数」。

## 読むもの
- `docs/spec/3.61-xy-drawing.md`
- `docs/arch/ui-lab-sound.md` の「XY 表示」と「I-V 表示」の段落(自動の切り替え `modeOnTracerChange`)、「表示」の操作(`createLabViewControls`)の段落
- `src/ui/graphXy.ts`・`src/ui/xyPath.ts`・`src/ui/labView.ts`・`src/ui/screens/labViewControls.ts`・`src/ui/screens/graphModeButton.ts`

## 作るもの
- `LabGraphView` に `xySquare: boolean`(既定 false)と `xyHalf: number`(既定 6)を足す(古い保存に欄がなくても既定になるように)。
- **「表示」のポップオーバー**: XY のとき「縦横をそろえる」の切り替え(押した見た目のあるボタン)を出す。オンの間、電圧の [−][＋] は `xyHalf` を 1.5・3・6・12・24 の 5 段で変え(＋ で狭く)、「全体に戻す」は 6 に戻す。時間の操作は今までどおり XY では押せない。
- **`renderXyGraph` の縦横そろえ**(`GraphInput` に `xySquare`・`xyHalf` を渡す。渡し方は任せる): 枠を正方形にし(一辺 = 描ける高さと幅の小さいほう。横の真ん中に置く)、横・縦とも範囲 −h〜h、同じ縮尺。目盛りは `niceTicks` の考え方で両軸同じ。線(測った線・いまの回路・「出力」の輝点の演出・再生の丸)は枠で切る。電流の軸は mA の数をそのまま使う(1 mA = 1 V の長さ)。オフのときは今までどおり。
- **ペンの絵**: `xySquare` がオンで `(measured ?? live).penPicture`(T297)があれば、閉じた折れ線を線の下に灰色の細い線(`.g-xy-pen`)で描き、枠の内側の左下に小さく「灰色 = ペンの絵」(`.g-xy-pen-note`)。
- **XY の点の数**: 盤にペンがあるときは max(1000, 500 × 周) 点でとる(周は評価のペンから。渡し方は任せる)。
- **自動で切り替える**: 盤のペンが 0 → 1 個以上になったとき、mode を `'xy'`・`xySquare` を true にする(`modeOnPenChange(view, before, after)` のような純粋な関数。`modeOnTracerChange` と同じ呼び方)。測定点が足りなければ `effectiveMode` が波形に戻すのは今までどおり。
- `docs/arch/ui-lab-sound.md` の XY 表示の段落に書き足す。

## テスト
- `modeOnPenChange`: 0 → 1 で mode `'xy'`・`xySquare` true。1 → 1・1 → 0 は同じ参照を返す。
- `xyHalf` の 5 段: 6 から ＋ で 3・1.5(それ以上は変わらない)、− で 12・24(それ以上は変わらない)。
- `renderXyGraph`(いまのテストの書き方で): `xySquare` オンで、枠の幅と高さが等しく、横 0 V と縦 0 V の線が枠の真ん中。X が ±2.5・Y が ±2.5 の評価で、線の端が枠の中心から一辺の 2.5/12 の位置(h = 6)。`penPicture` があれば `.g-xy-pen` が 1 本。オフのときは今までどおり(いまのテストが通る)。

## 受け入れ基準
- [x] 上のテストが通る
- [ ] (分圧の画面確認だけ未了。他は確認済み)プレビューの実験室(スマホ幅)で、ペンを置くと XY・縦横そろえになり、OUT1・OUT2 を X・Y に置くと灰色の星に緑の星が重なる。X・Y を 1 kΩ + 1 kΩ で分圧すると半分の大きさになる。[＋] で拡大できる(スクショはスマホ幅で 1 枚まで)
- [ ] (型・lint・他のテストは成功。性能テスト 1 件だけ並列実行で落ちる。実装メモ参照)`npm run check` が成功し、触ったファイルが 400 行以下

## 対象外
- 品物・回路例(T300)、お題の判定、凡例での出し隠し(ペンの絵は「縦横をそろえる」がオンなら出す)

## 実装メモ
- `Evaluation.penLoops: number | null` を足した(周は評価から渡す)。`LabGraphView` の `xySquare`・`xyHalf` は labView.ts の既定値で、`graphXy.ts` は `input.labView` から読む(欄がなければ false・6)。
- 縦横をそろえる枠は縦も真ん中に置く。軸の名前は枠からの相対位置に変えた(オフのときの位置は今までと同じ)。`measureController` が 400 行に収まるよう、信号源・トレーサー・ペンの数の通知を `graphModeButton.ts` の `feedBoardCounts` にまとめた。
- 受け入れ基準のプレビュー: ペンを置くと XY・縦横そろえになり、[＋] で ±6 → ±3 V に拡大・枠で切れることを確認。1 kΩ + 1 kΩ の分圧は画面では試していない(回路の計算はシミュレータのテスト済み)。
- `kitSamples.test.ts` の「その場で鳴らす 500 ms 以内」は全体を並列で回すと 503〜620 ms で落ちる(変更を退避した状態でも同じ。単体では通る)。
