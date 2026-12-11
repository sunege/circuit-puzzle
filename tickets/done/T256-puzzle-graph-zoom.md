# T256: パズルのグラフに電圧の拡大・上下の移動・カーソル

## 目的
ユーザーの要望(2026-12-06)。次の T257 で、出力のグラフに「オシロ」の線を重ねる。オシロでは出力に比べて小さな信号を見ることがあるので、実験室にある電圧の拡大と水平カーソルを、パズルのグラフでも使えるようにする。

あわせて、上下に動かす操作を足す。今の電圧の拡大は、見えている線の真ん中を中心にするだけで、上下に動かせない。そのため、0.65 V の上に乗った 10 mV のような信号は、拡大すると画面の外へ出てしまう。上下の移動は実験室にも入れる。

## 決めたこと(管理者)
- **出す面**: パズルの面(自作の問題も含む)のうち、左の軸が電圧で、時間の波形を描くグラフ。xy・スペクトル・周波数特性・論理の表・キャリアの面は出さない。単元の面は出さない。
- **「表示」のボタン**: グラフの見出し行に、実験室と同じ「表示」(`createLabViewControls` のポップアップ)を出す。パズルでは「電圧」の行と「全体に戻す」だけを出し、「時間」の行は出さない(時間の拡大は対象外)。
  - 判定区間の拡大(ripple の面の `zoomToggle`)が入っている間は、電圧の拡大を使わない(ボタンを `disabled` にし、拡大の状態は保つ)。
- **上下の移動**: 「電圧」の行に [▲][▼] を足す(パズル・実験室とも)。`LabGraphView.volt` に `shift`(整数。1 目盛り = `div` ずつ)を持たせ、`voltRange` の中心を `center + shift × div` にする。▲ は中心を上げる(上の電圧を見る)。
  - 電圧の拡大を切る(`volt: null`)と `shift` も消す。目盛りを変えても `shift` は目盛りの数のまま残す。
  - 拡大していない(auto)ときは [▲][▼] を押せない。
- **拡大中の縦軸**: 電圧を拡大している間は、出力が範囲をはみ出しても軸を切らない(実験室の拡大中と同じ。`fitOutputRange` の切り詰めや `.g-clip` の札は出さない)。線は枠で切る。
- **水平カーソル**: 見出し行に実験室と同じ「カーソル」(0 → 1 → 2 → 0 本)を出す。読み(「A 2.50 V B −1.20 V ΔV 3.70 V」)と取っ手の動きも実験室と同じにする。
- **状態の持ち方**: パズルでも `createLabScope` で表示の状態を持つ(面を開いている間だけ。セーブしない。盤の編集・測定では保つ)。凡例の出し隠しなど、今のパズルの決まり(直前の出力・いまの回路・入力)は変えない。
- **見出し行の幅**: スマホ幅で行に入りきらないときは、「表示」と「カーソル」を 1 つのボタン(「表示」のポップアップの中にカーソルの切り替えを入れる)にまとめてよい。

## 読むもの
- `docs/arch/ui-lab-learn.md` の「表示の状態」「水平カーソル」「拡大」の段落
- `docs/arch/ui-graph.md` の 8.5(`renderGraph`・`fitOutputRange`・判定区間の拡大・直前の出力)
- `src/ui/labView.ts`(`zoomVolt`・`voltRange`・`cycleCursors`)、`src/ui/screens/labViewControls.ts`、`src/ui/screens/labHeadButtons.ts`(カーソルのボタン)、`src/ui/screens/labScope.ts`
- `src/ui/graph.ts`(`voltDiv` の行と、`stage.lab === true` で分けている所)、`src/ui/graphRange.ts`、`src/ui/graphHCursor.ts`
- `src/ui/screens/measureController.ts`(`hcursor` と `labView` を使う所)、`src/ui/screens/play.ts`(`viewScope`・`graphHead`)、`src/ui/screens/zoomToggle.ts`

## 作るもの
- `labView.ts`: `volt` に `shift` を足し、`voltRange` と新しい `shiftVolt(view, dir)` を作る。テストを足す。
- `labViewControls.ts`: [▲][▼] を足す。パズル向けに「時間」の行を出さない設定を受け取る。
- `graph.ts`: 電圧の拡大と水平カーソルを、上の「出す面」でも効かせる(今は `stage.lab === true` の所)。
  - **graph.ts は 399 行で、measureController.ts は 400 行**なので、足す前に分ける。たとえば、縦軸の範囲を決める部分を `graphRange.ts` や新しいファイルへ、カーソルの付け外しを measureController から別のファイルへ出す。
- `play.ts`: パズルの面でも表示の状態(`createLabScope`)を作り、見出し行に「表示」「カーソル」を出す。行数が増えるなら、見出し行の組み立てを `screens/puzzleHeadButtons.ts` などに分ける。
- 文書: `docs/arch/ui-lab-learn.md`(`shift`・`shiftVolt`・[▲][▼])と `docs/arch/ui-graph.md`(パズルのグラフの表示・カーソル)を今の状態に直す。`docs/spec.md` の UI/UX に 1 行足す。

## 受け入れ基準
- [ ] `npm run check` が通り、触ったファイルが 400 行以下
- [ ] テストがある: `voltRange` が `shift` で中心を動かすこと、`zoomVolt` で拡大を切ると `shift` が消えること、`shiftVolt` が auto では何もしないこと
- [ ] プレビューで確かめる:
  - 面 24(id 24「小さな揺れを大きく」)で出力のあと「表示」の電圧 [＋] で拡大し、[▲][▼] で上下に動かせる。「全体に戻す」で元に戻る
  - 拡大中は、出力が範囲の外へ出ても軸が切られず、線が枠で切れる
  - 「カーソル」で水平カーソルが 1 本・2 本と出て、取っ手のドラッグで読みが変わる
  - ripple の面(id 10)で判定区間の拡大を入れると、「表示」が押せない
  - 実験室でも [▲][▼] が使える
  - スマホ幅(375 px)で見出し行が 1 行に収まり、ポップアップが崩れない(スクショ 1 枚)

## 対象外
- 時間の拡大・左右の移動をパズルに入れること
- オシロの線(T257)
- 右の軸(電流)の拡大

## 実装メモ
- graph.ts を `graphLeftRange.ts`・`graphClipMarks.ts`・`graphPaths.ts` へ、measureController を `measureViewKey.ts` へ分けた(いま 363 行・372 行)。T257 は `puzzleView.ts` の `canViewPuzzle`・`createPuzzleHeadButtons`(見出し行の「表示」「カーソル」)につなぐ。
- `LabGraphView.volt` は `{ div; shift }`。`shiftVolt`・[▲][▼] は実験室にも入った。カーソルのボタンは `labCursorButton.ts` に共通化。
- パズルの拡大中は `.g-clip` の札を出さない(実験室は従来どおり出す)。線は実験室と同じく枠の端に張り付く(切り取りではない)。
- 受け入れ基準は面 24(id 24)・id 10・実験室で確認済み(375 px で見出し行は 1 行、カーソルのドラッグで読みが変わる)。

