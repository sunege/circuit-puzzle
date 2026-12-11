# T79: デバッグ用の全開放・セーブ消去と、全面クリアの文

## 目的
後続のチケットの確認(とユーザーの確認)で、毎回セーブを手で書き換えなくても全部の面・実験室・ショップの品物を試せるようにする。あわせて、全面クリア後にどの面を再クリアしても「全 39 面クリア!」が出る問題を直す。

## 読むもの
- `docs/architecture.md` の 7(SaveData・`parseSave`)・8 の冒頭(`window.__cp`)・8.7(`dataSheet.ts`)・8.11(一覧)・10「第 5 回の改善」
- `src/game/progress.ts`(`canPlay`・`canPlayLab`・`isPurchasable`)、`src/game/save.ts`(`parseSave`)、`src/ui/screens/dataSheet.ts`、`src/ui/dialog.ts`、`src/ui/state.ts`(`resetSave`・`addCoins`)、`src/main.ts`(`__cp` を出している所)、`src/ui/screens/result.ts`(`finaleText`)、`src/ui/screens/play.ts`(`finaleText` を呼ぶ所)

## 作るもの
- **全開放のフラグ**: `SaveData` に省略できる `debugUnlockAll?: true` を足す(version は 4 のまま。`lab` と同じく、`parseSave` は `true` のときだけ残し、それ以外の値は項目ごと捨てる)。
  - `canPlay(save, id)`: フラグがあれば、並び(`stageOrder()`)にあるすべての id で true。並びにない id は今までどおり false。
  - `canPlayLab(save)`: フラグがあれば true。
  - `isPurchasable(save, key)`: フラグがあれば、キーが正しく値段のある品物はすべて true(初登場の面のクリアを問わない)。
  - クリアの記録・星・`debutsGranted`・コインには触れない。面の一覧の星の合計・全面クリアの判定は、本当にクリアした面だけで数える。
- **設定のシートにデバッグの欄**(`dataSheet.ts`。400 行に近づくなら `screens/debugSection.ts` に分ける)
  - 出す条件: 純粋な `debugEnabled(search: string, dev: boolean): boolean` = `dev` が true、または `search` のクエリに `debug` がある(`?debug`・`?debug=1`。`URLSearchParams` の `has`)。呼ぶ側が `location.search` と `import.meta.env.DEV` を渡す。
  - 見出し「デバッグ」と 3 つのボタン:
    - 「全開放」(`aria-pressed`)。押すたびにフラグを付け外しする。付いている間はボタンを強調し、「全開放中」と書く。
    - 「コイン +1000」。
    - 「セーブデータ消去」(`.danger`)。`confirmDialog` で「進行・手持ち・コイン・実験室の盤面がすべて消えます。元に戻せません」と確かめてから、`createInitialSave()` に置き換え、面の一覧へ戻る。
  - 書き出しの欄は、全開放の付け外しのあと最新の内容に書き直す。
- **開発用の入口**: `window.__cp.unlockAll(on = true)` を足す(既存の `resetSave` `addCoins` と並べる)。
- **全面クリアの文**: `finaleText(isLast, clearedBefore, clearedAfter, stageCount)` に変える。
  - `clearedBefore < stageCount` かつ `clearedAfter >= stageCount`(このクリアで全面がそろった)のときだけ「全 N 面クリア! おめでとうございます」。
  - それ以外で `isLast` なら、今までどおり「最後の面をクリア! まだクリアしていない面が M 面あります」(M = stageCount − clearedAfter。0 なら null)。
  - `play.ts` は `applyClear` の前後のクリア数を渡す。
- テスト: `parseSave` がフラグを往復し、`"yes"` などの不正な値を捨てる。フラグありの `canPlay`(並びにない id は false のまま)・`canPlayLab`・`isPurchasable`。`debugEnabled` の 4 通り(dev、`?debug`、`?debug=1`、どちらもなし)。`finaleText` の新しい表(全面がそろった回だけ、2 回目以降は null、最後の面で残りあり)。
- architecture.md の 7・8 冒頭・8.7・8.11 に書き足し、10「第 5 回の改善」の T79 を「実装済み」にする。

## 受け入れ基準
- [ ] 初期セーブで `?debug` を付けて開くと、設定のシートにデバッグの欄が出る。付けないと(本番のビルドで)出ない
- [ ] 「全開放」で、一覧の全 39 面と実験室が押せるようになり、ショップで全種類が買える。星の合計は 0 のまま
- [ ] 「全開放」をもう一度押すと元に戻る
- [ ] 「セーブデータ消去」は確認のあとで初期状態になり、一覧に戻る。確認で「やめる」なら何も変わらない
- [ ] 全面クリア済みのセーブで面をもう一度クリアしても「全 39 面クリア!」は出ない
- [ ] `npm run check` が成功する

## 対象外
- 面ごとのクリアの付け外し・星の編集

## 実装メモ
- `debugUnlockAll` は `canPlay`/`canPlayLab`/`isPurchasable` だけが見る。付け外しは `state.ts` の `setUnlockAll`(`__cp.unlockAll` と設定のシートが共用)。
- デバッグの欄は `screens/debugSection.ts`。`vite dev` では常に出る(`dev` が true)ので、`?debug` の有無の違いは `debugEnabled` のテストで確かめた(本番ビルドでの実機確認はしていない)。
- `finaleText` は全面クリア済みで最後の面を再クリアしたとき null(残り 0)。
- プレビューで確認: 欄の表示、全開放(一覧の面がすべて押せる・書き出しにフラグ・もう一度で戻る)、コイン +1000、消去の「キャンセル」で変化なし・「消去する」で初期化してシートが閉じる。全面クリアの文は単体テストのみ。
