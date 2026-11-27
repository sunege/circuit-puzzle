# T90: 実験室の測定点を足す・消す・動かす

## 目的
実験室の測定点は OUT1・OUT2 の 2 つで位置も決まっている。見たい所に**測定点を置き、3 つまで増やし、要らなければ消せる**ようにする。

## 読むもの
- `docs/architecture.md` の 5.2(T87 の `markerMoves`)・6(`stageMarkers(stage, board)`・`netlistContextOf`・`LAB_STAGE`)・8.5(グラフの線の色・凡例)・8.14(実験室・`labParts`)・T88 の OUT の移動
- `src/stages/lab.ts`、`src/stages/types.ts`、`src/stages/fixtures.ts`、`src/stages/evaluate.ts`、`src/board/model.ts`、`src/board/netlist.ts`、`src/game/save.ts`、`src/ui/graph.ts`、`src/ui/labParts.ts`、`src/ui/board/selection.ts`・`gesture.ts`(T88 のタグのドラッグ)、`src/ui/screens/playBoardTools.ts`、`src/ui/styles/base.css`

## 作るもの
- **実験室の測定点**(`lab.ts`): `LAB_STAGE` のマーカーを OUT1 (12,3)・OUT2 (12,8)・OUT3 (12,10)、プローブを 3 つにする。`LAB_MAX_PROBES = 3`。
- **消した測定点**: `BoardState` に省略できる `markerOff?: string[]`(実験室だけ。消したマーカーのラベル)。
  - `stageMarkers(stage, board)` は `markerOff` のマーカーを除き、`netlistContextOf(stage, board)` はそのマーカーのプローブも除く。`evaluateBoard` の `probes` もそれに合う。
  - `labInitialBoard()`(T89)は `markerOff: ['OUT3']`。T89 より前の保存(`markerOff` なし)は、移すとき `['OUT3']` にする(`migrateLabBoard`)。
  - `validateBoard`: ふつうの面で `markerOff` があれば弾く。実験室では、ラベルが実験室のマーカーで重複なし、残りが 1 つ以上。
  - `save.ts` で読み書きする(不正なら項目ごと捨てる)。
- **操作**(実験室だけ)
  - 動かす: T88 のタグのドラッグ(実験室の OUT はすべて動かせる。`movableMarkerLabels(LAB_STAGE)` が 3 つを返すこと)。
  - 足す: 盤の道具の行に「＋ 測定点」(残りが 3 つなら押せない)。押すとトレイの品物を選んだときと同じく「置く」状態になり、盤のタップでその点に、消えているうちの番号の小さいラベルを出す(`markerMoves` にその位置、`markerOff` から外す。履歴に 1 件)。置けない点(`markerCheck`)なら理由を出す。
  - 消す: タグをタップすると選んだ状態になり、ツールバーに「削除」だけ(残りが 1 つなら押せず「測定点は 1 つ以上必要です」)。消すとその点の配線は残す。
- **グラフ**: 3 本目の線の色 `--out-3`(明るい・暗いの両方。1・2 本目と線種でも分ける: 3 本目は一点鎖線)を足す。見出し行(`labHeadParts`)・凡例・試しの線・再生の縦線の点(T83)を、残っている測定点の数(1〜3)に合わせる。
- テスト: `markerOff` で `stageMarkers`・`netlistContextOf`・`evaluateBoard` のプローブが減る。OUT3 を足して動かした盤面の往復(セーブ)。`validateBoard` がふつうの面の `markerOff` と、実験室の全部消しを弾く。
- architecture.md の 5.2・6・8.5・8.14 を書き換え、10「第 5 回の改善」の T90 を「実装済み」にする。

## 受け入れ基準
- [ ] 実験室で「＋ 測定点」→ 盤をタップで OUT3 が出て、出力すると 3 本の線がグラフに出る
- [ ] OUT1 を消すと、グラフと見出し行が OUT2・OUT3 の 2 つになる。最後の 1 つは消せない
- [ ] 測定点をドラッグで動かせ、入り直しても位置と数が残る
- [ ] 375×812 と 1280×800 で見出し行・凡例が崩れない
- [ ] `npm run check` が成功する

## 対象外
- ふつうの面で測定点を足す・消すこと
- 測定点の名前を変えること

## 実装メモ
- 「＋ 測定点」は道具の行の最上段(`.lab-tools`、wrap)に出した。`Evaluation.probeLabels` を足し、グラフ・見出し行の名前はこれから(消した測定点を除く並び)。線の色・線種は並びの順。
- `markerOff` は実験室では空でも保存する(省くと T89 以前の保存と区別できず OUT3 が消えて戻るため)。`graph.ts` の凡例を `graphLegend.ts` に切り出した。測定点の選択・削除は `board/probeEdit.ts`(selection.ts は 1 行しか変えていない)。
- 既知の問題(T87 由来): `moveMarker` は OUT の点にある配線の端をすべて連れて行く。測定点の移動でも同じ(足す・消すは配線を動かさない)。
