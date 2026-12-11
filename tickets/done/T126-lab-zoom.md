# T126: 実験室のグラフの拡大(時間・電圧)

## 目的
実験室のグラフは 0〜観測時間の全体しか見られず、「2 秒後のまわりを 1 ms/div で見る」ような細かい振動の観察ができない。オシロスコープのように、時間と電圧の目盛りの大きさを選び、好きな時刻のまわりを拡大できるようにする。

## 読むもの
- `docs/architecture.md` の 8.5・8.14・10「第 5 回の改善」の「再生」・10「第 7 回の改善」の「グラフの表示の状態」
- `tickets/done/T124-*.md`・`T125-*.md` の実装メモ
- `src/ui/labView.ts`・`src/ui/screens/labScope.ts`(T125)、`src/ui/graph.ts`・`src/ui/graphLab.ts`・`src/ui/graphRange.ts`(`niceTicks`)、`src/ui/graphCursor.ts`、`src/ui/screens/playbackController.ts`(`timeAtX`・時刻の通知)、`src/ui/screens/graphScrub.ts`、`src/ui/screens/labHeadButtons.ts`、`src/ui/popover.ts`、`src/ui/format.ts`(`formatTime`)

## 作るもの
- **目盛りの候補**(`labView.ts`、純粋):
  - `TIME_DIVS`: 1-2-5 の並びで 1e-5 s(10 µs)〜 5 s。横は 10 目盛りで、窓の幅 = 10 × div。選べるのは `10 × div < durationS` のものだけ(それ以上は「全体」)。
  - `VOLT_DIVS`: 1-2-5 の並びで 0.001 V 〜 5 V。縦は 8 目盛り。
  - `timeWindow(view, durationS): { t0; t1 }`: `time` が null なら 0〜durationS。それ以外は center ± 5·div を 0〜durationS に収める(はみ出したら窓をずらす。幅は変えない)。
  - `zoomTime(view, dir: 1 | -1, durationS, at: number)`: `+1` で 1 段細かく(全体からは、`10 × div < durationS` を満たす最大の div。中心は `at`)、`−1` で 1 段粗く(最大の div からは全体へ)。
  - `panTime(view, dir: 1 | -1, durationS)`: 中心を窓の幅の半分だけずらす(収める)。
  - `zoomVolt(view, dir)`: 自動 ⇄ VOLT_DIVS。自動から細かくするときは、今の縦の範囲を 8 で割った値以上の最小の div から始める(呼ぶ側が今の範囲を渡す)。
  - `voltRange(view, values, auto): { lo; hi }`: `volt` が null なら `auto`(今の決め方)。それ以外は、窓の中の見えている測定点の (最小 + 最大)/2 を div の倍数に丸めた値を中心に ±4·div。
  - 表記 `formatDiv(div, unit)`(「10 ms/div」「500 µs/div」「0.2 V/div」)。
- **描画**: 実験室のグラフは `timeWindow` の t0〜t1 だけを、T124 の `envelope` で描く(列の数は今と同じく枠の幅)。横軸の目盛りは窓に合わせる(全体のときは今と同じ。拡大中は 10 目盛りの縦の薄い格子と、両端と中央の時刻の文字)。縦は `voltRange`(固定のときは 8 目盛りの横の薄い格子)。`GraphGeometry.xAt(t)` と、時刻を求める逆の写像(playbackController の `timeAtX`)は窓に合わせる。窓の外の時刻では時刻の線を出さない(今の `inside` の判定)。
- **再生との関係**: シークバーは今までどおり全体(0〜観測時間)。拡大中に再生の時刻が窓の外に出たら、その時刻を中心に窓を移す(ページ送り)。グラフをなぞる操作は窓の中の時刻を選ぶ。
- **操作**(実験室だけ):
  - グラフの見出し行の実験室のボタン(`labHeadButtons.ts`)に「表示」ボタン `.graph-view-btn`(`aria-expanded`)。押すとポップアップ(`openPopover`。見出し「グラフの表示」)を開き、閉じるまで開いたまま調整できる:
    - 「時間」の行: [−] 今の表記(「全体」/「10 ms/div」)[＋] と [◀][▶](拡大中だけ押せる)。[＋] の中心は、再生の行が出ていればその時刻、なければ窓の中心。
    - 「電圧」の行: [−] 今の表記(「自動」/「0.5 V/div」)[＋]。
    - 「全体に戻す」ボタン(時間も電圧も戻す)。
  - パソコン: グラフの上のマウスホイールで、ポインタの時刻を中心に時間を拡大・縮小する(`deltaY < 0` で細かく)。ページはスクロールさせない(`preventDefault`)。
  - XY 表示の間は「表示」の時間の行は押せない(電圧は XY の両軸に使わない。今の XY の範囲のまま)。
- 盤を編集しても、観測時間を変えるまでは表示の状態を保つ。観測時間を変えたら時間は「全体」に戻す。
- architecture.md の 8.14 を書き換え、10「第 7 回の改善」の「グラフの表示の状態」に「T126 実装済み(time・volt)」と書く。

## テスト
- `timeWindow`: 観測時間 5 s、center 2・div 1e-3 → 1.995〜2.005。center 0.001・div 1e-3 → 0〜0.01。center 4.999 → 4.99〜5。
- `zoomTime`: 観測時間 2 s の全体から +1 → div 0.1(10 × 0.2 = 2 は選べない)、中心は at。最大の div から −1 → 全体。1e-5 からさらに +1 → 変わらない。
- `panTime`: 窓の幅の半分ずつずれ、端で止まる。
- `voltRange`: div 0.5、値 2.3〜2.7 → 中心 2.5、0.5〜4.5。
- `formatDiv`: 1e-2 → 「10 ms/div」、5e-4 → 「500 µs/div」、0.2 → 「0.2 V/div」。

## 受け入れ基準
- [x] プレビューの実験室で観測時間 5 s、正弦 500 Hz と 1 Hz を混ぜた波(信号源の「混ざった波」)を測り、シークバーを 2 s にして「表示」→ 時間の [＋] を何回か押すと、2 s のまわりの 500 Hz の正弦波が見える(スクリーンショット)
- [x] [◀][▶] で窓が動き、再生すると窓がページ送りでついてくる
- [x] 電圧の [＋] で縦が細かくなり、「全体に戻す」で元に戻る
- [x] `npm run check` が成功する

## 対象外
- 指 2 本のピンチ操作
- 拡大した区間だけを細かく計算し直す(T129)
- ふつうの面の拡大(今の「判定区間を拡大」のまま)

## 実装メモ
- 「混ざった波」は実験室の信号源のシートで選べない(extra は保つだけ)。受け入れ基準はセーブの盤に `extra: { amplitude: 1, hz: 500 }`(本体 5 V・1 Hz)を入れてプレビューで確かめた。T124 の `envelope` の最後の列が t1 より後のステップを全部入れていた(窓の右端に縦線)のを直した。
- 部品: `labView.ts`(`zoomTime` ほか)、`graphGrid.ts`(目盛り。graph.ts から分けた)、`screens/labViewControls.ts`(「表示」・ホイール)、`GraphGeometry.win`・`yRange`、`MeasureController.geometry()`、`LabScope.follow`(`createLabScope(onChange, durationS)`)。
- 電圧の [＋] を自動から押すと「範囲 / 8 以上の最小の div」なので最初の 1 段は自動より広いことがある(12 V → 2 V/div = 16 V)。`voltRange` の中ほどは見えている全測定点で決まる(OUT2 が 0 V だと OUT1 の振れが切れる。隠せば OUT1 に合う)。
- ページ送りは `playing`・`paused` のときだけ(1 回目の終わりで窓を最後へ飛ばさない)。1 回目の掃引は全体のまま描き、終わってから拡大に戻る。キーの刻み・時刻の札の桁は全体の観測時間のまま。
- ポップアップの host は `.screen.play`(`position: relative` を足した)。狭い画面ではグラフの上(盤の上)に出て、再生の行に重なる。見出し行は「表示」が増えて測定値の欄が「OUT…」と切れやすい。
