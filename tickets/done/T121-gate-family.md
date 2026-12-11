# T121: 論理ゲートのまとまりと AND・OR・NOT・NOR

## 目的
基本の論理ゲート AND・OR・NOT・NOR を足し、NAND・XOR と合わせて 6 種類をトレイの 1 つのボタン「論理ゲート」にまとめる(T120 の仕組み)。置いたあとに種類を選ぶ。

## 読むもの
- `docs/architecture.md` の 3.3・3.4(`gate`)・5.1〜5.3・7・10「第 6 回の拡張」の「論理ゲートの部品」・10「第 7 回の改善」の「部品のまとまり」「AND・OR・NOT・NOR」
- `tickets/done/T116-logic-gate-parts.md` と `tickets/done/T120-part-families.md` の実装メモ
- `src/sim/types.ts`(`GateOp`)・`src/sim/gate.ts`、`src/board/catalog.ts`(`gate()`・`PART_FAMILIES`)・`src/board/gates.ts`・`src/board/netlist.ts`、`src/game/economy.ts`・`src/game/progress.ts` の `debutStageOf`、`src/ui/screens/shop.ts` の `debutOf`、`src/ui/board/symbols.ts`・`src/ui/board/geometry.ts` の `isTriangleShaped`、`src/ui/partCards.ts`

## 作るもの
- **シミュレータ**: `GateOp` を `'and' | 'or' | 'not' | 'nand' | 'nor' | 'xor'` にし、`gateLogic` に足す。`not` は入力 1 本(`inputs.length === 1`)で、入力が 0 なら 1。ほかは 2 入力のまま。
- **部品**(`catalog.ts`): `PartType` に `gateAnd`「AND」・`gateOr`「OR」・`gateNot`「NOT」・`gateNor`「NOR」。
  - AND・OR・NOR は `gate()` と同じ形(入力 a (0,−1)・b (0,1)、出力 y (3,0))。
  - NOT は端子 a (0,0)・y (3,0) の 2 つで、**本体は他のゲートと同じ 4 点**(1,−1)(1,0)(1,1)(2,0)(種類を替えても重なりが変わらないように)。2 入力のゲートから NOT に替えると、(0,−1)・(0,1) の配線は浮くが、それは今の「つながっていない端」の見せ方でよい。
  - `GATE_OPS` に 4 つを足し、`isGateType` も 4 つを含める。ネットリストは NOT だけ `inputs: [a]`。
  - `PART_FAMILIES.gate = ['gateAnd', 'gateOr', 'gateNot', 'gateNand', 'gateNor', 'gateXor']`、`PART_FAMILY_LABELS.gate = '論理ゲート'`、`FAMILY_MEMBER_LABELS` は 'AND'・'OR'・'NOT'・'NAND'・'NOR'・'XOR'。T120 の「同じまとまりは同じ形」のテストは、ゲートでは**本体**が同じことを確かめる形に広げる(NOT は端子の数が違う)。
- **値段と開放**(`economy.ts`・`progress.ts`・`shop.ts`):
  - `PRICES` に `gateAnd: 30`・`gateOr: 30`・`gateNot: 20`・`gateNor: 30`。
  - `PART_DEBUT_STAGE` には入れない(次の面の予告・一覧の「新しい部品」に出さないため)。代わりに `export const PART_UNLOCK_STAGE = { gateAnd: 68, gateOr: 68, gateNot: 68, gateNor: 68 } as const`(面 id 68 = 表示の面 65 のクリアで、ショップで買え、実験室のトレイに出る)。`progress.ts` の `debutStageOf(t)` は `PART_DEBUT_STAGE[t] ?? PART_UNLOCK_STAGE[t]`。`shop.ts` の `debutOf` も同じ関数を使う(export する)。
  - 面 68〜71(表示の面 65〜68)の `limits` は変えない(新しいゲートはその面では使えない)。
- **記号**(`symbols.ts`): AND(D 字形)、OR(盾の形)、NOT(三角 + 出力の丸。入力の線は (0,0) から)、NOR(OR + 出力の丸)。NAND・XOR は今のまま。電源の線は描かない。`isTriangleShaped` など形の判定に 4 つを含める。
- **説明カード**(`partCards.ts`): 4 つのカード(lead と、真理値表を 1 行で。例: AND「両方 1 のときだけ 1」)。NAND・XOR のカードはそのまま。
- 配線ごとの電流・電位の色・電流の札・ゲートの輪の警告が 4 つを扱えること(T116 と同じ場所)。
- architecture.md の 3.3・3.4・5.1〜5.3・7・8.12 を書き換え、10「第 7 回の改善」の「AND・OR・NOT・NOR」を「実装済み」にする。

## テスト(A・B は 0/5 V の方形波 A 0.5 Hz・B 1 Hz、t = 0.25・0.75・1.25・1.75 s で AB = 11・10・01・00。出力は 5 V か 0 V)
- AND: 5・0・0・0 V。OR: 5・5・5・0 V。NOR: 0・0・0・5 V。NOT(入力 A): 0・0・5・5 V。
- NAND・XOR の T116 のテストがそのまま通る。
- NOT 3 個の輪で `devices did not converge` の警告が出る。
- 盤のテスト: 実験室の盤で NAND を置いて `setPartType` で NOT に替えると、端子 a が (0,0) になり、ネットリストの inputs が 1 本になる。
- 開放: 面 68 をクリアしていないセーブでは `isPurchasable(save, 'gateAnd')` が false、クリア後は true。面 68 の `limits` で `gateAnd` は使えない。

## 受け入れ基準
- [ ] プレビューの実験室(授業モード)で、トレイに「論理ゲート」が 1 つだけあり、置くと 6 種類のチップから選べる。AND に方形波 2 本をつなぐと論理どおりの波形が出る
- [ ] 置いた NAND を「⇄ 交換」で NOT に替えると、記号と端子が替わる
- [ ] 面 65〜68(id 68〜71)は今までどおり解ける(全面の通しテストが通る)
- [ ] `npm run check` が成功する

## 対象外
- ゲートの遅れ
- 3 入力以上のゲート
- 新しいゲートを使う面

## 実装メモ
- `PartFamily` に 'gate'、`GateOp`・`gateLogic`・`GATE_OPS`・`netlist.ts`・`wireFlow.ts`・symbols・partCards・`PRICES`・`PART_UNLOCK_STAGE`(`debutStageOf` を export、shop の `debutOf` が使う)を足した。ゲートの種類のチップ・交換のポップアップは変更なしで動いた。
- 端子 2 つの三角形(NOT)で `labels.ts` の `obstaclesOf` が t[2] を読んで落ちたので、辺の組を `t[j]` がある分に絞った(labels.ts は 399 行)。
- catalog.test.ts の「同じ形」は、ゲートでは本体だけ比べる。新しいテストは `src/board/gateFamily.test.ts`。
- プレビューで実験室の NAND → NOT の交換と、トレイの「論理ゲート」1 つを確認(方形波 2 本の AND の波形はシミュレータのテストで確認)。

