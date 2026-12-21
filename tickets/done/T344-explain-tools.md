# T344: 解説の図の拡大と、確かめる道具

## 目的
部品の多い回路をスマホ幅でも読めるようにし、解説を書くセッションが数値と見た目をすぐ確かめられるようにする。仕様は `docs/spec/3.71-explain.md` の 4 の「一部を拡大する図」と 6。

## 読むもの
- `docs/spec/3.71-explain.md` の「4. 図の拡張」「6. 1 ワールドを作る手順」
- `src/learn/figure.ts`、`src/learn/validate.ts` の `circuit`
- `src/ui/learnCircuit.ts` の `lessonBoardSvg`・`circuitFigureEl`、`src/ui/staticBoard.ts`、`src/ui/board/geometry.ts` の `contentBounds`
- `src/main.ts`(`window.__cp`)、`docs/arch/ui-board.md` の `__cp` の行

## 作るもの
1. `CircuitFigure.focus?: string[]`(仕様 4)。切り取りは `src/learn/figure.ts` の純粋な関数にする(盤と印を受け取り、範囲の中の部品・端で切った配線・印を返す)。電流の流れ・電位の色・札は回路全体の計算を使い、範囲の外は描かない。`focus` のない図の見た目は変えない
2. 開発時だけの `window.__cp`(解説のための道具。本番のビルドに入らないよう動的 import にする):
   - `explainTry(stageId, { remove?, set?, removeWires?, points?, fromS?, toS? })`: 想定解に変更を加えて計算し、測定点・印ごとの最大・最小・平均・最後の値と、本物の判定の誤差・合否・警告を返す。`atS?: number[]` でその時刻の値も返す
   - `explainPage(worldId)`: そのワールドの全カード(`compare` は全部の選択肢)を、面ごとに見出しを付けて縦に並べた画面を重ねて出す。もう一度呼ぶと閉じる。スマホ幅・PC 幅のどちらでも、本物のシートと同じ幅で描く
   - どちらもセーブに触れない
3. テスト: 切り取りの関数(部品が入る・入らない、配線を端で切る、GND のレールが外れる)、検証(`highlight` が範囲の外ならエラー)
4. `docs/arch/ui-learn.md` の「解説」に `focus` と道具の使い方を書き足す。`docs/arch/ui-board.md` の `__cp` の行にも足す

## 受け入れ基準
- [x] `npm run check` が通る
- [x] プレビュー(375 幅)で、次の想定解の図に `focus` を付けて描き、全部の文字が 9 px 以上・札が部品の記号に重ならない: id 58(ステージ 65)・id 91(ステージ 100)・id 111(ステージ 121)・id 120(ステージ 130)・id 133(ステージ 80)。どの部品を囲むかは自分で選ぶ(1 段ぶん)。直しきれない重なりは実装メモに書く
- [x] `explainTry(124, { remove: ['p2'] })` の OUT の最大・最小が T343 のテストの値と合う
- [x] 学ぶの図の見た目が変わっていない(回路の図のある単元を 2 つ見る)
- [x] `npm run build` の出力に `explainTry` が入っていない

## 対象外
- 解説の中身(T345〜)

## 実装メモ
- 確かめた `focus`(375 幅。文字は 11.8 px 以上): id 58(ステージ 65)= p9・p14・p15、id 91(ステージ 100)= p3・p7、id 111(ステージ 121)= p1・p2・p4・p5、id 120(ステージ 130)= p3・p4・p5 + `tagOut: ["REF"]`、id 133(ステージ 80)= g1・g3・g4 + `tagOut: ["D1", "G1"]`。
- 印のタグ(REF・D1 など)は `focus` でも記号や引き出し線に重なることがある。`tagOut` で外に出すか、吹き出しの付け先を替える。部品の多い範囲に `currents` を付けると札で図が縮むので、`flow` だけにする。
- 仕様にない見た目を 1 つ足した: 範囲の外へ続く所の短い破線(切れた配線と区別するため)。接続の●と十字の切れ目は切る前の盤で決める(id 91 で、交差するだけの配線がつながって見えたため)。
- 学ぶの回路の図 371 枚は、SVG の中身が変更の前後で全部同じ。回路の図の検証は `validateCircuit.ts` に分けた(`validate.ts` が 400 行を超えていた)。
- `explainTry` は固定の部品を外せない(計算で足し戻される)。故障の面・箱の面で要るときは、別の確かめ方が必要。
