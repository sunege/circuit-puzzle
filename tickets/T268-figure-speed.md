# T268: 単元の回路の図を速く作る(値の文字の置き場を使い回す)

「学ぶ」で、込み入った回路の図のカードに進むと 1 秒ほど止まる(2026-12-09 の要望。9-5・9-7 など)。

## 原因(実測。PC のプレビュー)

- 止まっているのは図の札・吹き出しの置き場探し(`circuitFigureEl` → `placeNotes` → `placeOne` → `placeCalloutScored`)。シミュレーションは関係ない(9-5 の図はどれも数値を重ねない)。
- `placeCalloutScored`(`src/ui/board/labels.ts`)は、呼ばれるたびに `obstaclesOf` と `layoutAnnotations`(盤じゅうの値の文字の置き場。9-5 の盤で 1 回 約 2 ms)を作り直している。
- `placeOne` は候補(ピンのずらし 約 120 か所 × 広げた範囲)ごとに呼び、`settleFont` が文字の大きさごとに置き直し、詰めた置き場所でもう一度試すので、1 枚の図で数百〜千数百回呼ばれる。
- 全 175 枚の図の作る時間(ms): 9-5#3 3604・9-8#7 3580・9-5#4 2565・9-7#3 1937・9-5#2 1811・9-5#1 1695・9-8#4 1134・9-8#1 1044・9-4#3 853・8-3#2 838・8-3#1 798・10-7#5 781。300 ms を超えるのが 16 枚。

## 読むもの

- `src/ui/board/labels.ts`(`obstaclesOf`・`layoutAnnotations`・`placeCalloutScored`)
- `src/ui/learnCircuitPlace.ts`(`scaledLabelRects`・`placeOne`・`placeNotes`)
- 呼ぶ所: `src/ui/board/currentLabels.ts`、`src/ui/board/geometry.ts`、`src/ui/board/render.ts`

## 作るもの

1. `labels.ts` に、盤・印・枠から決まる「値の文字の置き場」と「`placeCalloutScored` の動かない障害物(配線・端子・値の文字・鍵の印)」を覚えておく仕組みを作る。
   - キーは盤(`BoardState`)と印の配列のオブジェクトそのもの(`WeakMap`)と、枠(`bounds`)の値(数を並べた文字列など)。盤は作り直して更新する決まりなので、同じオブジェクトなら中身も同じとみなしてよい。書き換えて使う所がないか確かめ、あればチケットの実装メモに書いて止める。
   - `names` を渡す `layoutAnnotations`(render.ts)は今のまま(覚えない)。
   - 覚えたものを呼んだ側が書き換えないようにする: 障害物の配列は、`taken`・`visible` の帯を足す前に写す。`Map` は `ReadonlyMap` として返す。
2. `placeCalloutScored` は、覚えた障害物を写して `taken`・`visible` を足す。返す値は今とまったく同じにする。
3. `learnCircuitPlace.ts` の `scaledLabelRects` も、同じ覚えた置き場(`layoutAnnotations` の結果)を使う。
4. 外から使う関数の形(引数・返す値)は変えない。中の関数を足したら、外から使うものだけ `docs/arch/` の該当する節(盤の描画の節)に 1 行書く。

## 受け入れ基準

- 図の出来上がり(SVG)が今とまったく同じ。管理者がプレビューで、全 175 枚の図の outerHTML のハッシュを直す前と比べる(サブエージェントはしなくてよい)。
- 9-5#3 の図が 100 ms 以下で作れる(PC のプレビュー。管理者が測る)。
- テスト(`labels.test.ts` などに足す):
  - 同じ盤・印・枠で `placeCalloutScored` を、`taken` を変えて続けて呼んでも、毎回作り直したとき(覚えを使わずに同じ計算をしたもの、または 1 回目の結果)と同じ答えになる。`taken` が次の呼び出しに残らない。
  - 中身の違う盤(部品を 1 個動かした新しい盤)では、新しい置き場で答える。
- `npm run check` が通る。

## 対象外

- 置き場探しの考え方(候補の並び・点数・範囲)は変えない。図の見た目が変わる変更はしない。
- 遊ぶ画面の描画(`render.ts`)の速さ。
- 図を前もって作っておく(先読み)仕組み。

## 実装メモ
- 覚え: `labels.ts` の `WeakMap<盤, WeakMap<印の配列, Map<枠の文字列, {layout, fixed}>>>`。枠なしは '-'。`sharedAnnotations`(names なしの layoutAnnotations を覚えたもの、ReadonlyMap)を足し、`scaledLabelRects` もこれを使う。`layoutAnnotations` 自体は覚えない(render.ts・geometry.ts は今のまま)。
- 盤・印を書き換えて使う所は見つからなかった(`model.ts`・`save.ts` の代入は作る途中の新しい部品だけ)。
- テストは `labels.test.ts` に 3 件(taken を変えて呼ぶ・作り直した盤と同じ・部品を動かした新しい盤)。図の SVG ハッシュ比較と 9-5#3 の速さは管理者が測る。
