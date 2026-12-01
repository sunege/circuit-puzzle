# T158: 電流の流れを部品の端子の線にも出す

## 目的
いまの電流の流れ(白い破線。T66)は配線の区間だけに出ていて、部品の記号の中の**端子の線**(端子の点から本体までの短い線)では途切れています。ゲート 25 の確認中にユーザーから「コンデンサの極板に入るまで、ダイオードの本体に入るまでも流れが見えると分かりやすい。ほかの素子も端子の線に出したい」と要望がありました。すべての部品の端子の線に、その端子の電流で流れる破線を足します。本体の中(極板の間・抵抗のギザギザ・ダイオードの三角など)には出しません。

## 読むもの
- `docs/architecture.md` の 8.5b(電流の流れの表示)と、`src/board/wireFlow.ts` の節(`SegmentFlow`・`partTerminalCurrents`)
- `src/board/wireFlow.ts`(`partTerminalCurrents`。並びは `terminalPositions(part)` と同じで、正は「配線の側から部品へ入る」向き)
- `src/board/shape.ts`(`rotateOffset`・`terminalPositions`)、`src/board/catalog.ts` の各部品の `terminals`(端子の名前)
- `src/ui/board/symbols.ts`(記号の局所座標。端子 a が原点、1 マス = 40 px)
- `src/ui/board/flowModel.ts`(`flowSource`)・`flowLayer.ts`(`createFlowLayer`)・`src/ui/styles/graph.css` の `.flow-seg`
- `src/board/blackBox.ts` の `isBoxId`

## 作るもの

### 端子の線の形(純粋。`src/board/partLeads.ts` を新しく作る)
- `PART_LEADS: Record<PartType, Record<string, [number, number][]>>`: 部品の種類ごと・端子の名前ごとに、**端子の点 → 本体の入口**の折れ線を rot 0 の局所座標(px、`symbols.ts` と同じ)で持つ。最初の点は必ず端子の位置(`catalog.ts` の dx・dy × 40)。値は `symbols.ts` の線から取る:

| 種類 | 端子: 折れ線 |
| --- | --- |
| battery | pos: (0,0)→(34,0)、neg: (80,0)→(46,0) |
| resistor・inductor | a: (0,0)→(16,0)、b: (80,0)→(64,0) |
| capacitor・varcap | a: (0,0)→(35,0)、b: (80,0)→(45,0) |
| pot | a: (0,0)→(16,0)、b: (80,0)→(64,0)、w: (40,−40)→(40,−20) |
| switch | a: (0,0)→(20,0)、b: (80,0)→(60,0) |
| spdt | common: (0,0)→(18,0)、a: (80,−40)→(60,−40)、b: (80,40)→(60,40) |
| diode・led・zener | anode: (0,0)→(28,0)、cathode: (80,0)→(52,0) |
| npn | base: (0,0)→(36,0)、collector: (80,−40)→(36,−7)、emitter: (80,40)→(36,7) |
| pnp | base: (0,0)→(36,0)、emitter: (80,−40)→(36,−7)、collector: (80,40)→(36,7) |
| nmos | gate: (0,0)→(30,0)、drain: (80,−40)→(64,−40)→(64,−14)→(40,−14)、source: (80,40)→(64,40)→(64,14)→(40,14) |
| pmos | gate: (0,0)→(30,0)、source: 上の折れ線(80,−40 から)、drain: 下の折れ線(80,40 から) |
| opamp | minus: (0,−40)→(20,−40)、plus: (0,40)→(20,40)、out: (120,0)→(106,0) |
| gateAnd・gateNand | a: (0,−40)→(24,−40)、b: (0,40)→(24,40)、y: (120,0)→(106,0)(NAND は (116,0)) |
| gateOr・gateXor | a: (0,−40)→(25,−40)、b: (0,40)→(25,40)、y: (120,0)→(108,0) |
| gateNor | a・b は OR と同じ、y: (120,0)→(110,0) |
| gateNot | a: (0,0)→(24,0)、y: (120,0)→(106,0) |
| acSource | pos: (0,0)→(22,0)、neg: (80,0)→(58,0) |
| ammeter | a: (0,0)→(22,0)、b: (80,0)→(58,0) |

- `partLeadFlows(part: PlacedPart, sim: SimResult, n: number): SegmentFlow[]`: `partTerminalCurrents(part, sim, n)` の端子ごとの電流で、折れ線の各区間を `SegmentFlow` にする。座標はマス単位(局所 px ÷ 40 を `part.rot` で回して `part.x`・`part.y` を足す。回し方は `rotateOffset` と同じ。端数の座標になってよい)。向きは折れ線の向き(端子 → 本体)が `from → to` なので、`amps` は端子の電流そのまま(正 = 配線から部品へ入る = 端子から本体へ)。`wireId` は `lead:<部品 id>:<端子名>`。
- 種類が `PART_LEADS` にない端子・電流の記録がない端子も区間は返す(電流 0)。

### 流れの層につなぐ
- `flowSource` の `atIndex` で、配線の区間(`wireFlows`)の後ろに、固定部品込みの盤面のすべての部品の `partLeadFlows` を足す。ブラックボックスの中の部品(`isBoxId(part.id)`)は出さない。区間の並びはどの時刻でも同じにする(`segments` と `at(t)` の添字がそろう前提が `flowLayer` にある)。
- `createFlowLayer`: 端子の線の区間(`wireId` が `lead:` で始まる)は、**部品の記号の上**に出す(部品の線 2.5 px の下に入ると破線が隠れるため)。配線の区間は今のまま部品の下。端子の線の区間は別の `g`(例 `.flow-layer.flow-leads`)にして、最後の `.part` の直後(値の文字・鍵の印・札より下)に入れる。`reattach` も両方を付け直す。`pointer-events: none`。
- 端子の線の区間には、`prefers-reduced-motion` の矢印を出さない(短くて記号に重なるため。配線の矢印だけで向きは分かる)。
- 破線の見た目は配線と同じ `.flow-seg`(止まっている区間の `.idle` も同じ)。

## テスト
- `src/board/partLeads.test.ts`:
  - `PART_LEADS` のすべての種類・端子で、最初の点が `catalog.ts` の端子の位置(dx・dy × 40)と一致する。`PartType` のすべてが表にある。
  - コンデンサ(id 'c1'、x 2、y 3、rot 0)の a の区間が (2,3)→(2.875,3)、b が (4,3)→(3.125,3)。rot 90 なら a が (2,3)→(2,3.875)。
  - NMOS の drain は 3 区間で、どれも同じ `amps`。
  - 単元の面 822(`src/learn/stages.ts` の面。想定解の盤)を評価し、最後のステップでダイオードの anode の区間の `amps` が 4e-3 より大きく、cathode の区間が −4e-3 より小さい(T156 の実測で、この盤の電流は 4.26 mA)。`amps` は `partTerminalCurrents` の値と一致する。
- `flowModel.test.ts`: `flowSource` の `segments` に `lead:` の区間が入り、`at(t)` の並び(`wireId` の列)が時刻 0 と同じ。ブラックボックスのある面では、箱の中の部品の区間が出ない(既存の箱の面のテストの書き方にならう)。
- 既存のテストがすべて通る(`wireFlows` の結果は変えない)。

## 受け入れ基準
- [ ] 遊ぶ画面で面 12(id 8。ダイオードの面)の「出力」のあと、ダイオードの両端の線で破線が本体の手前まで流れ、三角の中には出ない
- [ ] コンデンサのある面(例: 面 13 = id 9、または単元 3-4 の「組む」)で、極板の手前まで流れ、再生の時刻につれて速さ・向きが変わる(流れていない時刻は薄くなる)
- [ ] 抵抗・電池(電源)・トランジスタかオペアンプのどれか 1 つの面で、端子の線に流れが出る
- [ ] 「学ぶ」の回路の図(例: 3-5「− の半分の道」、3-2 の図)でも端子の線に流れが出て、記号や値の文字が読みにくくならない
- [ ] 部品を回した向き(縦置き)でも、端子の線に沿って流れる
- [ ] `npm run check` が成功する

## 対象外
- 本体の中(極板の間・抵抗・ダイオードの三角・スイッチの刃・トランジスタの中)の流れ
- 電位の色(`potentialLayer`)と電流の札(`currentLabels`)を端子の線に広げること
- 配線と端子の線で破線の位相をつなげること

## 実装メモ
- `partLeads.ts` は表どおり。`FlowSource.wiresAt(t)` を足した(`at` に `lead:` が混ざると `currentPaths` の道・電流の札が端子の線にも出てしまうため。`currentLabels`・`learnCircuit` は `wiresAt` を使う)。
- 電位の層の `.pot-top` が 2 端子の部品の記号(端子の線を含む)を塗り直して上に被さるので、`flow-leads` は `.pot-top` の直後に入れ、`potentialLayer.insertTop` は `.flow-leads` の手前に入れる(設計書の外の 1 行の変更)。
- 画面確認: 面 12(ダイオード)のスマホ幅・PC 幅、ダーク(学ぶ 3-5 のブリッジ)で端子の線に破線を確認。コンデンサは手持ちがなく置けず、縦置きは面 13 の縦の抵抗の座標で確認(破線の動きまでは見ていない)。
