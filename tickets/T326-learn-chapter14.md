# T326: 第 14 章「オーディオアンプ」を取り込む(ワールド 10)

## 目的
管理者のセッションが置いた第 14 章のデータ(`src/learn/data/chapter14.json`)を登録して、テストで中身の数値を固める。単元の面 730〜737 は T325 で登録済み。あわせて、波形の図の縦の目盛りに 0 が「6.94e-18 V」と出る不具合を直す。データの文・数値は変えない。

## 読むもの
- `docs/spec/3.67-learn-applied-2.md` の「6. 第 13〜15 章の中身」の「第 14 章」と「中身を書いて決めたこと」だけ
- `src/learn/chapters.ts`(import と `allChapters` の配列)
- テストの手本: `src/learn/chapter13.test.ts`(T325)
- `src/ui/graphAxis.ts` の `niceTicks`(17 行まで)とそのテスト
- 数を決め打ちしている既存のテスト: `learn.test.ts`(章の数)、`progress.test.ts`(最後の章)、`symbol.test.ts`(symbol の図の数)、`src/ui/screens/stageSelect.test.ts` の 30 行あたり(「学ぶ」が出るワールド)

## 作るもの
- `chapters.ts`: `chapter14` を import して `allChapters` の配列の最後に足す。
- 既存のテストを今のデータに合わせる: 章の数 13 → 14、「全部修了 → 最後の章」は 14、symbol の図 19 → 23、「学ぶ」が出るワールドに 10(題の「1〜9」も直す)。
- `niceTicks`: 目盛りの値を `first + i * step` で作り、絶対値が `step` の 1e-6 倍より小さい値は 0 にする(いまは足し算をくり返すので、`niceTicks(-0.06, 0.06, 5)` の 4 つ目が 6.938893904e-18 になる)。テスト: `niceTicks(-0.06, 0.06, 5)` が `[-0.06, -0.04, -0.02, 0, 0.02, 0.04, 0.06]` で、0 は `Object.is(v, 0)` か `toBe(0)`。
- 新規 `src/learn/chapter14.test.ts`(下の「テスト」)。

## テスト(`chapter14.test.ts`)
数値は計画で測った実測。図は JSON のカードの図をそのまま使う(「N 枚目」は 1 から数えたカードの番号。助けに `figOf(lessonId, n)` を作る)。許す差は書いたとおり。
- 章: `applied` が true、`worlds` は `[10]`、`chaptersForWorld(10)` は第 14 章。単元の id は `c14-power, c14-opamp, c14-feedback, c14-follower, c14-crossover, c14-efficiency, c14-volume, c14-diff`、カードの数は `[7, 7, 7, 7, 6, 8, 7, 8]`。`stages` は順に [80]・[81]・[81, 83]・[82]・[83]・[]・[84]・[85]。`prereq` は c14-power = [c12-rms, c13-db]、c14-opamp はなし、c14-feedback = [c14-opamp, c11-rules]、c14-follower = [c14-opamp]、c14-crossover = [c14-feedback, c14-follower]、c14-efficiency = [c14-follower, c12-bridge]、c14-volume = [c13-db, c14-opamp]、c14-diff = [c14-opamp]。`lessonNo('c14-diff')` は `'14-8'`。
- 数値(最大・最小・平均は図のデータの全点から):
  - c14-opamp の 3 枚目(731): 「入力」と「− 入力」の最大 0.05 V(±1%)。5 枚目: OUT の最大 1.05 V(±1%)。6 枚目の「動かす」: OUT の最大 0.100・0.285・1.05 V(±2%)。
  - c14-follower の 4 枚目(732): OUT の最大 1.032 V(±2%)。5 枚目(ベースの抵抗 10 kΩ): OUT の最大 0.6194 V(±2%)。
  - c14-crossover の 1 枚目(734): OUT の最大 0.3455 V(±2%)。4 枚目(733): 「OP 出力」の最大 1.763 V(±2%)、OUT の最大 1.05 V(±1%)。2.1 ms で OUT 0.324 V(±5%)・「OP 出力」1.028 V(±3%)。
  - c14-efficiency の 1 枚目(735): 「電池の電流」の最大 0.13 A(±2%)、平均 40.89 mA(±2%)。2 枚目の面積の印(1〜3 ms)の `waveArea` が 8.204e-5 C(±3%)。6 枚目: 最大 0.3811 A・平均 0.1199 A(±2%)。
  - c14-volume の 3 枚目の「動かす」(736): OUT の最大 0.2098・0.6297・2.099 V(±2%)。
  - c14-diff の 1 枚目(737): 「混ざった波」の最大 0.5438 V・「ハム」の最大 0.5 V(±1%)。6 枚目の「動かす」: OUT の最大 0.9995・1.047・1.403 V(±2%)。

## 受け入れ基準
- `npm run check` が通る
- プレビュー(`dev`)で要点だけ: ワールド 10 の見出しの「学ぶ」で第 14 章が開く。14-2 の 3 枚目(「入力」と「− 入力」が重なる図。縦の目盛りに 0 が「0」と出る)、14-5 の 4 枚目(OUT と OP 出力)、14-8 の「動かす」。ステージ 78(id 81)のヒントのシートに 14-2・14-3 が「応用」の札つきで出る。スクショはスマホ幅で 1 枚まで
- `docs/arch/ui-learn.md` の「状態・画面」の章の一覧に第 14 章(応用編・ワールド 10。単元の面 730〜737)を書き足す

## 対象外
第 15 章(T327)。データの文・数値の手直し(気になる所は実装メモへ)。

## 実装メモ
