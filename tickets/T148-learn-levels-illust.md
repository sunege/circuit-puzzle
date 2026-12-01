# T148: 高さの図と挿し絵

## 目的
単元のカードに、回路の図のほかの 2 種類の図を出します。電圧を「床(GND)からの高さ」の階段で見せる**高さの図**と、水のたとえなどを描いた**挿し絵**(Opus が `src/learn/illust/*.svg` に置いた 10 枚)です。

## 読むもの
- `docs/architecture.md` の 10「第 10 回: 学ぶの図とメリハリ」(`LevelsFigure`・`IllustFigure`・挿し絵の SVG のクラスと変数)、8.15
- `src/learn/illust.ts`(T146 の `illustSvg`)、`src/ui/screens/learnFigure.ts`(T146・T147)
- `src/ui/board/potentialLayer.ts` の `potentialColor`(高さの図の色に使う)、`src/ui/board/svg.ts`(`s`)
- `src/ui/styles/base.css`(ライト・ダークの変数)、`src/ui/styles/learn.css`
- 挿し絵を 1 枚(`src/learn/illust/pump-height.svg`)開いてクラスの使い方を見る

## 作るもの

### 挿し絵(`src/ui/learnIllust.ts`)
- `illustFigureEl(fig: IllustFigure): HTMLElement`: `figure.learn-figure.learn-illust` の中に `illustSvg(fig.name)` の SVG(同梱のファイルなので `innerHTML` でよい)。SVG に `role="img"`・`aria-label`(`alt`)。`caption` があれば `figcaption`。
- 大きさ: 横は幅いっぱい(PC では 480 px まで)、縦横比は保つ。中央寄せ。
- 色: architecture.md のクラス(`il-f-*`・`il-s-*`)を `learn.css` に書く。`il-f-ink` は `fill: var(--text)`、`il-f-dim` は `var(--text-dim)`、`il-f-soft` は `var(--surface-2)`、`il-f-card` は `var(--surface)`、`il-f-water` は `var(--il-water)`、`il-f-flow` は `var(--il-flow)`、`il-f-hot` は `var(--hot)`、`il-f-high` は `var(--pot-high)`、`il-f-accent` は `var(--accent)`、`il-f-burnt` は `var(--il-burnt)`、`il-f-none` は `fill: none`。`il-s-*` は同じ色を `stroke` に(`il-s-line` は `var(--border)`)。セレクタは `.learn-illust .il-...` にして盤の SVG と混ざらないようにする。
- 変数 `--il-water`・`--il-flow`・`--il-burnt` を `base.css` のライト・ダークに足す(値は architecture.md)。

### 高さの図(`src/learn/levels.ts` は純粋、`src/ui/learnLevels.ts` は描く)
- `levelsLayout(fig): LevelsLayout`(純粋): 描く位置を決める。`viewBox` は幅 320・高さ 220。
  - 段: `points` を左から等しい幅で並べる(左右の余白 16)。段の高さは `v ÷ 最大の v` で、床(下から 36)から上の余白 40 までの間に置く(最大の v が 0 なら全部床)。
  - 段ごとに: 横の線(段の踏み面。幅は段の幅の 70%)、その下に `label`、その上に値(「9 V」。整数でなければ小数 1 桁まで。`hide` なら「?」)。
  - 隣の段の間: 縦の点線でつなぎ、`steps[i]` が空でなければ、点線の横に小さな矢印(下がるなら ↓、上がるなら ↑)と文字。
  - 床: 下に横線と「GND 0 V」。
- `levelsFigureEl(fig): HTMLElement`: `figure.learn-figure.learn-levels` の SVG(`role="img"`、`aria-label` は「高さの図: + 9 V、真ん中 6 V、GND 0 V」のように点を並べたもの。`hide` は「?」)。
  - 段の線の色は `potentialColor(v ÷ 最大)`(盤の電位の色と同じ。赤 = 高い・青 = 低い)、太さ 6。値の文字は太字 15、`label` は 13、`steps` は 12 で `var(--text-dim)`。「?」は `var(--accent)` の太字。
  - 文字が段の幅に収まらないときは、文字を小さくせず `steps` の文字を 2 行に折る(全角 8 文字で折る)。
- `caption` があれば `figcaption`(回路の図・挿し絵と同じ見た目)。

### つなぐ
- `learnFigure.ts` の `figureEl` で `levels`・`illust` を出す(T146 では null だった)。
- `figcaption` の見た目を図の 3 種類でそろえる(13 px・`var(--text-dim)`・中央)。

### 記録
- architecture.md の 8.15 に `illustFigureEl`・`levelsLayout`・`levelsFigureEl` とクラス名を書き足す。10「第 10 回」に「T148 実装済み」と書く。

## テスト
- `levelsLayout`: 点が 3 つ(9・6・0)で、段の y が上から 9 → 6 → 0 の順に下がり、床の段の y が床と同じ。`hide` の値の文字が「?」。`steps` の矢印が下がる向き。点が 2 つで最大が 0 のときに割り算で壊れない。
- データ: 第 1 章の挿し絵の名前がすべて `illustNames()` にある(T146 の検証で済んでいれば、そのテストでよい)。

## 受け入れ基準(プレビューで確かめる。スマホ幅と PC 幅、ライトとダーク)
- [ ] 1-1 の 1 枚目に「ポンプ = 電池」の挿し絵、2 枚目に「− 0 V → + 1.5 V」の高さの図、「電池 1 個なら?」で + の値が「?」
- [ ] 1-1 の「2 個で何 V?」で 3 段の階段(GND・下の +・上の + = ?)
- [ ] 1-4 の「電圧は抵抗ごとに分かれる」で、+ 9 V → 真ん中 6 V → GND 0 V の下りの階段と「1 kΩ で 3 V 下がる」「2 kΩ で 6 V 下がる」。段の色が赤から青へ
- [ ] 1-8 の最後のカードで、4 段(+ 9・OUT1 9・OUT2 0・GND 0)と「切れた所: 9 V」
- [ ] 10 枚の挿し絵がすべて、ライトとダークで線・文字・水の色が読める(1-7 の焼けた抵抗がダークでも黒く見える)
- [ ] `npm run check` が成功する

## 対象外
- 挿し絵の SVG の中身は変えない(見えないなどの不具合があれば実装メモに書いて報告)
- 選択肢の図(T149)

## 実装メモ
- 高さの図の steps の文字は、仕様の「全角 8 文字で折る」を固定にせず、置き場所(点線の右・左、同じ高さは段の上)の空きに収まらないときだけ折る。段の間が狭いと値の文字にぶつかったため、文字の高さも低い段の値の上に収まるよう寄せた。`figcaption` は 14 → 13 px。
- 挿し絵 10 枚をライト・ダーク(スマホ幅)で確認、1-1・1-4 の高さの図は PC 幅でも確認。挿し絵の SVG は無変更。
- 持ち越し(T149): 選択肢の図は未対応。1-8 の最後のカードの図は単元内でなく図だけを並べて確認した。
