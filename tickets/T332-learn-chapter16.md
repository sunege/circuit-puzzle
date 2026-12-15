# T332: 第 16 章「数学 3: フーリエとラプラス」を取り込む(単元の面 750〜777 をまとめて登録)

## 目的
管理者のセッションが置いた第 16 章のデータ(`src/learn/data/chapter16.json`)と、第 16〜18 章の単元の面 17 面(`lesson750.json`〜`lesson752.json`・`lesson760.json`〜`lesson765.json`・`lesson770.json`〜`lesson777.json`)を登録して、テストで中身の数値を固める。第 16 章の図は第 17 章の面(763)も使い、第 17 章は 750 を使うので、**単元の面はこのチケットで全部登録する**。データの文・数値は変えない。

## 読むもの
- `docs/spec/3.68-learn-applied-3.md` の「5. 第 16〜18 章の中身」の冒頭と「第 16 章」だけ
- `src/learn/stages.ts`(import と `RAW`)、`src/learn/chapters.ts`(import と `allChapters` の配列)
- テストの手本: `src/learn/chapter15.test.ts` の先頭 60 行(`figOf`・`tweakOf`・`near` などの助け)
- 図のデータの関数: `src/learn/spectrum.ts` の `spectrumFigureData`、`src/learn/response.ts` の `responseSamples`、`src/learn/poles.ts` の `polesLabel`(シグネチャだけ)
- 数を決め打ちしている既存のテスト: `src/learn/learn.test.ts` の 20〜23 行(章の数・単元の面の数)、`src/learn/progress.test.ts` の 18〜22 行(最後の章)、`src/learn/symbol.test.ts` の 26〜29 行(symbol の図の数)

## 作るもの
- `stages.ts`: 17 面の JSON を import して `RAW` に足す。
- `chapters.ts`: `chapter16` を import して `allChapters` の配列の最後に足す。
- 既存のテストを今のデータに合わせる: 章の数 15 → 16、単元の面の数 125 → 142、「全部修了 → 最後の章」は 16(`ids(15)` も足す)、symbol の図 23 → 24。
- 新規 `src/learn/chapter16.test.ts`(下の「テスト」)。

## テスト(`chapter16.test.ts`)
数値は計画で測った実測。図は JSON のカードの図をそのまま使う(「N 枚目」は 1 から数えたカードの番号)。許す差は書いたとおり。
- 章: `applied` が true、`worlds` が空。単元の id は `c16-fourier, c16-spectrum, c16-laplace, c16-sdomain, c16-tf, c16-poles, c16-step, c16-q`、カードの数は `[8, 7, 8, 8, 7, 7, 7, 8]`。どの単元も `stages` は空。`prereq` は c16-fourier = [c13-trig]、c16-spectrum = [c16-fourier]、c16-laplace = [c13-euler, c11-exp]、c16-sdomain = [c16-laplace, c11-ode]、c16-tf = [c16-sdomain, c13-lpf]、c16-poles = [c16-tf]、c16-step = [c16-poles]、c16-q = [c16-step, c11-osc]。`lessonNo('c16-q')` は `'16-8'`。
- 単元の面 17 面(750〜752・760〜765・770〜777)がすべて、想定解を `evaluateBoard` して issues・焼け(`burned`)・熱い(`hot`)なし。
- 図の種類(カード本体の `figure` だけを数える): poles 8 枚、response 5 枚、spectrum 3 枚。
- 数値:
  - c16-spectrum の 1 枚目(750 の方形波、`spectrumFigureData` の `amps`): 1・3・5・7・9 倍が 6.366・2.122・1.274・0.9099・0.7079 V(±2%)、偶数倍は 0.01 未満。2 枚目(三角波): 4.053・0.4504・0.1622・0.0828・0.0501 V(±3%)。
  - c16-sdomain の 6 枚目(751): 「ローパス」の 1 ms の値(`sampleAt`)0.6339 V、7 枚目: 2 ms で 0.8646 V(±2%)。
  - c16-step の 1 枚目と 3 枚目の応答の図: どの `points` も、同じ時刻の線の値(`responseSamples` か `responseData` の線を補間)との差が 0.01 以内(1 枚目 0.5 ms の丸 0.3979・線 0.3935 など)。
  - c16-q の 5 枚目の「動かす」(752): OUT の最大が 1.716・1.16・1.0 V(±2%)。
  - 極の読み上げ(`polesLabel`): c16-q の 4 枚目に「−100 ± j995」「−500 ± j866」「−1k(2 つ重なり)」が含まれる(c16-poles の 7 枚目の極の図は答えの側にあり、カード本体は回路の図)。

## 受け入れ基準
- `npm run check` が通る
- プレビュー(`dev`)で要点だけ: 「学ぶ」の一覧に第 16 章(応用編)。16-2 の 1 枚目(スペクトルの図。塗った棒と枠の棒)、16-7 の 1 枚目(応答の図に測った点の丸)、16-8 の 4 枚目(極の図。円の上に 3 組)と 5 枚目の「動かす」。スクショはスマホ幅で 1 枚まで
- `docs/arch/ui-learn.md` の「状態・画面」の章の一覧に第 16 章(応用編・数学 3。`worlds: []`・単元の面 750〜752。第 17・18 章の面 760〜765・770〜777 もここで登録)を書き足す

## 対象外
第 17・18 章の登録(T333・T334)。データの文・数値の手直し(気になる所は実装メモへ)。

## 実装メモ

- 17 面と `chapter16` を登録し、決め打ちの数を 16 章・142 面・symbol 24 枚にした。データの文と数値は変えていない。
- 数値はすべてチケットの許す差の内側。`npm run check` は 3216 件成功。プレビュー(スマホ幅)で 16-2・16-7・16-8 の図と「動かす」を確認、コンソールのエラーなし。
- 第 17・18 章の登録(T333・T334)で足すのは章の JSON とテストだけ(単元の面は登録済み。面の数の決め打ちはもう変わらない)。
