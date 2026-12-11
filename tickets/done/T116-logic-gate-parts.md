# T116: 論理ゲートの部品(NAND・XOR)

## 目的
トランジスタで組んだゲートを 1 つの部品として使えるようにし、ゲートを組み合わせる面(T117)の準備をする。「作ったゲートが部品になる」積み上げの達成感を出す。

## 読むもの
- `docs/architecture.md` の 3.3・3.4・5.1〜5.3・7・10「第 6 回の拡張」の「論理ゲートの部品」
- `tickets/done/T100-pnp.md`・`T101-fet.md` の実装メモ(素子と部品を足したときに触った所)
- `src/sim/types.ts`・`src/sim/devices.ts`・`src/sim/transient.ts`・`src/sim/stamps.ts`、`src/board/catalog.ts`(`opamp` の形)・`src/board/model.ts`・`src/board/netlist.ts`・`src/board/wireFlow.ts`、`src/game/economy.ts`、`src/ui/board/symbols.ts`、`src/ui/partCards.ts`、`src/ui/screens/boardBanner.ts`(警告の出し方)

## 作るもの
- **シミュレータ**: `ElementSpec` に `{ kind: 'gate'; id; op: 'nand' | 'xor'; inputs: NodeId[]; out: NodeId }`(op は今は 2 つ。あとで足せる形に)。`DeviceKind`・`MODELS` に `gate`。定数 `GATE_VDD = 5`・`GATE_VTH = 2.5`・`GATE_OUT_OHMS = 10`。
  - `gateModel`: 状態 `'low' | 'high'`、初期 low、**`flip: 'one'`**。スタンプは out–GND に 1/10 Ω のコンダクタンスと、high なら GND → out に 5/10 A の電流源。`next` は入力の電圧 > 2.5 V を 1 として論理を計算し、high/low を返す。入力には何も書かない(電流が流れない。つないでいない入力は gmin で 0 V = 0)。
  - 記録: `<id>:out` = ゲートから out へ流れ出る電流((出力の目標 − v_out)/10)。
- **部品**: `PartType` に `gateNand`「NAND」・`gateXor`「XOR」。形はオペアンプと同じ: 入力 a (0,−1)・b (0,1)、出力 y (3,0)、本体も同じ。値なし。値段 NAND 30・XOR 40、`PART_DEBUT_STAGE.gateNand = 68`・`gateXor = 70`(面は T117)。ネットリストで `op` を種類から決める。
- **記号**: ゲートの記号(NAND は D 字形 + 出力の丸、XOR は弧が 2 本の形)。電源の線は描かない(内蔵)。カードに「中は面 64・67 で作った回路。電源は中に入っている」。
- **決まらない輪**: シミュレーションの `warnings` に `devices did not converge` があり、盤にゲートがあれば、盤の上端に「ゲートが輪になって決まりません(反転が奇数個の輪は揺れ続けます)」(ほかの素子だけなら今の扱いのまま)。
- 配線ごとの電流・電位の色・電流の札がゲートを扱えるようにする(入力の端子は電流 0)。
- architecture.md の 3.3・3.4・5.1〜5.3・7 を書き換え、10 の T116 を「実装済み」にする。

## テスト(数値は Opus の試作の実測。A・B は 0/5 V の方形波 A 0.5 Hz・B 1 Hz、t = 0.25・0.75・1.25・1.75 s で AB = 11・10・01・00)
- NAND 1 個: 0・5・5・5 V。XOR 1 個: 0・5・5・0 V。
- NAND 4 個の XOR(m = NAND(A,B)、x = NAND(A,m)、y = NAND(B,m)、OUT = NAND(x,y)): 0.000・5.000・5.000・0.000 V。
- NAND 2 個の SR ラッチ(5 V → 10 kΩ → S̄、S̄ → スイッチ → GND(0.3〜0.6 s だけ閉)、R̄ も同じで 1.3〜1.6 s、Q = NAND(S̄, Q̄)、Q̄ = NAND(R̄, Q)): t = 0.45・0.95・1.45・1.95 s で Q 5・5・0・0 V、Q̄ 0・0・5・5 V、警告なし。素子の並びを入れ替えても 0.45 s 以降は同じ。
- 全加算器(NAND 9 個): A 0.5 Hz・B 1 Hz・C 2 Hz、t = 0.125 + 0.25k で ABC = 111・110・101・100・011・010・001・000 のとき S = 1・0・0・1・0・1・1・0、Cout = 1・1・1・0・1・0・0・0、警告なし。
- NAND の出力を NOT 代わり(2 入力を結んだ NAND)3 個の輪: 警告が出る。

## 受け入れ基準
- [ ] 上のテストが通る
- [ ] プレビューの実験室(授業モード)で NAND・XOR を置け、入力に方形波をつないで「出力」で論理どおりの波形が出る
- [ ] `npm run check` が成功する

## 対象外
- AND・OR・NOT・NOR の部品(作らない。NAND で作れる)
- ゲートの遅れ(伝わる時間)

## 実装メモ
- シミュレータは `src/sim/gate.ts`(`gateModel`・`gateLogic`・`gateTarget`・`gateOutCurrent`、devices.ts は MODELS に 1 行)。`ElementSpec` の gate は `op: GateOp`(types.ts)。仕様の実測値(NAND・XOR・NAND 4 個の XOR・SR ラッチ(並び逆も)・全加算器・輪の警告)はそのまま通った。テスト `src/sim/gate.test.ts`。
- 部品は端子の並び a・b・y(terminalPositions もこの順)。`src/board/gates.ts` に `GATE_OPS`・`isGateType`・`gateRingWarning`。GND への戻りは `opampGroundReturns` をゲートの y にも広げた(名前はそのまま)。盤のテスト `src/board/gates.test.ts`(rawStage の論理の面に NAND・XOR を置いて合格)。
- 輪の警告はバナーに新しい層 `setAlert`(知らせ > 盤面の案内 > 警告 > はじめの案内)。部品を選んでいる間は「盤面をタップして置く」が優先して隠れる。
- 部品カードの「中は面 64・67 で作った回路」は、表示の番号(`displayNo(64)`・`displayNo(67)` = 今は 61・64)で出す。チケットの番号は面の id と読んだ。
- オペアンプと同じ形の判定は `ui/board/geometry.ts` の `isTriangleShaped(type)`(labels.ts は 399 行のまま)。validate.ts は変更不要だった(395 行のまま)。
