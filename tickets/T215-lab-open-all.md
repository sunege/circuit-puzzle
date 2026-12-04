# T215: 実験室を最初から使え、すべての部品を置けるようにする(授業モードをなくす)

## 目的
ユーザーの要望(2026-12-04、第 10 回の改善の 3)。実験室の制限をすべて取り払う。初めてアプリを開いたときから実験室を使え、すべての回路素子を置ける。これで授業モード(T96)は要らなくなるので、なくす。

## 読むもの
- `src/game/progress.ts`(`LAB_UNLOCK_STAGE`・`canPlayLab`・`labUnlockedTypes`・`SaveData.classroom`)
- `src/game/save.ts`(`classroom` を読む所)、`src/game/goods.ts`(`ownsGood`)、`src/game/customStages.ts`(自作の問題の欄を出す条件)
- `src/ui/state.ts`(`setClassroom`)、`src/ui/screens/dataSheet.ts`(授業モードのボタン)、`src/ui/shopGoodsModel.ts`(「授業モード」の札)、`src/ui/deskModel.ts`
- `src/ui/screens/stageSelect.ts`(実験室の入口。「面 N をクリアすると開く」)、`src/ui/labShareLoader.ts`
- `docs/arch/game.md` の進行・保存の節、`docs/arch/ui-shop.md`(授業モード・データのシート)、`docs/arch/ui-lab-learn.md` の実験室の節

## 作るもの
- 実験室はいつでも開ける。`canPlayLab` は常に true(関数を残すか、呼ぶ側から消すかは任せる)。`LAB_UNLOCK_STAGE` と「面 N をクリアすると開く」の文言はなくす。
- 実験室のトレイには、置ける種類をすべて出す(`labUnlockedTypes` は電池・信号源・実験室だけの種類と、`placeable` のすべて)。
- 授業モードをなくす:
  - `SaveData.classroom` とその読み書き、`setClassroom`、データのシートの授業モードのボタンと説明を消す。
  - 古いセーブに `classroom: true` があっても読めて、捨てる(エラーにしない)。
  - 品物(T185)は授業モードで「持っている扱い」だったが、これからは買ったものだけ(デバッグの全開放 `debugUnlockAll` は今までどおり全部)。札の「授業モード」はなくし、全開放の札だけ残す。
- 自作の問題の欄(T110)は、実験室がいつでも開けるので、その条件に合わせて直す(`classroom` を見ない)。
- ほかに `classroom`・授業モード・実験室の開放に触れている所を `grep -rn "classroom\|授業モード\|canPlayLab\|LAB_UNLOCK" src` で探して直す。学ぶの本文・ヒントに「実験室は〜をクリアすると」のような文があれば直す。
- テストを直す・足す: 初期のセーブで実験室が開ける、実験室のトレイにすべての置ける種類が出る、古い `classroom: true` のセーブが読める。
- `docs/arch/` の該当する節を今の状態に書き換える。

## 受け入れ基準
- [ ] `npm run check` が通り、触ったファイルが 400 行以下
- [ ] プレビューで、保存を消した初めての状態(`window.__cp` の `resetSave` か localStorage を空に)から一覧を開くと実験室に入れ、トレイにすべての部品の種類が出て置ける。データのシートに授業モードがない。

## 対象外
- パズルの面の進行・コイン・手持ちの決まり(変えない)

## 実装メモ
- `canPlayLab`・`LAB_UNLOCK_STAGE`・`SaveData.classroom`・`setClassroom` を削除。`labUnlockedTypes()` は引数なしで、電池・実験室だけの種類・`placeable` のすべて。
- `customSectionVisible` は常に true(関数は残した。呼び側の `customList` は変えていない)。品物の札は全開放だけ。
- 古い `classroom: true` は `parseSave` が読み捨てる(`labShare.test.ts` に確認)。データのシートの授業モードの欄は消えた(T216 はここに足す)。
