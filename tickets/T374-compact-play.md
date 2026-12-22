# T374: 小さい画面で盤を広げる

## 目的
縦長の画面のプレイ画面で、道具を 1 行にまとめ、編集中のグラフを帯に縮めて、盤を広くする。

## 読むもの
- `docs/spec/3.74-touch-small-screen.md` の 1 節
- `docs/spec/3.74-proto/proto.patch` の `compactPlay.ts`・`compact.css`・`play.ts` の分(粗い試作。書き直してよい)
- `src/ui/screens/play.ts`・`graphToggle.ts`・`playBoardTop.ts`・`playBoardTools.ts`・`playHistory.ts`、`playbackController.ts` の `showRow`、`labGraphFrame.ts` の `setFull`
- `src/ui/styles/layout.css` の `.board-corner`〜`.transport`、`graph.css` の先頭〜`.graph-body`、`graph-status.css`、`panels.css` の `.tray`
- `docs/arch/ui-board.md` の 8 の前書きと 8.1(`grep -n "board-tools\|graph-toggle" docs/arch/*.md` で行を探す)

## 作るもの
- `src/ui/screens/compactPlay.ts`: 狭い画面で `.screen.play` に `compact` を付け、ボタンを見出し行へ移し、「道具」と、グラフの大小(`graph-big`)を受け持つ。広い画面になったら元の場所へ戻す(`onWideChange`)
- グラフの大小を決める純粋な関数(出来事 → 大か帯か)とテスト
- `src/ui/styles/compact.css`(`index.css` の最後で読む)
- 今の開閉(`graphToggle.ts` の `collapsed`)は、`compact` では大小に置き換える。`ensureGraphOpen`・実験室の全画面の `ensureOpen` は「大」にする
- `play.ts` は 397 行なので、組み立ては `compactPlay.ts` の側に寄せて 400 行を超えない

## 気をつけること
- 再生の行は `history`(戻す・やり直す・全消去の入れ物)と `tester` を引っ越す。`compact` では戻す・やり直すがもう見出し行にあるので、`history` は引っ越さない。面を開いたあとで幅の条件が変わっても、ボタンがなくなったり二重に動いたりしないこと(試作は開いたときの幅で決め打ちしている)
- 「外す」(ピン)はテスター・オシロの真上に浮く。「道具」を開いたときに見えて押せること
- 盤の高さは「出力」・▴▾・編集・トレイ・✕ のときだけ変わる。道具を開く・状態の行が出る・バナーが出るときは変えない
- 部品のツールバーが避ける長方形(`toolbarAvoid`)は `corner`。道具を閉じている間は空になる
- 帯は、グラフの svg の高さを 110 px で描いて上下を隠す(試作)。凡例が 2 行の面では枠の上端がずれるので、枠の中が見えるように合わせる

## 受け入れ基準
- [ ] `npm run check` が通る
- [ ] プレビュー 375×667 と 375×553(スクショは 375×667 の 1 枚だけ): id 113(ステージ 133)に想定解を置いて「全体」を押すと、格子の間隔が 23 px 以上・19 px 以上
- [ ] 320×568 で見出し行がはみ出さない
- [ ] 出力 → 大きくなって再生 → ✕ で帯に戻る。▴ で大きくして部品を 1 つ動かすと帯に戻る。▴ のあとトレイのボタンに触れても戻る
- [ ] 「道具」から範囲・テスター・オシロ・貼り付け・全消去が使え、オンの間は「道具」の字が変わり、押すとオフになる
- [ ] 論理 id 71(ステージ 82)・故障 id 40(ステージ 53)・箱 id 44(ステージ 54)・横に広い id 111(ステージ 132)・音の面 1 つ・実験室(鍵盤のパネルを出した回路例と、グラフの全画面も)が崩れない
- [ ] 面 id 1(ステージ 1)の初めの案内が今までどおり進む
- [ ] 広い画面(1100×700)と単元の面は、ボタンの並びも大きさも前と同じ。幅を 1100 → 375 → 1100 と変えても元に戻る
- [ ] README の「既知の課題」の、論理の面で「戻す」などのボタンが盤にかかる項目が直っていれば書き直す

## 対象外
- 拡大鏡(T375)、単元の面の配置、ヘッダーと目標の文の高さ

## 実装メモ
