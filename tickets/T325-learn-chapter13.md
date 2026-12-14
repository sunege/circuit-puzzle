# T325: 第 13 章「数学 2」を取り込む(単元の面 720〜747 をまとめて登録)

## 目的
管理者のセッションが置いた第 13 章のデータ(`src/learn/data/chapter13.json`)と、第 13〜15 章の単元の面 19 面(`lesson720.json`〜`lesson722.json`・`lesson730.json`〜`lesson737.json`・`lesson740.json`〜`lesson747.json`)を登録して、テストで中身の数値を固める。第 13 章の図は第 14・15 章の面(731・740)も使うので、**単元の面はこのチケットで全部登録する**。データの文・数値は変えない。

## 読むもの
- `docs/spec/3.67-learn-applied-2.md` の「6. 第 13〜15 章の中身」の冒頭と「第 13 章」だけ
- `src/learn/stages.ts`(import と `RAW`)、`src/learn/chapters.ts`(import と `allChapters` の配列)
- テストの書き方の手本: `src/learn/chapter12.test.ts` の先頭 60 行(`dataOf`・`tweakOf`・`near` などの助け)
- 数を決め打ちしている既存のテスト: `src/learn/learn.test.ts` の 20〜23 行(章の数・単元の面の数)、`src/learn/progress.test.ts` の 20 行あたり(最後の章)、`src/learn/symbol.test.ts` の 26〜29 行(symbol の図の数)、`src/ui/learnWavePlace.test.ts` の 56 行(全章の波形の図の印)

## 作るもの
- `stages.ts`: 19 面の JSON を import して `RAW` に足す(`lessonStages()` は id でそろえる)。
- `chapters.ts`: `chapter13` を import して `allChapters` の配列の最後に足す。
- 既存のテストを今のデータに合わせる: 章の数 12 → 13、単元の面の数 106 → 125、「全部修了 → 最後の章」は 13、symbol の図 18 → 19。
- `learnWavePlace.test.ts` の「全部の波形の図で、印の文字が図に収まり重ならない」に時間の上限 30000 ms を渡す(図が増えて、ほかのテストと並んで走ると 5 秒を超える。単独では 3 秒弱)。題の「第 2 章の」は「全章の」に直す。
- 新規 `src/learn/chapter13.test.ts`(下の「テスト」)。

## テスト(`chapter13.test.ts`)
数値は計画で測った実測(図のデータ `waveFigureData`・`tweakWaveData`)。許す差は書いたとおり。
- 章: `applied` が true、`worlds` が空。単元の id は `c13-sin, c13-phase, c13-trig, c13-complex, c13-euler, c13-imp, c13-lpf, c13-db`、カードの数は `[8, 8, 8, 10, 8, 9, 9, 8]`。どの単元も `stages` は空。`prereq` は c13-sin = [c11-rules]、c13-phase = [c13-sin, c11-integ]、c13-trig = [c13-sin]、c13-complex = [c13-trig]、c13-euler = [c13-complex, c11-exp]、c13-imp = [c13-euler, c13-phase]、c13-lpf = [c13-imp]、c13-db = [c13-lpf]。`lessonNo('c13-db')` は `'13-8'`。
- 単元の面 19 面(720〜722・730〜737・740〜747)がすべて、想定解を `evaluateBoard` して issues・焼け(`burned`)・熱い(`hot`)なし。
- 図の種類: 第 13 章に phasor・plot・bode の図がそれぞれ 1 枚以上ある(phasor は 22 枚、bode は 6 枚)。
- 数値:
  - 720(電流): 最大 158.8 mA(±2%)、最小は −3 mA より大きい。0.25 秒で 79.8 mA(±3%)。
  - 721: 「C の電圧」の最大 4.228 V(±2%)、「電流」の最大 2.656 mA(±2%)。1.25 秒で「入力」4.999 V・「C の電圧」3.581 V(±2%)。
  - 722: 13-7 の「動かす」(0.5 Hz・1.59 Hz・5 Hz)で OUT の最大 4.768・3.527・1.504 V(±2%)。

## 受け入れ基準
- `npm run check` が通る
- プレビュー(`dev`)で要点だけ: 「学ぶ」の一覧に第 13 章(応用編)。13-1 の 1 枚目(フェーザ図の `proj`)、13-3 の 4 枚目あたりの 2 つの式が重なる関数のグラフ、13-7 の「動かす」、13-8 のボード線図(測った点の丸)。スクショはスマホ幅で 1 枚まで
- `docs/arch/ui-learn.md` の「状態・画面」の章の一覧に第 13 章(応用編・数学 2。`worlds: []`・単元の面 720〜722。第 14・15 章の面 730〜747 もここで登録)を書き足す

## 対象外
第 14・15 章の登録(T326・T327)。データの文・数値の手直し(気になる所は実装メモへ)。

## 実装メモ
- 単元の面 19 面(720〜722・730〜737・740〜747)と `chapter13.json` を登録。既存テストの数(章 13・単元の面 125・symbol の図 19・最後の章 13)を更新し、`learnWavePlace.test.ts` に 30000 ms を渡した。全部修了のテストは `ids(12)` も足した(12 章まで修了で 13 章が現在の章になるため)。
- `chapter13.test.ts` の図の枚数は、カード本体の `figure` だけを数える(選択肢・答えの図を含めると phasor が 25 になる。チケットの 22 はカード本体の数)。
- 19 面の想定解は、issues・焼け・熱いのすべてなしで通った(第 12 章の 711 のような焼けの例外は不要)。
- 気づいた点(データは変えていない): スマホ幅で 13-8 の 2 枚目「掛け算が足し算に」の式(`10×2=20 倍 ↔ 20+6=…`)が箱からはみ出して横スクロールになる。13-1 の 1 枚目の本文「単位円(、unit circle)」は、`unit circle` の前の読点が余分に見える。
