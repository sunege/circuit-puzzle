# T127: 実験室のグラフの水平カーソル

## 目的
オシロスコープのような横線(水平カーソル)をグラフに引き、ドラッグで動かして電圧を読めるようにする。1 本なら GND からの電位、2 本なら 2 本の間の電圧を出し、振幅がすぐ読めるようにする。

## 読むもの
- `docs/architecture.md` の 8.5・8.14・10「第 7 回の改善」の「グラフの表示の状態」
- `tickets/done/T125-*.md`・`T126-*.md` の実装メモ
- `src/ui/labView.ts`(`cursors`)・`src/ui/screens/labScope.ts`、`src/ui/graph.ts`・`src/ui/graphLab.ts`(縦の写像)、`src/ui/graphCursor.ts`(重ねる層の作り方の手本)、`src/ui/screens/graphScrub.ts`、`src/ui/screens/labHeadButtons.ts`、`src/ui/format.ts`

## 作るもの
- **座標**: `GraphGeometry` に `yAt(v: number): number` と `vAt(y: number): number` を足す(実験室の波形の表示で。今の縦の範囲の写像)。
- **状態**(`labView.ts`、純粋): `cycleCursors(view, range: { lo; hi })`: 0 本 → 1 本(A = lo + 0.75·(hi − lo))→ 2 本(B = lo + 0.25·(hi − lo) を足す)→ 0 本。`moveCursor(view, i, v)`。`cursorReadout(cursors): string`: 0 本は空、1 本は「A 2.50 V」、2 本は「A 2.50 V B −1.20 V ΔV 3.70 V」(ΔV = |A − B|。値は有効数字 3 桁、`formatVolts` のような今の書式があれば使う)。
- **層**(新しいファイル `src/ui/graphHCursor.ts`。`graphCursor.ts` と同じく描き直すたびに付け直す): カーソルごとに、枠の幅いっぱいの横の破線 `.g-hcursor` と、枠の右端の内側の取っ手 `.g-hcursor-handle`(幅 22・高さ 18 の角の丸い四角に「A」「B」)。読みは枠の右上に `.g-hcursor-readout`(背景つきの文字)。カーソルの電圧が縦の範囲の外なら、線は描かず、取っ手を上端か下端に寄せて「▲」「▼」を添える。
- **ドラッグ**: 取っ手の上の `pointerdown` で `stopPropagation`(グラフをなぞる操作を始めない)・`setPointerCapture`。動かす間は `vAt(y)` でその本の電圧を変え、**層だけ**を描き直す(グラフ全体は描き直さない)。押せる範囲は取っ手のまわり 44 × 44 px(透明な rect)。キーボード: 取っ手に `tabindex="0"`・`role="slider"`・`aria-valuenow`、↑↓ で縦の範囲の 1/100 ずつ。
- **ボタン**: 実験室のグラフの見出し行に「カーソル」ボタン `.graph-hcursor-btn`(`aria-label`「水平カーソル(0 本)」のように本数を添える)。押すたびに `cycleCursors`。
- 電圧で持つので、縦の範囲・拡大(T126)が変わっても同じ電圧の位置に描く。XY 表示・スペクトル(T130 以降)の間は描かない(状態は残す)。
- architecture.md の 8.14 を書き換え、10「第 7 回の改善」の「グラフの表示の状態」に「T127 実装済み(cursors)」と書く。

## テスト
- `cycleCursors`: 範囲 −5〜5 で 1 回目 [2.5]、2 回目 [2.5, −2.5]、3 回目 []。
- `cursorReadout`: [2.5] → 「A 2.50 V」。[2.5, −1.2] → 「ΔV 3.70 V」を含む。[]→ 空。
- `yAt` と `vAt` が互いに逆(純粋に分けた写像の関数でテストする)。

## 受け入れ基準
- [ ] プレビューの実験室で正弦 5 V の信号源を測り、「カーソル」を 2 回押して A を波の山、B を谷にドラッグすると、ΔV が約 10 V と読める(スクリーンショット)
- [ ] 取っ手をドラッグしても再生の時刻が動かない。取っ手以外の所をなぞると今までどおり時刻が動く
- [ ] T126 の電圧の拡大をしても、カーソルは同じ電圧の位置にある
- [ ] `npm run check` が成功する

## 対象外
- 縦のカーソル(時刻の差を読む。今の再生の時刻の線で代わりにする)
- ふつうの面のカーソル

## 実装メモ

- `labView.ts` に `cycleCursors`・`moveCursor`・`cursorReadout`・`formatCursorVolts`・`voltToY`/`yToVolt`。`GraphGeometry` に `yAt`/`vAt`。層は `src/ui/graphHCursor.ts`、CSS は新しい `styles/labCursor.css`(graph.css が 497 行のため)。
- 逸脱: 読みは右上でなく**左上**(時刻の札・A の取っ手と重なるため。時刻の札の下 y1+19)。ドラッグ中はグラフ全体を描き直さず、描き直しの key には本数だけ入れる。
- 確認: プレビュー(390×844)で ±5 V+±1 V の波を A=山・B=谷にドラッグして ΔV 11.8 V、取っ手のドラッグで時刻は動かず他の所は動く、電圧の拡大でも同じ電圧の位置・範囲外は ▲▼。
- 行数: measureController.ts 337・graph.ts 358・play.ts 366。
