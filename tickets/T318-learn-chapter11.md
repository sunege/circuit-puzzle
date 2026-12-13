# T318: 第 11 章「数学 1」を取り込む(単元の面 700〜703)

## 目的
管理者のセッションが置いた第 11 章のデータ(`src/learn/data/chapter11.json`・`lesson700.json`〜`lesson703.json`)を登録して、テストで中身の数値を固める。データの文・数値は変えない。

## 読むもの
- `docs/spec/3.66-learn-applied.md` の「4. 第 11 章と第 12 章の中身」の「第 11 章」だけ
- `src/learn/stages.ts`(import と `RAW`)、`src/learn/chapters.ts`(import と `allChapters` の配列)
- テストの書き方の手本: `src/learn/chapter9.test.ts` の先頭 60 行(`waveFigs`・`dataOf`・`at`・`range` などの助け)
- 数を決め打ちしている既存のテスト: `src/learn/learn.test.ts` の 20 行あたり(章の数)、`src/learn/chapter10.test.ts` の 63 行あたり(`nextLessonId('c10-adder')`)、`src/learn/progress.test.ts` の 20 行あたり(最後の章)

## 作るもの
- `stages.ts`: `lesson700`〜`lesson703` を import して `RAW` の先頭に足す(`lessonStages()` は id でそろえる)。
- `chapters.ts`: `chapter11` を import して `allChapters` の配列の最後に足す。
- 既存のテストを今のデータに合わせる: 章の数 10 → 11。`nextLessonId('c10-adder')` は `'c11-deriv'`(基本の最後の「次の単元」は応用編へつながる。仕組みは変えない)。`progress.test.ts` の「全部修了 → 最後の章」は 11。
- 新規 `src/learn/chapter11.test.ts`(下の「テスト」)。

## テスト(`chapter11.test.ts`)
数値は計画で測った実測。許す差は書いたとおり(`toBeCloseTo` か相対誤差)。
- 章: `applied` が true、`worlds` が空。単元の id は `c11-deriv, c11-rules, c11-integ, c11-ftc, c11-exp, c11-ode, c11-osc`、カードの数は `[8, 11, 7, 7, 8, 7, 8]`。`prereq` は c11-rules = [c11-deriv]、c11-integ = [c11-deriv]、c11-ftc = [c11-deriv, c11-integ]、c11-exp = [c11-rules]、c11-ode = [c11-ftc, c11-exp]、c11-osc = [c11-rules, c11-ode]。どの単元も `stages` は空。`lessonNo('c11-osc')` は `'11-7'`。
- 単元の面がすべて issues なしで解ける(700〜703 の想定解を `evaluateBoard`)。
- 数値(図のデータ `waveFigureData` と `waveSlope`・`waveArea`):
  - 812 の OUT の傾き: 1 秒で 3.03 V/s(±2%)、0.51 秒で 4.94 V/s(±2%)。電流は 1 秒で 0.303 mA(±2%)。電流の面積 0〜3 秒で 0.461 mC(±2%)。
  - 700: 電圧の傾き 0.1 秒で 20 V/s(±1%)。電流の最大 2.00 mA・最小 −2.00 mA(±1%)。
  - 701: 電流の最大 3.14 mA(±2%)。「周波数を変える」の 4 Hz(`tweakWaveData`)で電流の最大 12.6 mA(±2%)。
  - 702: 電流の最大 49.8 mA(±3%)、最小は −1 mA より大きい(0 から始まる三角)。電流の傾き 0.25 秒で 0.097 A/s(±5%)。電圧の面積 0〜0.5 秒で 0.492 V·s(±2%)。
  - 703(`fromS` 0.45): OUT は 0.5 秒と 0.7 秒が山(4.9 V より大きい)、0.6 秒が谷(−4.9 V より小さい)。電流の最大の大きさ 15.7 mA(±3%)。
  - 814: OUT は 2 秒で 4.32 V、3 秒で 1.59 V(±2%)。
  - 843: OUT は 1 秒で ±1 V の内側(減衰)。

## 受け入れ基準
- `npm run check` が通る
- プレビュー(`dev`)で要点だけ: 「学ぶ」の一覧に見出し「応用編」と第 11 章、11-2 の行に「前提: 11-1」。11-1 の 3 枚目(分数と lim の式・接線の図)、11-3 の 1 枚目(面積の図)、11-2 の 1 枚目の上の「先に読むとわかりやすい単元」の箱。スクショはスマホ幅で 1 枚まで
- `docs/arch/ui-learn.md` の「状態・画面」の章の一覧に第 11 章(応用編・数学。単元の面 700〜703)を書き足す

## 対象外
第 12 章(T319)。データの文・数値の手直し(気になる所は実装メモへ)。

## 実装メモ

- `stages.ts`・`chapters.ts` に登録し、`chapter11.test.ts` の実測はすべて許す差の内側。データの文・数値は変えていない。
- チケットにない直し: `learn.test.ts` の単元の面の数 94 → 98。
- 画面はスマホ幅で確認(一覧の見出し・前提の行、11-1 の 3 枚目の式と接線、11-3 の 1 枚目の面積、11-2 の箱)。ヒントの「応用」の札は第 11 章が面に対応しないので未確認(T319 の第 12 章で見える)。
