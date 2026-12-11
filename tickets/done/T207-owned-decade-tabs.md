# T207: 手持ちの値を「〇〇 kΩ 台」のタブで分ける

## 目的
ユーザーの要望(2026-12-04、第 9 回の改善の 4)。面が進むと抵抗・コンデンサの値が増える。置いた直後と「⇄ 交換」で開く手持ちの段(T81)は、持っている値を 1 列に折り返すだけなので、目的の値を見つけにくい。値の格子(ショップ)と同じ桁のタブを戻し、タブの中には持っている値だけを出す。

## 読むもの
- `src/ui/board/swapOwned.ts` の `createSwapOwned`
- `src/ui/swapModel.ts` の `ownedSwapKeys`
- `src/ui/shopModel.ts` の `decadeTabs`・`decadeIndexOf`
- `src/ui/valueGrid.ts`(桁のタブの見た目 `.vg-decades`・`.vg-decade`。同じクラスを使う)
- `docs/arch/ui-graph.md` の「交換」の段落(T81)

## 作るもの
- `swapModel.ts` に純粋な関数 `ownedDecadeGroups(type, keys): { label: string; keys: ItemKey[] }[]` を足す。
  - 手持ちのキーを、`decadeTabs(type)` の桁ごとに分ける。
  - 持っている値のない桁は出さない。並びは桁の順。
- `createSwapOwned` で、グループが 2 つ以上なら桁のタブを出す。
  - 中はそのタブの手持ちのチップだけ。
  - 最初のタブは今の値の桁。
  - グループが 1 つならタブは出さない(今と同じ見た目)。
- 下端の「🛒 ショップ(ほかの値)」と、ほかの値を持っていないときの文言は今のまま。
- 値のない種類・まとまりの部品(`createSwapFamily`)・実験室(最初から全部の値の格子)は変えない。
- テスト `swapModel.test.ts`:
  - 抵抗 100 Ω・1 kΩ・2.2 kΩ・47 kΩ を持っているとき、3 つの桁に分かれる。
  - 1 つの桁だけなら 1 グループ。
- `docs/arch/ui-graph.md` の T81 の段落に書き足す。

## 受け入れ基準
- [ ] `npm run check` が通る
- [ ] プレビューで、いくつかの桁の抵抗を持っている面で抵抗を置くと、手持ちの段に桁のタブが出て、タブごとに持っている値だけが並ぶ。

## 対象外
- ショップ・トレイの「＋ 買う」の格子(もとから桁のタブがある)

## 実装メモ
- `ownedDecadeGroups` は swapModel.ts。タブの見た目は valueGrid と同じクラス(`.vg-decades`・`.vg-decade`、選択は aria-selected)。桁に入らない値は、先頭値が値以下で最大の桁へ入れる。
