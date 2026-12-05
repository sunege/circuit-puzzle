# T245: 故障の面の交換の回数と、元の部品に戻す

## 目的
ユーザーの指摘(2026-12-05。致命的な欠陥)。ワールド 6「調べる」の故障の面(id 40〜43 = 画面の面 40〜43)には、次の 2 つの問題がある。
- 一度新品に交換すると、その部品は「交換済み」になり、元に戻す手立てが見えない。盤の履歴の「↶」でしか戻せない。
- 交換の回数に制限がない。交換できる部品をすべて新品にすれば、調べなくても必ずクリアできる。

そこで、交換できる回数を面ごとに決め、新品にした部品を元の部品に戻せるようにする。

## 決めたこと(管理者)
- **交換できる回数**: 面のデータ `fault.maxRepairs` で決める(1 以上の整数で、必須)。4 面とも 2(1 回だけ間違えてよい)。
- **回数の数え方**:「新品に交換」を押した回数を、その挑戦の中で足していく(`BoardState.repairsUsed`)。
  - 元の部品に戻しても回数は戻らない。戻すたびに回数が戻るなら、1 つずつ順に試せてしまうため。
  - 使い切ったら「新品に交換」は押せない。理由は「交換できる回数を使い切りました(↺ 最初から でやり直せます)」。
- **元の部品に戻す**: 新品にした部品を選ぶと、ツールバーのボタンが「交換済み」(押せない)ではなく「↩ 元の部品に戻す」になる。押すと `repaired` から外す。回数はそのまま。
- **最初から**: 故障の面ではヘッダーの「全消去」を「↺ 最初から」にする。確かめてから、交換をすべて元に戻し、回数も 0 に戻す。確かめの文は「交換した部品をすべて元に戻し、交換できる回数も戻します。」。挑戦のやり直しとして使う。
- **元に戻す・やり直す**: 故障の面では、ヘッダーの ↶ ↷ とキーの Ctrl/⌘+Z・Shift+Z・Y を使わない(ボタンは hidden)。履歴で戻すと回数まで戻ってしまうため。交換・戻す・最初からは履歴に積まなくてよい。
- **回数の表示**: トレイの 1 行を「この面は部品を置きません。テスターで調べて、壊れた部品を新品に交換します(あと n 回)」にし、交換・戻す・最初からのたびに更新する。0 回になったら「(交換できる回数を使い切りました)」。
- **星**: コストの星は今のまま(新品にした部品の値段の合計 ≤ 想定解)。間違えて新品にした部品を元に戻せば、コストの星は戻る。
- **セーブ**: 遊びかけの盤のセーブに `repairsUsed` を持つ。読み直しても回数は戻らない。古いセーブには `repairsUsed` がないので、`repaired` の数とする。

## 読むもの
- `docs/spec.md` の「故障の面」(409 行あたり)
- `docs/arch/stages.md` の「故障の面」の節と StageDef の `fault`、`docs/arch/board.md` の `BoardState`(`repaired`)、`docs/arch/ui-board.md` の故障の面の段落とツールバー(`repair`)
- `src/stages/fault.ts`、`src/stages/validateParse.ts` の `fault`、`src/stages/types.ts` の `FaultDef` の再エクスポート元(`src/board/netlist.ts`)
- `src/stages/data/stage40.json`〜`stage43.json`
- `src/board/model.ts` の `BoardState`、`src/game/save.ts` の盤の読み込み(`repaired` の行)
- `src/ui/board/repair.ts`、`src/ui/board/selectionToolbar.ts`、`src/ui/board/selection.ts`(`repairHandlers` と、306 行あたりのツールバーの鍵)
- `src/ui/state.ts`(`pushBoard`・`replacePresent` にあたる関数・`clearAll`・`undoBoard`)、`src/ui/screens/playHistory.ts`、`src/ui/screens/playHeader.ts`、`src/ui/screens/playKeys.ts`
- `src/ui/tray.ts` の `tray-fault` の行

## 作るもの

### 純粋な部分(`src/stages/fault.ts` ほか)
- `FaultDef` に `maxRepairs: number` を足す。`validateParse` で読み、`checkFault` で次を確かめる。
  - 1 以上の整数であること。
  - 想定解の `reference.repaired` の数が `maxRepairs` 以下であること。
- `BoardState` に省ける `repairsUsed?: number` を足す(0 なら省く)。
- `repairsUsedOf(board)`: `repairsUsed` があればそれ、なければ `repaired` の数。
- `repairsLeft(stage, board)`: `maxRepairs − repairsUsedOf(board)` で、0 未満にしない。
- `repairPart(stage, board, id)`: 残りが 0 なら同じ盤面を返す。交換したら `repairsUsed` を 1 増やす。今の引数の形を変えてよい。
- `unrepairPart(board, id)`: `repaired` から外し、`repairsUsed` は変えない。
- `resetRepairs(board)`: `repaired` と `repairsUsed` を外す。
- `save.ts`: `repairsUsed` を 0 以上の整数のときだけ読む。
- 4 面の JSON に `"maxRepairs": 2` を書き足す。

### 画面
- ツールバー: 交換済みの部品では「↩ 元の部品に戻す」を出して、押せるようにする。残りが 0 の未交換の部品では「新品に交換」を押せなくし、上の理由を出す。ツールバーの鍵(`selection.ts`)に残りの回数を含め、押したあとすぐ表示が変わるようにする。
- 交換・戻す・最初からは、盤を履歴に積まずに置き換える。セーブ・再評価・電位の色は、今の `pushBoard` と同じように動くこと。
- ヘッダー: 故障の面では ↶ ↷ を hidden にし、全消去のボタンを「↺ 最初から」(aria-label・title も)にする。キー操作の元に戻す・やり直すも、故障の面では何もしない。
- トレイの 1 行に残りの回数を出す。

### 文書
- `docs/spec.md` の故障の面の 1 行に、交換できる回数・元の部品に戻す・最初からを書き足す。
- `docs/arch/stages.md`(`FaultDef.maxRepairs` と fault.ts の関数)、`docs/arch/board.md`(`repairsUsed`)、`docs/arch/ui-board.md`(ツールバー・ヘッダー・トレイ)を今の状態に直す。

## 受け入れ基準
- [ ] `npm run check` が通り、触ったファイルが 400 行以下
- [ ] テストがある:
  - 回数の数え方: 戻しても減らない、使い切ると交換できない、最初からで 0 に戻る
  - `checkFault` が `maxRepairs` の抜け・0・想定解より少ない値を拒むこと
  - セーブの読み書き(`repairsUsed` あり・なし)
  - 4 面の想定解が今まで通りクリアできること(今の全面のテストが通る)
- [ ] プレビューで確かめる(面 40 = id 40 と、ボスの面 43 = id 43):
  - 壊れていない部品を新品にしてから「↩ 元の部品に戻す」で戻すと、「新」の印が消え、トレイの残りは 1 回のまま
  - 2 回使い切ると、ほかの部品の「新品に交換」が押せず、理由が出る。すべての部品を新品にすることはできない
  - 「↺ 最初から」で交換が消え、残りが 2 回に戻る
  - ↶ ↷ が出ず、Ctrl/⌘+Z でも戻らない
  - 壊れた部品を当てて新品にすると、出力でクリアできる
  - ふつうの面(たとえば面 1)のヘッダー・↶ ↷・全消去は今まで通り
  - スマホ幅(375 px)でツールバーとトレイの 1 行が崩れない(スクショ 1 枚)

## 対象外
- 故障の面の数・部品・故障の中身を変えること
- コストの星の決め方を変えること
- 学ぶ(第 8 章)の文

## 実装メモ
- `FaultDef.maxRepairs`(4 面とも 2)と `BoardState.repairsUsed`、`repairsLeft`・`repairsUsedOf`・`unrepairPart`・`resetRepairs` を追加。`repairPart` は `(stage, board, id)` に変えた。
- 交換・戻す・最初からは `replaceBoard` / 新設の `resetFaultRepairs(store)`(`state.ts`)で履歴に積まない。ヘッダーの ↶ ↷ は故障の面で hidden、キーの元に戻す・やり直すも何もしない。
- 逸脱: 学ぶ(第 8 章)の面 884・887 も `fault` を持つので `lesson884.json`・`lesson887.json` に `maxRepairs: 2` を足した(文は変えていない)。
- 「↩ 元の部品に戻す」は 44 px 角に収まらないため、`toolbar.css` で repair ボタンだけ横に広げた。
- プレビュー(面 40・面 46=id 43・スマホ幅・面 1)で受け入れ基準を確認。`npm run check` は 217 ファイル 2209 テストが通る。
