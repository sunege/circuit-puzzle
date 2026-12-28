# T376: 真理値表の同じ行と、点線のずれを直す(id 62・66・69・132 = ステージ 73・77・83・84)

## 目的
id 62・66 の真理値表に同じ入力の行が 2 回ずつあるのをなくし、タイミングチャートの点線を入力の変わる時刻に合わせる。

## 読むもの
- `docs/spec/3.75-basics-and-ics.md` の「面」の表の下の説明(62・66・69)と「タイミングチャートの区間」
- `docs/spec/3.75-proto/proto.patch` の `src/ui/timingModel.ts` の分(粗い試作。`inputEdges` と `timingBands`)
- `src/ui/timingModel.ts`・`timingModel.test.ts`

## 作るもの
- `docs/spec/3.75-stages/` の `stage62.json`・`stage66.json`・`stage69.json` を `src/stages/data/` へ上書きし、写した 3 つをそのフォルダから消す
- `timingBands` を仕様の決まりにする。テスト: id 132 は 0・0.4・0.8・1・1.2・1.6・2・2.4・2.8・3・3.2・3.6 秒で区切る。ほかの論理の面は等分のまま。どの面も各行の `atS` が自分の区間に入る。変わる時刻の数が行数と合わない面(テスト用に作る)は等分に戻る
- 期待値を直すテスト(試作で落ちたもの): `cmosStages.test.ts`(66 の行と、FET を抜いたときの電圧の行)、`logicStages.test.ts`(62)、`gateStages.test.ts`(69 のスイッチの時刻)、`timingModel.test.ts`(等分の確認)
- 文書: `docs/arch/ui-graph.md` の `timingBands` の説明、`docs/spec/3.63-timing-chart.md` の「区間の帯」に「3.75 で変えた」の 1 行

## 受け入れ基準
- [x] `npm run check` が通る
- [x] プレビューで id 62・66 の真理値表が 2 行、タイミングチャートが 2 区間になる
- [x] プレビューで id 69・132 の点線が、入力の線の変わり目と重なる
- [x] id 62・66・69 の解説を開き、図と数値が今までどおり(読む時刻 0.25・1.25 秒、0.45〜1.95 秒が正しい行を指す)

## 対象外
- 盤・部品セット・ヒントの変更、id 132 の盤(T383)

## 実装メモ

- `inputEdges` は試作と違い export していない(使うのは `timingBands` だけ)。方形波の切り替わりは `hz·t + phase` が半整数になる時刻。
- 画面は別オリジン `http://[::1]:5173/?debug` で確かめた(手元のセーブに触れない)。解説のデータと `explain/world8.test.ts` は変えていない(読む時刻で読むので 2 行の表でもそのまま通る)。
