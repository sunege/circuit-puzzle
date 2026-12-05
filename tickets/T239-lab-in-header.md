# T239: 実験室の入口をヘッダーのショップ・設定の並びへ移す

## 目的
ユーザーの要望(2026-12-05)。実験室の入口は今、パズルの一覧の先頭のカード(`section.stage-lab`)だけにある。
- 入口をヘッダーの「ショップ」「⚙」の並びに置き、「パズル」でも「学ぶ」でも、いつでも開けるようにする。
- 一覧の先頭の実験室のカードはなくす。

## 読むもの
- `src/ui/screens/stageSelect.ts`(`labCard`、`renderList` の `list.replaceChildren(labCard(...), ...)`、ヘッダーの `coins`・`shop`・`settings`)
- `src/ui/screens/learn.ts` の 66〜85 行(学ぶの一覧のヘッダー。パズルと同じ並び)
- `src/ui/screens/homeTabs.ts`
- `src/ui/state.ts` の `gotoStageSelect`(`selectFocus` に実験室も覚える)・`gotoLearn`・`gotoShop`・`gotoStage`
- `src/ui/screens/playHeader.ts` の 36〜50 行(遊ぶ画面の「←」は `gotoStageSelect`)と `src/ui/screens/shop.ts` の 35〜40 行・`leaveShop`
- `src/ui/styles/clear.css` の `.stage-lab-card`(208 行あたり)、`src/ui/styles/calc.css` の `.header-label`(狭い画面で文字を隠す書き方)
- `docs/arch/ui-lab-learn.md` 8.14 の「入口」と、`docs/arch/ui-shop.md` の「面の一覧まわり」

## 作るもの

### ヘッダーの入口
- パズルの一覧と学ぶの一覧のヘッダーを、共通の関数にまとめる(例 `screens/homeHeader.ts` の `homeHeader(store, host)`)。並びは「回路パズル」・コイン・**🔬 実験室**・ショップ・⚙。
  - 実験室のボタンは `button.btn`(`data-action="open-lab"`・`aria-label="実験室"`)。押すと `gotoStage(store, LAB_STAGE_ID)`。
  - 広い画面は「🔬 実験室」、狭い画面(スマホ幅 375 px)ではヘッダーが 1 行に収まるよう「🔬」だけにしてよい(`.header-label` と同じ考え方)。ヘッダーが 2 行に折れたり、はみ出したりしないこと。
- 一覧の先頭の `labCard` と `section.stage-lab` を消す。使わなくなった `.stage-lab*` の CSS も消す(ほかで使っていなければ)。

### 戻る先
- 実験室の「←」と、ショップの「←」(面から来ていないとき)は、来たときのホームのタブへ戻る。学ぶの一覧から開いたなら学ぶの一覧へ、パズルの一覧から開いたならパズルの一覧へ。
  - 例: `AppState` に、最後に開いていたホームのタブ `home: 'puzzle' | 'learn'` を持ち、`gotoStageSelect` で `'puzzle'`、`gotoLearn` で `'learn'` にする。戻る関数 `gotoHome(store)` が `home` で振り分ける。形は任せる。
  - 実験室からパズルの一覧へ戻ったとき、実験室のカードはもうないので `selectFocus` に実験室を入れない(一覧の位置は一番上のまま)。
  - 実験室の中から行く画面(実験室の設定・回路のファイル・問題にする・ショップ→実験室に戻る)の動きは変えない。
- 状態を足したら、純粋な変化を `state.test.ts` でテストする(学ぶから実験室を開いて戻ると学ぶ、パズルからだとパズル、ショップも同じ)。

### 文書
- `docs/arch/ui-lab-learn.md` 8.14 の「入口」、`docs/arch/ui-shop.md` の「面の一覧まわり」、ヘッダーを共通にしたならその関数を短く書く。

## 受け入れ基準
- [ ] `npm run check` が通り、触ったファイルが 400 行以下
- [ ] 戻る先の状態のテストがある
- [ ] プレビューで確かめる:
  - PC 幅 1400 px: パズルの一覧と学ぶの一覧のヘッダーに「🔬 実験室」がショップの左に出る。一覧の先頭に実験室のカードがなく、一覧はワールド 1 から始まる(自作の問題があればその欄から)
  - パズルの一覧から実験室を開いて「←」でパズルの一覧へ、学ぶの一覧から開いて「←」で学ぶの一覧へ戻る
  - 学ぶの一覧からショップを開いて「←」で学ぶの一覧へ戻る
  - スマホ幅(375 px): パズルと学ぶのヘッダーが 1 行に収まり、画面が横に流れない(スクショ 1 枚)
  - 実験室の盤面は前のまま残っている(開き直しても消えない)

## 対象外
- 単元の画面・遊ぶ画面・ショップの画面のヘッダーに実験室の入口を足すこと
- 実験室の中身、作業机の棚
- URL(`#lab=`)で開く流れ

## 実装メモ
- ヘッダーは `screens/homeHeader.ts` の `homeHeader(store, host)` に共通化。実験室のボタンは幅 559 px 以下で「🔬」だけ(CSS は `learnList.css`)。`.stage-lab*` の CSS は消した。
- `AppState.home`(必須)と `gotoHome` を追加。実験室の「←」と一覧から来たショップの「←」が使う。ふつうの面の「←」は今までどおり `gotoStageSelect`。
- 実験室の入り直し(設定・回路のファイル・問題にする・試し)は `gotoStageSelect`+`gotoStage` だったので、`home` を保つ `reenterStage` に置き換えた(学ぶから来た実験室で設定を変えても学ぶへ戻れる)。
- `#lab=` の URL で開く流れは対象外なので `gotoStageSelect` のまま(home は puzzle になる)。
