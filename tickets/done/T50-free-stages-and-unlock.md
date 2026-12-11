# T50: 自由な面と、先に遊べる解放

## 目的
新しい面は、素子の初登場の面(練習の面)だけ部品の上限を付け、**ほかは種類も数も制限しない**。ただし電池まで自由にすると「9 V から 3 V を作る」が 3 V の電池を置くだけで解けてしまうので、電源は面が支給したものだけにする。また 30 面が一本道だと 1 面で詰まって止まってしまうので、**次の 2 面まで先に遊べる**ようにする。

## 読むもの
- `docs/spec.md` の「面 11〜30」
- `docs/architecture.md` の 5.2・6・7・7.1・8.3・8.7・8.11・10(「第 3 回の拡張」の節)
- `src/stages/types.ts`(`constraintsOf`)、`src/stages/validate.ts`、`src/board/model.ts`(`validateBoard`)、`src/game/progress.ts`(`canPlay` `placeableItemCount` `fitBoardToInventory`)、`src/game/economy.ts`、`src/ui/placement.ts`(`trayTypes` `availabilityReason`)、`src/ui/tray.ts`、`src/ui/shopModel.ts`(`usableInStage` `initialShopType`)、`src/ui/screens/shop.ts`(`.shop-intro`)、`src/ui/screens/stageSelect.ts`(鍵の文)、`src/stages/stages.test.ts`

## 作るもの
- **自由な面**
  - `StageDef.limits` を省略できるようにする。省いた面を「自由な面」とし、`isFreeStage(stage)` を `types.ts` に足す。
  - 自由な面の上限: 電池は 0、それ以外の `placeable` な種類はすべて無制限(`constraintsOf` が `Infinity` を入れた全種類の記録を返す形でよい。`limits` がある面は今のまま「書いていない種類は 0」)。
  - 置ける数・理由(`placeableItemCount` `availabilityReason`)、トレイの種類(`trayTypes`: 自由な面は、電池を除く置ける種類のうち、手持ちが 1 個以上あるか、ショップで買える種類)、タブの「上限」の表示(自由な面は「2 個」のように盤上の数だけ)、`fitBoardToInventory`、ショップの `usableInStage` と `initialShopType` を合わせる。
  - ショップの説明文を「買った素子はすべての面で使えます。練習の面では、置ける数に上限があります。」にする。
  - テスト: 自由な面(テスト用の小さな StageDef でよい)で、抵抗を何本でも置ける・電池は置けない・`validateBoard` が電池を弾く。
- **解放**
  - `canPlay(save, n)`: n = 1、または面 n−1 がクリア済み、または「面 n−2 がクリア済み、かつ面 n−1 が新しい種類の初登場の面でない」。初登場の面は `PART_DEBUT_STAGE` の値に入っている面。
  - 一覧の鍵の文: 「面 N をクリアすると解放」は、条件が 2 つあるときは「面 N か面 M をクリアすると解放」。
  - テスト: 面 5(スイッチの初登場)は飛ばせない(面 4 だけクリアで面 6 は遊べない)、面 3 だけクリアで面 5 が遊べる、など今の面で確かめる。
- architecture.md の 5.2・6・7・7.1・8.3・8.7・8.11 を更新する。

## 受け入れ基準
- [ ] 上のテストが通る。今の面 1〜10 はすべて `limits` があるので、遊び方は解放の規則以外変わらない
- [ ] 全面の想定解の合格・抜け道・e2e が通る(e2e は「前の面をクリアして次へ」の順のままでよい)
- [ ] プレビューで、面 3 をクリアしたセーブ(`__cp` でよい)の一覧で面 4 と面 5 が遊べる
- [ ] `npm run check` と `npm run build` が成功する

## 対象外
- 新しい面(T51 以降)

## 実装メモ
- 上限は `stage.limits[type]` を直接読まず `types.ts` の `typeLimitOf(stage, type)` を使う(自由な面は電池・置けない種類 0、ほか `Infinity`)。`isFreeStage` も同じファイル。
- `trayTypes(stage, save?)` に save を足した(自由な面は手持ち・買えるかで種類を決める。タブは面に入ったときに決まる)。
- 解放の条件の面は `progress.ts` の `unlockSources(id)`(小さい順)。鍵の文は `stageSelect.ts` の `lockText`(「面 3 か面 4 をクリアすると解放」の順)。
- 自由な面のテストは `src/stages/freeStage.test.ts`(面 2 から limits を外した面)。stages.test.ts は既に 400 行を超えていたので足さなかった。
- `validate.ts` の「id は 1〜10」は対象外なので残した。T51 で面 11 を足すときに外す必要がある。
