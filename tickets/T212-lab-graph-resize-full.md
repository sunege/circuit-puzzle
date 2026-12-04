# T212: 実験室のグラフの境界を動かす・全画面にする

## 目的
ユーザーの要望(2026-12-04、第 9 回の改善の 5)。講義で実験室の出力グラフを大きく映したい。
- PC の広い画面では、グラフの領域の境界を動かしてグラフを大きくできるようにする。
- グラフの領域を全画面にできるようにする。全画面でも、キーボードの ←→ で線を動かすこと、カーソルの表示、グラフの切り替えなどの操作ボタンは使えること。

実験室だけに付ける(ユーザーが了承)。

## 読むもの
- `src/ui/screens/play.ts`(389 行。グラフの領域 `.graph-area` を組む所)、`src/ui/screens/labHeadButtons.ts`・`labViewControls.ts`(実験室の見出しのボタン)
- `src/ui/styles/wide.css`(広い画面の 2 列 `grid-template-columns: minmax(0, 1fr) var(--side-width)`、グラフの高さ `clamp(220px, 38vh, 360px)`)、`src/ui/styles/graph.css`
- `src/ui/graph.ts`(グラフの大きさが変わったときに描き直すか。ResizeObserver の有無)
- `src/ui/screens/playKeys.ts`(←→・Esc のキー)
- `docs/arch/ui-board.md` の 8.1 の「広い画面」、`docs/arch/ui-lab-learn.md`

## 作るもの
- まず `play.ts` からグラフの領域を組む部分か、実験室だけの組み立てを新しいファイルに出し、`play.ts` を 360 行以下にする。
- **境界を動かす**(広い画面の実験室だけ):
  - 盤と右の列の間に、縦の境界のつまみ `.lab-split-v` を置く。ドラッグで右の列の幅(`--side-width`)を変える。
    - 幅は 320 px 〜 画面の幅の 70%。
  - グラフの下に、横の境界のつまみ `.lab-split-h` を置く。ドラッグでグラフの高さを変える。
    - 高さは 220 px 〜 画面の高さ − 160 px。
  - つまみは幅 8 px、`cursor: col-resize` / `row-resize`、Pointer Events でドラッグする。
  - ダブルクリックで既定の大きさに戻す。
  - 大きさは `localStorage` のキー `circuit-puzzle.labGraphLayout` に覚える。読めない・範囲外なら既定。
  - 画面の大きさが変わったら範囲に収め直す。
  - 狭い画面(スマホ)では出さない。
- **全画面**(実験室、どの画面幅でも):
  - 実験室のグラフの見出しに「⛶」ボタン(`data-action="graph-full"`、`aria-label`「グラフを全画面にする」)を置く。
  - 押すと `.graph-area` に `.graph-full` を付け、画面いっぱい(`position: fixed; inset: 0`、いちばん手前)に広げる。グラフの本体は残りの高さいっぱい。
  - 見出しの操作ボタン(カーソル・グラフの切り替え・測定など)と、状態の行はそのまま使える。
  - ポップアップ・シート・トーストは全画面のグラフより手前に出ること(z-index を確かめる)。
  - 戻すとき:
    - もう一度押す(ボタンは `aria-pressed`、文字は「⛶」のまま、`aria-label` は「全画面をやめる」)。
    - Esc。Esc はほかの閉じる処理より先に全画面をやめる。ポップアップが開いていればそちらを先に閉じる。
  - ←→ で線を動かすキーは、全画面でも今までどおり効くこと。
  - ブラウザの全画面 API は使わない(ポップアップが隠れるため)。ブラウザごと全画面にしたいときは F11 などで行う。
  - 実験室を離れたら全画面をやめる。
- 境界の大きさの範囲に収める計算は純粋な関数にしてテストする(`src/ui/labGraphLayout.ts` と test)。
- `docs/arch/ui-lab-learn.md` に書き足す。

## 受け入れ基準
- [ ] `npm run check` が通り、`play.ts` が 360 行以下になる
- [ ] プレビュー(PC 幅)の実験室で、縦・横の境界をドラッグするとグラフが大きくなり、再読み込みしても大きさが残る。
- [ ] 「⛶」で全画面になる。カーソルを出して ←→ で線が動く。グラフの切り替えのポップアップが手前に出る。Esc で戻る。スマホ幅でも全画面にできる。

## 対象外
- 実験室以外の面のグラフ(今回は付けない)

## 実装メモ
- `play.ts` は 360 行に(`labGraphTools.ts`・`playBoardTop.ts`・`graphToggle.ts` へ分けた)。境界・全画面は `labGraphFrame.ts`、範囲の計算は `labGraphLayout.ts`(テスト付き)。
- 縦のつまみは grid の 2 列目(8 px)なので、実験室の盤はつまみのぶん 8 px 狭い。Esc は capture で受け、popover/sheet/dialog が開いていれば譲る。
- 全画面中は `.popover` を z-index 12(絶対配置のまま)、`.board-banner` を fixed で手前に出す。全画面の「⛶」は畳んだグラフも開く。
- プレビュー(1280×800 とスマホ 375)で、境界のドラッグ・再読み込み後の保持・ダブルクリックで既定・全画面・ポップアップ・Esc・カーソルの矢印キー・スマホでの全画面を確かめた。保存の盤はいじっていない(`labGraphLayout` は既定に戻した)。

- 追記(修正): `.play-side` を 3 列目に置く指定が実験室以外の面にも効き、PC のパズル画面が崩れていた。`.screen.play:has(.lab-split-v) > .play-side` に絞って直した。
