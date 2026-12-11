# T167: 問いの「答えたあとの図」

## 目的
ゲート 29 の確認で、7-4「オペアンプなしだと?」と 7-6「輪を切ると?」の図に**答えが見えている**(問いの先頭に出力の波形がある)と指摘された。問いの先頭には回路の図を出し、**正解を選んだあと**に出力の波形を出せるようにする。

## 読むもの
- `src/learn/types.ts`(choice のカード)・`src/learn/chapters.ts` の `card`(choice の検証)
- `src/ui/screens/learnCards.ts` の `choice`
- `src/learn/data/chapter7.json` の 2 枚(7-4「オペアンプなしだと?」・7-6「輪を切ると?」)
- 図を集めて調べるテスト: `src/learn/format.test.ts`・`figure.test.ts`・`wave.test.ts`、`src/ui/learnWavePlace.test.ts`
- `docs/architecture.md` の 10「第 16 回」

## 作るもの

### 型と検証
- choice のカードに `answerFigure?: LessonFigure` を足す(図の種類は今の 4 種類のどれでもよい)。検証は `figure` と同じ `figure(o.answerFigure, `${path}.answerFigure`)`。number のカードには足さない。
- 図を集めて調べるテスト(上の 4 つ)は、`answerFigure` も集めて同じように調べる(波形の図なら計算できる・置き場所が収まる、など)。

### 画面(`learnCards.ts` の `choice`)
- **正解を選んだとき**(`ctx.done` で戻ってきたときも)、選択肢の下(タイルのときは理由 `p.learn-why` の下)に `figureEl(card.answerFigure)` を出す。囲みは `div.learn-answer-figure`。まちがいを選んだときは出さない。
- 出すときに見出しの小さな文字「答えの図」を付けてよい(任意)。CSS は `styles/learn*.css` の既存の図の余白に合わせる。

### データ(Opus が決めた。このとおりに `chapter7.json` を書き換える)
- 7-4「オペアンプなしだと?」(`c7-integ`):
  - `figure` → `{ "kind": "circuit", "stage": 866, "show": "reference", "caption": "抵抗とコンデンサだけ(オペアンプなし)" }`
  - `answerFigure` → いまの `figure`(866 の波形・入力と OUT・caption「抵抗とコンデンサだけのとき」)をそのまま移す
- 7-6「輪を切ると?」(`c7-osc`):
  - `figure` → `{ "kind": "circuit", "stage": 868, "show": "reference", "remove": ["p1"], "caption": "積分の入力の抵抗を外して、輪を切る" }`
  - `answerFigure` → いまの `figure`(868 の波形・p1 を外す・OUT1 と OUT2・caption「積分の入力の抵抗を外したとき」)をそのまま移す
- 問い・選択肢・理由の文は変えない。

## テスト
- `chapters.ts` の検証: `answerFigure` が正しく読める/壊れた図で fail する(既存の検証テストの書き方に合わせる)。
- `chapter7.test.ts` の `waveCard` が、移した 2 つの波形の図も見つけられるようにする(`answerFigure` も探す)。数値の期待は変えない。
- `learnCards` の choice: 正解を選ぶ前は `.learn-answer-figure` がなく、まちがいを選んでもなく、正解を選ぶと出る。`done: true` で作ると最初から出る(UI のテストがあれば。なければ純粋な判定だけでよい)。

## 受け入れ基準(プレビューで確かめる。スマホ幅、ライトとダーク)
- [ ] 7-4・7-6 の 7/8 のカードで、先頭に回路の図が出て、答えの波形は見えない(7-6 は積分の入力の抵抗がない回路)
- [ ] まちがいを選んでも波形は出ず、正解を選ぶと選択肢の下に波形が出る
- [ ] 次のカードへ進んで戻っても、正解の状態で波形が出ている
- [ ] 他の章の choice のカードの見た目が変わっていない(抜粋: 7-2「1 倍にするには?」、選択肢がタイルの 1 枚)
- [ ] `npm run check` が成功する

## 対象外
- number のカードの答えの図
- 他の章のカードを `answerFigure` に移すこと

## 実装メモ
- `answerFigure` を choice に足した(型・`chapters.ts` の検証・`learnCards.ts` の `choice`)。正解で `div.learn-answer-figure`(「答えの図」の小見出し付き)が出る。CSS は `learn.css` の末尾。
- chapter7.json は 7-4・7-6 だけチケットどおりに書き換えた。テスト(figure・wave・learnWavePlace・chapter7)は answerFigure も集める。`learn.test.ts` に検証テストを追加。UI の単体テストは作っていない。
- 画面確認: 7-4・7-6 のカードをページで直接描画し(スマホ幅、ライト・ダーク)、先頭は回路で波形なし、まちがいで出ず、正解で出る、`done: true` で最初から出るのを確認。実際の単元の流れ(次へ・戻る)と 7-2 のタイルは未確認(answerFigure がなければ何も足さない実装)。
