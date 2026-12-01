# T120: 部品のまとまり(トランジスタを置いてから種類を選ぶ)

## 目的
トレイの「トランジスタ」「トランジスタ(PNP)」「FET(N)」「FET(P)」を 1 つのボタン「トランジスタ」にまとめ、抵抗の値と同じように、置いたあとに種類(NPN・PNP・Nch・Pch)を選べるようにする。トレイが短くなり、「同じ形の部品の仲間」として覚えやすくなる。T121 で論理ゲートも同じ仕組みに載せる。

## 読むもの
- `docs/architecture.md` の 5.1〜5.3・8.3・8.6 の「交換」・8.7・10「第 5 回の改善」の「交換」「トレイ」・10「第 7 回の改善」の「部品のまとまり」
- `src/board/catalog.ts`(`npn`・`pnp`・`nmos`・`pmos` は同じ形)、`src/board/model.ts` の `setPartValue`
- `src/ui/placement.ts` の `trayTypes`、`src/ui/trayModel.ts`、`src/ui/tray.ts`・`src/ui/trayButton.ts`、`src/ui/lastUsed.ts`
- `src/ui/swapModel.ts`、`src/ui/board/swapPopover.ts`・`swapOwned.ts`、`src/ui/board/selection.ts` の `place`・`swapSelected`、`src/ui/board/selectionToolbar.ts`

## 作るもの
- **先に分ける**: `selection.ts` は 398 行。手を入れる前に、置く・交換の部分(`place`・`swapSelected`・置いた直後のポップアップ)を新しいファイル(例: `board/selectionSwap.ts`)に切り出す。
- **まとまりの定義**(`src/board/catalog.ts`、純粋):
  - `export type PartFamily = 'transistor'`(T121 で `'gate'` を足す)。`PART_FAMILIES: Record<PartFamily, readonly PartType[]>` = `{ transistor: ['npn', 'pnp', 'nmos', 'pmos'] }`、`PART_FAMILY_LABELS` = `{ transistor: 'トランジスタ' }`、`familyOf(type): PartFamily | null`。
  - 仲間の種類の短い名前 `FAMILY_MEMBER_LABELS`: `npn` 'NPN'・`pnp` 'PNP'・`nmos` 'FET(N)'・`pmos` 'FET(P)'(チップに出す)。`CATALOG[type].label` は今のまま(カード・ショップで使う)。
  - テスト: 同じまとまりの種類は、端子の位置(`terminals` の dx・dy の集合)と `body` が同じ(T121 のゲートも同じテストで守る)。
- **種類を替える**(`src/board/model.ts`): `setPartType(board, id, type): BoardState`。同じまとまりの種類で、固定でない部品だけ。id・位置・向き・配線はそのまま、`value`・`setting`・`params`・`timing` は消す(トランジスタは値なし)。違うまとまり・同じ種類・固定なら元の盤面。
- **トレイ**(`placement.ts` の `trayTypes` の後ろ、`tray.ts`): その面のトレイに出る種類のうち、まとまりの仲間は 1 つのボタンにする(並びは最初に出てくる仲間の位置)。
  - ボタンの記号は今「置く」仲間の記号、名前は `PART_FAMILY_LABELS`。右肩の数は、仲間の盤上の数の合計 / 上限の合計(自由な面は「N 個」)。置けない理由は、仲間の**どれも**置けないときだけ出す(理由は最初の仲間のもの)。
  - 押したとき「置く」仲間(純粋な関数 `defaultFamilyMember(save, stage, board, family, lastUsed)` を `trayModel.ts` に): `lastUsed.ts` に覚えている、そのまとまりで最後に置いた・替えた種類が置ければそれ、なければ仲間の並びで最初に置ける種類。どれも置けないなら、今の「置けない種類を押したとき」と同じ(手持ち不足なら最初の仲間の「買う」、上限なら揺らす)。
  - 長押し・右クリックの説明カードは、そのとき「置く」仲間のカード。
- **置いた直後に選ぶ**: 置いた部品にまとまりがあり、その面で使える仲間(`usableInStage` が true)が 2 種類以上なら、交換のポップアップを見出し「トランジスタの種類を選ぶ」で開く(値のある種類が値の選択を開くのと同じ所。実験室も同じ条件)。
- **交換のポップアップ**(`swapPopover.ts`、`swapModel.ts`):
  - まとまりのある部品では、中身を「種類のチップ」1 段にする: 使える仲間を `PART_FAMILIES` の順に、`FAMILY_MEMBER_LABELS` の文字で並べる。チップの状態は今の `swapChoice(save, stage, board, part, key)` に仲間の種類のキー(値のない種類はキー = 種類)を渡して決める(`current`「いま」・`spare`「×N」・`buy`「50 コイン」・`free`・`blocked`)。「🛒 ショップ(ほかの値)」の段は出さない。
  - 押したら `setPartType`(買うなら先に 1 個買う)。履歴は 1 件。`lastUsed` に書く。
  - ツールバーの「⇄ 交換」は、値のある部品に加えて、使える仲間が 2 種類以上のまとまりの部品にも出す。
- architecture.md の 5.2〜5.4(`setPartType`・`PART_FAMILIES`)・8.6・8.7 を書き換え、10「第 7 回の改善」の「部品のまとまり」に「T120 実装済み(トランジスタ)」と書く。

## テスト
- `setPartType`: NPN → PNP で id・x・y・rot・配線が同じ、種類だけ変わる。抵抗 → NPN は元の盤面のまま。固定の部品は替わらない。
- 同じまとまりの種類の端子と本体の形が同じ。
- `defaultFamilyMember`: 最後に使った種類が置ければそれ、置けなければ並びで最初の置ける種類、どれも置けなければ null。
- トレイの種類の並び(純粋な部分): 面 29(id 23)のように NPN だけ使える面ではボタンが 1 つで、置くのは NPN。実験室の授業モードでは 4 種類が 1 つのボタンにまとまる。
- `swapChoice` に仲間の種類を渡したとき: 手持ちに PNP があれば `spare`、なく買えれば `buy`、面の `limits` にない種類は `blocked`(または候補に出ない)。

## 受け入れ基準
- [ ] プレビューの実験室(授業モード、または `?debug` の全開放)で、トレイに「トランジスタ」が 1 つだけあり、置くと種類を選ぶポップアップが開き、PNP を選ぶと記号が PNP に替わって配線がそのまま残る
- [ ] 置いたトランジスタを選んで「⇄ 交換」から FET(N) に替えられ、元に戻す(Ctrl+Z)で 1 回で NPN に戻る
- [ ] 面 29(id 23。NPN だけの面)では、今までと同じように置け、ポップアップは開かない
- [ ] 既存の全 68 面の通しテストが変わらず通る(セーブ・回路ファイルの部品の種類は変えていない)
- [ ] `npm run check` が成功する

## 対象外
- 論理ゲートのまとまり(T121)
- ショップの種類のタブのまとめ(ショップは種類ごとのまま)

## 実装メモ
- 先に `selection.ts` の置く・交換(`place`・置いた直後の選択・`openSwap`・`swapSelected`)を `board/selectionSwap.ts` の `createSelectionSwap` に分けた(selection.ts は 351 行)。
- 「その面で使える仲間」は `usableInStage` に加えて、トレイに出る種類(`placement.ts` の `trayTypeShown`。実験室は開放済み、自由な面は手持ちか買える)に絞った(`swapModel.ts` の `familySwapTypes`・`canSwapFamily`)。
- 仕様にない追加: 種類の交換で、替える先の種類が面の上限に達していれば `swapChoice` が `blocked`「上限」(上限を超えないように)。ポップアップの見出しは既定で「トランジスタ(PNP)を交換」。
- 仲間が 1 種類だけの面でもボタン名は「トランジスタ」(記号はその仲間)。押せない仲間を押したときの「買う」は最初の仲間。
- T121 は `PART_FAMILIES`・`PART_FAMILY_LABELS`・`FAMILY_MEMBER_LABELS` と `PartFamily` に `gate` を足せば、トレイ・ポップアップ・ツールバーはそのまま動く(`catalog.test.ts` が形の一致を守る)。
