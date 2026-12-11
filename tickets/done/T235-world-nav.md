# T235: 面の一覧にワールドの目次を付ける

## 目的
ユーザーの要望(2026-12-05)。面が 101 面・13 ワールドになり、一覧を下までスクロールするのが大変になった。ワールドへ一気に飛べて、パズル全体が見渡せる目次を付ける。広い画面では一覧の左に縦の目次、狭い画面では一覧の上に横のバーにする。

## 読むもの
- `src/ui/screens/stageSelect.ts`(`worldSection`・`worldStars`・`mountStageSelect`。見出しの `id="world-N"`、スクロールする箱 `.stage-worlds`)
- `src/ui/styles/layout.css` の先頭〜90 行(一覧の箱・見出し・グリッド)
- `src/ui/styles/desk.css` の `@media (min-width: 1320px) and (min-height: 560px)`(PC 幅では作業机の棚が #app の外の両脇に固定で出る。目次はそこには置かない)
- `docs/arch/ui-graph.md` 8.11 の「面の一覧」の箇条書き
- `src/stages/worlds.ts`(`groupByWorld`・`displayNo`)、`src/game/progress.ts` の `canPlay`

## 作るもの

### 目次の中身(純粋な部分。`src/ui/worldNav.ts` などに分け、テストを付ける)
- `worldNavItems(save, groups) → WorldNavItem[]`(`groups` は `groupByWorld(allStages())` の結果)。1 項目は `{ id; title; range: '面 1〜8'; got; total; complete; locked }`。
  - `got`/`total` は `worldStars` と同じ数え方(`worldStars` を使う)。`complete` は全部取ったとき。`locked` はそのワールドの最初の面がまだ遊べないとき(`canPlay`)。
- いま見ているワールドを決める純粋関数 `activeWorldId(tops, scrollTop, threshold)`。`tops` は各ワールドの `{ id, top }`(スクロールの箱の中での見出しの位置)。見出しが `scrollTop + threshold` より上にある最後のワールドの id を返し、どれもなければ最初のワールド。
- 目次の上に全体の星の合計「★ 180 / 303」(全ワールドの合計)を出す。

### 画面(`stageSelect.ts` からつなぐ。`stageSelect.ts` が 400 行を超えないように、目次の DOM は別のファイルにする)
- `nav.world-nav`(`aria-label="ワールドの目次"`)に、ワールドごとの `button.world-nav-item` を並べる。
  - 押すと、一覧の箱をそのワールドの見出しが上に来る位置へスクロールする(`scrollIntoView({ block: 'start' })` か `list.scrollTo`。アニメーションはしない)。鍵のかかったワールドも押せる(鍵のカードが見えるだけ)。
  - いま見ているワールドの項目に `.active` と `aria-current="true"` を付ける。一覧の箱の `scroll` で更新する(`requestAnimationFrame` で間引く。`IntersectionObserver` でもよい)。
  - 全部取ったワールドは `.complete`(`--ok` の色と ✓)、鍵は `.locked`(薄くして 🔒)。
- **広い画面(幅 900 px 以上)**: 一覧の部分を 2 列にする。左に縦の目次(幅 200 px 前後)、右に今の `.stage-worlds`。目次は一覧と別にスクロールせずに固定で見え、縦に収まらない高さのときは目次の中だけスクロールする。
  - 1 項目は「番号・題(長ければ … で切る)」と、その下に「面 1〜8」と「★ 12 / 24」(または細い進み具合の棒)。
  - 一覧の箱は最大 1100 px のまま。目次の分だけカードの列が減ってよい(900 px で 3 列程度)。
- **狭い画面(900 px 未満)**: 一覧の箱の上(バナーと一覧の間)に、横に 1 列のバー `.world-nav` を置く。項目は番号だけのチップ(`title` 属性と `aria-label` に題と星)。
  - バーは横にスクロールでき、画面全体は横に流れない。いま見ているチップがバーの外に出たら、バーの中だけ動かして見せる(`scrollIntoView({ inline: 'nearest', block: 'nearest' })` は一覧の箱を動かさないように注意。バーの `scrollLeft` を直接合わせるほうが安全)。
  - 全体の星の合計はバーの先頭か末尾に短く出す(入らなければ省いてよい)。
- 切り替えは CSS の `@media (min-width: 900px)` だけで行い、DOM は 1 つ(縦横で作り分けない)。
- セーブが変わって一覧を描き直すとき(`renderList`)、目次の星・鍵も描き直す。面から戻ったときに面のカードへスクロールする今の動き(T205 の `selectFocus`)はそのまま動き、目次の `.active` もその位置に合う。
- 一覧の上の「実験室」と自作の問題の欄はそのまま。目次には入れない。

### 文書
- `docs/arch/ui-graph.md` 8.11 の「面の一覧」に、目次の関数・クラス・切り替えの幅を短い箇条書きで足す。

## 受け入れ基準
- [ ] `npm run check` が通り、触ったファイルが 400 行以下
- [ ] `worldNavItems`・`activeWorldId`(先頭・途中・最後・見出しちょうどの位置)のテストがある
- [ ] プレビューで、全開放(`?debug` → 設定の「全開放」)にして確かめる:
  - PC 幅 1400 px: 一覧の左に 13 ワールドの縦の目次が出て、作業机の棚と重ならない。ワールド 13 を押すとその見出しへ飛び、スクロールすると `.active` が付く項目が追いかける(スクショ 1 枚)
  - 幅 1000 px: 目次が縦のまま、カードが 3 列前後で崩れない
  - スマホ幅(375 px): 一覧の上に番号のチップのバーが出て、横に流せる。画面全体は横に流れない。チップを押すと飛び、スクロールすると光るチップが変わってバーの外に出ない(スクショ 1 枚)
  - 面を開いて戻ると、その面のカードが中ほどに見え、目次の光る項目もそのワールドになる

## 対象外
- ワールドの見出しを上に貼り付ける(`position: sticky`)、折りたたみ、ワールド選択の別画面
- URL のハッシュでワールドを開くこと、キーボードの近道
- 学ぶの画面の目次

## 実装メモ
- `worldStars`/`worldStarsText` は純粋な `src/ui/worldNav.ts` へ移し、`stageSelect.ts` から再輸出(既存のテスト・呼び出しはそのまま)。DOM は `screens/worldNavView.ts`、CSS は `styles/worldNav.css`。
- 光る項目のしきい値は箱の高さの 1/3。最後のワールド(面 95〜101)は見出しが上まで来ないので、一番下の 1 画面分ではしきい値を箱の下端まで広げ、目次で押したとき・面から戻ったときは `pin` でそのワールドを光らせる(利用者がスクロールするまで)。
- プレビューのペインが隠れていると `requestAnimationFrame` が止まり光る項目が追いかけない(スクショを撮ると進む)。実機では問題なし。
