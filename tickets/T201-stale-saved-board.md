# T201: 面が変わった後の保存した盤に、古い固定部品が残るのを直す

## 目的
ユーザーの報告(2026-12-04)。T198 で面の id を付け替えた(旧 82〜84 → 83〜85)あと、画面の「面 80 ダイオードなしでひずみを取る」(id 83)を開くと、トランジスタが固定で出て、マイクが ±0.1 V になっていた(旧 id 83「音量つまみ」の保存した盤)。「面 81 音量つまみ」(id 84)では、マイクが ±0.05 V のままで、可変抵抗なしでクリアできた(旧 id 84 のボスの盤)。プレビューで古い保存を入れて再現済み。

原因は `src/stages/fixtures.ts` の `restoreFixtures`。
1. 保存した盤の `fixed: true` の部品のうち、面の `fixedParts` にない id(旧面の q1・q2)をそのまま残している(`if (!def) return p;`)。
2. 面の定義にある固定部品でも、位置・向き・種類が同じなら、保存した方をそのまま返している。このため、`params`(マイクの amplitude)や `value` など、ほかの値が古いまま残る。

## 読むもの
- `src/stages/fixtures.ts`(`restoreFixtures`)、`src/stages/fixtures.movable.test.ts` の restoreFixtures のテスト
- `src/ui/state.ts` の `gotoStage`(保存した盤を戻す流れ)

## 作るもの
- `restoreFixtures` を直す。
  - 面の `fixedParts` にない `fixed: true` の部品は消す。
  - 面の定義にある固定部品は、いつも定義の中身に置き換える。動かせる部品だけは、位置と向きを保存した方から残す。
  - 何も変わらないときに同じ参照を返す決まりは保つ。比べるのは、位置・向き・種類だけでなく中身全体。
- 純粋な関数 `isStaleBoard(stage, board): boolean` を `fixtures.ts` に足す。次のどちらかなら true にする。
  - 保存した盤に、面の `fixedParts` にない id の固定部品がある。
  - 同じ id で種類が違う固定部品がある。
- `gotoStage` は、実験室でない面で `isStaleBoard` が true なら、保存した盤を使わず、初めの盤から始める(`restored: false`)。面の作り直しで前の盤が別の面の盤になったときは、プレイヤーの部品・配線も意味をなさないため。
- テスト(`fixtures.movable.test.ts` が 400 行に近いので、新しく `fixtures.restore.test.ts` に):
  - 面 84 の定義に、旧 id 83 の盤(固定の q1・q2、マイク amplitude 0.1、プレイヤーの可変抵抗)を当てる。q1・q2 が消え、マイクの amplitude が面の値になる。
  - 同じ盤で `isStaleBoard` が true。今の面の想定解の盤(`withFixedParts(...)`)では false。
  - 面の定義どおりの盤を渡すと、同じ参照が返る(今のテストのまま通る)。
  - 古い盤は `git show b1330a5~1:src/stages/data/stage83.json` の fixedParts と reference から作れる。テストには必要な部品だけを手で書けばよい。
- `docs/architecture.md` の restoreFixtures の説明に、上の 2 点と `isStaleBoard` を書き足す。

## 受け入れ基準
- [ ] 上のテストが通り、`npm run check` と `npm run build` が成功する
- [ ] 管理者がプレビューで確かめる。古い保存を入れた状態で、面 80(id 83)に固定のトランジスタがなく、マイクが ±0.05 V になっている。面 81(id 84)は空の盤から始まり、マイクが ±0.1 V になっている。

## 対象外
- 星・クリアの記録の付け替え(まだ配っていない)。面の番号の付け方(画面の「面 N」は遊ぶ順の通し番号。id 48・49・59 が欠番なので、ワールド 10 は id 80〜85 が面 77〜82)

## 実装メモ
- restoreFixtures を直した(面にない固定部品は消す・固定部品は定義の中身に置換、比較は sameValue で中身全体)。`isStaleBoard` を fixtures.ts に追加し、gotoStage が実験室以外で true なら保存を使わず初めの盤から始める。
- テストは fixtures.restore.test.ts(マイクの旧値は 0.3 にして差が出るようにした)。プレビューの確認は管理者。
- 追加: 面の固定部品が保存した盤に(fixed として)欠けていても isStaleBoard は true(旧ボス盤の対策)。空の盤も true になるが、保存は固定部品込みなので影響しない。
