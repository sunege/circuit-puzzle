# T98: 実験室の XY 表示

## 目的
測定点 2 つを縦と横にとって描き、位相のずれ(リサージュ図形)や入出力の関係(ヒステリシス)を見られるようにする。

## 読むもの
- `docs/architecture.md` の 8.5(グラフ)・8.14(測定点の色・凡例)・10「第 5 回の改善」の「再生」・10「第 6 回の拡張」
- `src/ui/graph.ts`・`src/ui/graphRange.ts`・`src/ui/graphLegend.ts`・`src/ui/graphCursor.ts`、`src/ui/screens/playbackController.ts`(再生の時刻の通知)

## 作るもの
- **点の列**(純粋。`src/ui/xyPath.ts`): `xyPath(x: Float64Array, y: Float64Array, maxPoints = 1000): { points: [number, number][]; xRange: [number, number]; yRange: [number, number] }`(等間隔に間引く。範囲は少し余白を足し、幅 0 なら ±0.5 V に広げる)。
- **切り替え**: 実験室で測定点が 2 つ以上あるとき、グラフの凡例の行に「XY」のトグル(`aria-pressed`)。オンのとき、グラフを「横 = 1 つ目の測定点、縦 = 2 つ目」の折れ線に描き替える(軸の名前は測定点の名前と単位)。試し表示の線は XY でも同じ色の点線。オフで元に戻る。
- **再生**: XY のとき、再生の時刻 t の点に丸を出す(`graphCursor` の丸と同じ見た目)。グラフをなぞって時刻を動かす操作は、XY では無効でよい。
- トグルの状態は実験室の間だけ覚えればよい(セーブしない)。
- architecture.md の 8.14 を書き換え、10 の T98 を「実装済み」にする。

## テスト
- `xyPath`: 正弦波とその 90° ずれで、点が円になる(x² + y² ≈ 1 を 5% 以内)。間引きの数。幅 0 の範囲。

## 受け入れ基準
- [ ] プレビューの実験室で、信号源 → 抵抗 → コンデンサの回路の入力と出力を XY にすると、楕円が描ける
- [ ] 再生で丸が楕円の上を動く
- [ ] 測定点が 1 つのときはトグルが出ない
- [ ] `npm run check` が成功する

## 対象外
- ふつうの面の XY

## 実装メモ
- `renderXyGraph`(`ui/graphXy.ts`)を `renderGraph` の代わりに measureController の `draw` で切り替える(graph.ts を太らせないため)。`GraphGeometry.xy` を足し、graphCursor・playbackController(`timeAtX`)が見る。
- トグルは `screens/xyToggle.ts`(`.graph-zoom` と同じ CSS + `.graph-xy[hidden]`)。凡例は XY では出さない。縦軸の名前は回転した文字。
- プレビューで RC(正弦 0〜5 V・1 kHz)の OUT1×OUT2 が楕円になり、再生の丸が動くのを確認。xyPath のテスト 3 件(合計 1017)。
- play.ts は 400 行ちょうど、measureController.ts は 399 行(足すなら分ける)。
