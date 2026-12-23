# T382: ラッチの集積回路の部品(SR ラッチ・D ラッチ・D フリップフロップ)

## 目的
ラッチを 1 つの部品として置けるようにする。先にゲート 90 の結果を確かめる(難しさしだいで、ユーザーが仕様の細部を変えることがある)。

## 読むもの
- `docs/spec/3.75-basics-and-ics.md` の「ラッチの集積回路」「初登場と経済」
- `docs/spec/3.75-proto/proto.patch` の `src/board/`・`src/game/economy.ts`・`src/ui/board/`・`src/ui/partCards.ts` の分(動く試作。`economy.ts` の gateAnd などの分は T380 で済んでいる)
- `docs/arch/board-types.md` の論理ゲートの部品の段落、`docs/arch/board.md` の `opampGroundReturns` の段落
- `src/board/gates.ts`・`gateFamily.test.ts`(まとまりのテストの前例)

## 作るもの
- `src/board/latches.ts`(純粋): `isLatchType`・`latchElements`。`netlist.ts` で展開し、中だけの節点を盤の節点の後ろに足す
- 部品としての登録: `model.ts`・`catalog.ts`(まとまり `latch`)・`economy.ts`・`partLeads.ts`・`bodyShape.ts`・`geometry.ts`・`symbols.ts`・`terminalMarks.ts`・`partCards.ts`・`partSpecs.ts`・`labTrayOrder.ts`・`learnSymbolLayout.ts`・`labelCands.ts`。種類を並べているほかの所は、`gateXor` を grep して探す
- 部品カードの本文(試作は「x」のまま): SR「S̄ を 0 にすると 1、R̄ を 0 にすると 0 を覚える」、D「G が 1 の間は D を通し、0 の間は覚える」、D-FF「CK が 1 から 0 に変わる瞬間の D を覚える」
- `wireFlow.ts` の GND への戻りを出力 2 つに広げる、`openTerminals` は Q・Q̄ の片方だけの使用を許す、`gateRingWarning` にラッチを含める
- テスト: 3 種類の真理値表と「覚える」動き、1・1 のまま電源が入ると Q = 0、D-FF 3 個のカウンタが 000 → 111 → 000 と数える(部品の順 6 通り)、各点の電流の出入りが釣り合う、まとまりの数え方、実験室のトレイ(`labFree`・`trayModel` の一覧)
- 文書: `docs/arch/board-types.md`・`docs/arch/board.md`・`docs/arch/ui-board.md` の該当する節

## 受け入れ基準
- [ ] `npm run check` が通る
- [ ] プレビューの実験室で 3 種類を置き、4 つの向きと左右反転(できる場合)で、端子の名前・上線・○・▷ が読める。端子の名前が線や枠に重ならない
- [ ] 実験室で D-FF 3 個のカウンタを組み、電流の流れ・電位の色・テスターが動く
- [ ] 部品カード・ショップ・手持ちのタブに、値段と説明が出る

## 対象外
- 面の変更(T383)、JK フリップフロップ・リセット端子、学ぶの単元

## 実装メモ
