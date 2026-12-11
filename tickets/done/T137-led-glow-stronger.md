# T137: LED の光を強く

## 目的
ユーザーの報告:「シミュレーション中の回路に色をつけたことで、LED の光が見えづらい」。

原因の見当(Opus がコードを読んだ結果):
- 光の色 `--led-glow`(`#ff3b30`)が、電位の色の「高い」`--pot-high`(`#e5322d`)とほぼ同じ赤で、見分けにくい。
- 電位の色の層(`potentialLayer.ts` の topLayer)と電流の流れの層は、光の層より後から svg に足される。そのため、再生中は光の上にかぶる。

光を電位の色より上に描き、白に近い芯を足して、明るく見せます。

## 読むもの
- `docs/architecture.md` の LED の光(T46)の項と、10「第 8 回の改善」
- `src/ui/board/ledGlow.ts`(`renderLedGlows`)、`src/ui/screens/boardTime.ts`
- `src/ui/board/potentialLayer.ts`(topLayer を足すところ・`reattach`)、電流の流れの層(`flow` の reattach。measureController から辿る)
- `src/ui/styles/board.css`(`.led-glow`)、`src/ui/styles/base.css`(`--led-glow`)
- LED の記号(`src/ui/board/symbols.ts` の LED の三角)

## 作るもの
- **重なりの順**: 光の層 `.led-glow-layer` を、電位の色の層と電流の流れの層より上にする。
  - 光の層を描くとき、svg の最後の子として足す。電位の層・流れの層を(再び)足すときは、光の層があればその前に入れる(`insertBefore`)。
  - 煙(`.burn-smoke`)や選択・ドラッグの影など、操作の表示より上になるのは構わない(光は `pointer-events: none`)。ただし、試しの表示や吹き出し(テスター)を隠さないこと。プレビューで確かめる。
- **光の形**: 1 つの円を、2 重にする。
  - 外側のにじみ: 色 `--led-glow`、半径 `14 + 16·level`、不透明度 `0.35 + 0.55·level`、ぼかし `stdDeviation` 8。
  - 芯: 色 `--led-core`(ライト `#fff3c4`、ダーク `#fffbe8`)、半径 `4 + 5·level`、不透明度 `0.55 + 0.45·level`、ぼかし `stdDeviation` 2。
  - `data-led` は外側と芯の両方に付ける(T135 などで LED ごとに探すため)。
- **本体も光らせる**: 光っている LED は、記号の三角を `--led-glow` で塗る(`fill-opacity` = level)。
  - 光の層に、三角と同じ形の塗りを重ねてもよい。部品の要素にクラスを付けてもよい。
  - 焼けた LED(T135 の `.burned`)では塗らない。
- ダークの配色では、外側のにじみに `mix-blend-mode: screen` を付けてよい(プレビューで見て決める)。
- 明るさの計算(`ledBrightness`・`LED_FULL_AMPS` 20 mA)は変えない。

### 記録
- architecture.md の LED の光(T46)の項に、重なりの順・2 重の光・`--led-core`・本体の塗りを書き足す。10「第 8 回の改善」の T137 を「実装済み」にする。

## テスト
- 既存の `ledGlow.test.ts` が通ること。半径・不透明度を計算する関数を分けたなら、level 0.5 で外側の半径 22・不透明度 0.625、芯の半径 6.5・不透明度 0.775 を確かめる。

## 受け入れ基準(プレビューで確かめる)
- [x] 面 id 21(LED の初登場)か実験室で、電池 → 抵抗 → LED を組んで出力する。再生中(電位の色・電流の流れが出ている間)も、LED の光が電位の赤とはっきり見分けられる。ライトとダークの両方で確かめ、スクリーンショットを撮る
- [x] 再生を閉じたあとも光る(最後の 20% の平均)
- [x] 光がテスターの吹き出し・試しの表示・選択の枠を隠さない
- [x] 焼けた LED は光らず、塗られない(T135 と合わせて)
- [x] `npm run check` が成功する

## 対象外
- LED の色を選べるようにすること

## 実装メモ

(T137) 光の層を svg の最後の子にし、電位の topLayer は光の層の前に入れる(potentialLayer.insertTop)。外側のにじみ + 芯(`--led-core`)の 2 重、光る LED は `.led-glow-body` で三角を塗る(`LedGlow` に ox・oy・rot を追加)。`glowShape(level)` が半径・不透明度。LED_MIN_AMPS は保った。
