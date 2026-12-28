# T386: オシロの CH ごとの縦軸

## 目的
オシロの線を「OUT と同じ軸」と「CH ごとの縦軸」で切り替えられるようにする。CH ごとの縦軸は目盛りの大きさと上下の位置を持ち、mV の信号と V の信号を 1 つのグラフに並べられる(実験室の波形のグラフだけ)。

## 読むもの
- `docs/spec/3.76-lab-scope-timing.md` の「2. CH ごとの縦軸」
- `docs/spec/3.76-proto/proto.patch` の `scopeScale.ts`・`graph.ts`・`graphScope.ts`・`labViewControls.ts` の分
- `docs/arch/ui-lab-sound.md` の「グラフの測定点・表示」の「拡大」
- `src/ui/labView.ts`・`screens/labViewControls.ts`・`screens/measureViewKey.ts`・`graphLeftRange.ts`

## 作るもの
- `src/ui/scopeScale.ts`(純粋): 目盛りと位置 `ChScale { div; pos }`、8 目盛りの範囲 `gridRange`、線に合わせる・拡大縮小・上下の移動・0〜1 の高さへの写像。テストは仕様の表の 6 行と、±20 mV の線、端の目盛り(1 mV・5 V)でそれ以上動かないこと
- `LabGraphView.chAxis: 'out' | 'own'`(初めは `'out'`)と `LabGraphView.ch`(`[ChScale | null, ChScale | null]`。null = 自動。`'out'` の間も保つ)。どちらも `labViewKey` に入れる。「全体に戻す」とピンを外したときに `ch` を null(`chAxis` は変えない)
- 「表示」の `オシロ [OUT と同じ][CH ごと]` の行(`aria-pressed`。波形のときだけ、ピンがあるとき)と、「CH ごと」の間だけの CH の行(立っている CH だけ)
- グラフ: CH の線と演出の線(`scopePaths`)、OUT の軸の 8 目盛りの格子、凡例の目盛りの大きさ、0 V の印
- `graph.ts` は 386 行なので、足す分は `graphScope.ts` か新しいファイルに置く(400 行を超えない)
- 文書: `docs/arch/ui-lab-sound.md` の「表示の状態」「拡大」、`docs/arch/ui-tools.md` の 8.10b

## 受け入れ基準
- [x] `npm run check` が通る
- [x] プレビューの回路例「2 段増幅回路」(id 54 = ステージ 68)で、入力(±20 mV)を CH1、1 段目のコレクタを CH2 に立てて「CH ごと」を押すと、10 mV/div と 1 V/div になり、OUT1 の軸が −4〜12 V になる(試作の値)
- [x] CH1 を 20 mV/div にして「OUT と同じ」に変えると、線も軸も「CH ごと」を押す前と同じになる。「CH ごと」に戻すと 20 mV/div のまま
- [x] 自動の間は、部品の値を変えて振れが大きくなっても線が枠に収まる
- [x] 時間を拡大していないとき、「出力」の演出の前後で CH の線の位置が変わらない
- [x] 電流計のある回路で、右の mA の軸の 0 が左の 0 V とそろったまま
- [x] 「OUT と同じ」のとき、グラフが T385 と同じ
- [x] 375×553 px で、ピン 2 本・「CH ごと」のポップアップがはみ出さず、グラフが隠れない

## 対象外
- パズルの面、CH1 と CH2 で別々の切り替え、AC 結合・トリガ、CH の電圧の水平カーソル、0 V の印のドラッグ

## 実装メモ

- `channelScales`(graphScope)と `gridRange`・`fitScale`(scopeScale)に分け、行は `screens/labChControls.ts`。↑↓ の上限は試作の ±20 をやめた(直流の上の小さな波は pos が −100 になる)。
- 「CH ごと」で右の mA が負を持ち左が 0 始まりになるときは、目盛りを 1 段広げて 0 をそろえる(仕様にない端の扱い)。
- 375×553 px のポップアップは試作と同じ高さ(下端 371 px)で、凡例の行に数 px かかる(線の枠は隠れない)。音響モードの「CH ごと」は画面で未確認。
