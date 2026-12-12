# T306: タイミングチャートにオシロのピンの段

## 目的
論理の判定の面でもオシロを使えるようにし、ピンの点の電圧を CH1・CH2 の段としてタイミングチャートに足す。途中の信号を追えるようにする。仕様は `docs/spec/3.63-timing-chart.md` の「オシロのピン(途中の信号)」。

## 読むもの
- `docs/spec/3.63-timing-chart.md`(上の節と「タイミングチャートの形」)
- `tickets/T305-timing-chart.md` の実装メモ
- `docs/arch/ui-tools.md` の「8.10b オシロ(T257)」
- `docs/arch/ui-graph.md` の T305 で足した段落
- `src/ui/puzzleView.ts`(`canScope`)・`src/ui/timingModel.ts`・`src/ui/graphTiming.ts`・`src/ui/graphScope.ts`(`ScopeLine`・`scopeTraces`)

## 作るもの
- `canScope(stage)` を、論理の判定のパズルの面(`lab`・`lesson` を除く)でも true にする。盤の道具の行の「オシロ」・ピン・「ピンを外す」・出力の前でも線を出す、はすべて今のまま使う。波形のときは今のオシロと同じく線を重ねる(何もしなくてよいはず。確かめる)
- タイミングのとき: `GraphInput.scopeLines` の、線が取れて隠していないチャンネルを、入力と出力の間に CH1 → CH2 の順で段にする(T305 の `timingLanes` の `extra` の口)。名前は「CH1」「CH2」、色は `--scope-1`・`--scope-2`、数字は入力と同じ読み方(`logicBit`、決まらないと黄の「?」)。`faded` のチャンネルは線と数字を薄く
- 出力の前にピンを立てたとき(`early()`): 入力・出力は期待だけのまま、ピンの段だけ線と数字を出す
- 段が増えて高さが足りなくなったら T305 の広げ方に従う(7 段で 204 px)
- `docs/arch/ui-tools.md` の 8.10b と `docs/arch/ui-graph.md` を更新する

## テスト
- `canScope`: 論理の面(id 60・68・71)で true、面 65(waveform)は今までどおり、論理の判定の単元の面(`{ ...getStage(68), lesson: true }` でよい)は false
- `timingLanes` に面 68 の想定解の評価と、最初の NAND の出力の点 (9, 5) の `ScopeLine` を 1 本渡すと、段が A・B・CH1・OUT の順になり、CH1 の数字が 0・1・1・1 になる(試作で確かめた値)。隠したチャンネルは段にならない
- 描画: ピン 2 本の面 71 で段が 7 つ

## 受け入れ基準
- [ ] 上のテストが通る
- [ ] プレビューのスマホ幅(375 px)で、画面のステージ 65(id 68)の想定解にピンを 2 本立てると、出力の前でも CH1・CH2 の段と数字が出る。出力のあとは全部の段がそろう。ピンを外すと段が消える。「波形」ではオシロの線が重なる。7 段(画面のステージ 68 = id 71)で段が 22 px 以上ある。スクショは 1 枚まで
- [ ] `npm run check` が成功し、触ったファイルが 400 行以下

## 対象外
- ピンを 3 本以上にする・ピンに名前を付ける
- 判定・星にピンを使うこと

## 実装メモ
