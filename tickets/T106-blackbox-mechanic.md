# T106: ブラックボックスの仕組み(測って答える)

## 目的
「中の見えない箱に、自分で電源や抵抗をつないで測り、中身を当てる」面のための仕組みを作る。面そのものは T107。

## 読むもの
- `docs/architecture.md` の 4(判定)・5.2・6・8.5・8.6(クリア)・8.10(テスター)・10「第 6 回の拡張」の「ブラックボックス」
- `tickets/T104-fault-mechanic.md` の実装メモ(固定部品をネットリストに足す所・面の種類で UI を分けた所)
- `src/judge/judge.ts`、`src/stages/types.ts`・`src/stages/validate.ts`・`src/stages/target.ts`・`src/stages/evaluate.ts`、`src/board/model.ts`(`validateBoard` の重なり)、`src/ui/board/render.ts`・`src/ui/board/testerMode.ts`・`src/ui/tester.ts`、`src/ui/screens/measureController.ts`・`src/ui/screens/play.ts`・`src/ui/screens/result.ts`、`src/game/progress.ts`(`applyClear`)

## 作るもの
- **型**: `StageDef.blackBox?: { x; y; w; h; terminals: GridPoint[]; parts: PlacedPart[]; wires?: Wire[]; choices: { label: string; correct?: true }[]; measureBudget: number }`。箱は格子点 x..x+w−1 × y..y+h−1 の長方形、`terminals` は箱の縁の点(番号 1, 2, … の順)、`parts`・`wires` は箱の中だけに置く(端子の点は箱の縁でよい)。`choices` は 2〜6 個で `correct` はちょうど 1 つ。`validateStage` が検証する。
- **判定**: `JudgeSpec` に `{ type: 'answer' }`。`judge()` は answer では `passed: false`・`error: 0` を返し、`measureController` は answer の面では合否・結果シート・星を出さない(実験室と同じく測るだけ)。
- **評価**: `withStageFixtures` が箱の部品と配線を固定部品と同じように盤面に足す(プレイヤーには返さない)。`validateBoard` で、箱の中(縁の端子の点を除く)には部品の本体・端子・配線の点を置けない(「箱の中には置けません」)。
- **見せ方**: 箱の部品・配線は描かず、灰色の角の丸い長方形に「?」、端子の点に ● と番号。テスターは箱の端子では電圧を読み、箱の中を押すと「中は見えません」。電位の色・電流の札・電流の流れも箱の中は出さない。置き場所のヒント(想定解の重ね)は、想定解の実験の回路を出す。
- **答える**: answer の面のヘッダーに「答える」。シートに `choices` を並べ、押すと:
  - 正解: 「正解!」の演出のあと結果シート。星は クリア = 正解、精度の枠 = 1 回目の答えで正解、コストの枠 = それまでの「出力」の回数が `measureBudget` 以下(結果シートの星の説明もこの意味に書き換える)。`applyClear` で報酬。
  - 不正解: シートを揺らして「ちがいます」。答えた回数を数える(盤面を出たら 0 に戻す。セーブしない)。
  - 「出力」の回数も盤面を出たら 0 に戻す。ヘッダーに「測った回数 N / measureBudget」。
- architecture.md の 4・6・8.5・8.6・8.10 を書き換え、10 の T106 を「実装済み」にする。

## テスト
- 試しの箱(中に 4.7 kΩ、端子 2 つ): 盤面「9 V → 10 kΩ → 端子 1、端子 2 → GND、OUT = 端子 1」で OUT 2.878 V(±0.01)。中を 1 kΩ に変えた面では 0.818 V。
- 箱の中に配線を置くと `validateBoard` のエラー。
- `judge` の answer。星の計算(1 回目で正解・測った回数)を純粋な関数にしてテストする。
- `validateStage` のエラー(correct が 0 個・2 個、部品が箱の外)。

## 受け入れ基準
- [ ] 上のテストが通る
- [ ] プレビュー(試しの面を一時的に登録してよい。コミットしない)で、箱の中が見えず、つないで測って答えるとクリアできる
- [ ] `npm run check` が成功する

## 対象外
- ブラックボックスの面 44〜47(T107)

## 実装メモ
