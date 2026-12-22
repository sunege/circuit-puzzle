# T370: 行き先のボタンを 4 つ並べる

## 目的
「パズル・学ぶ」のタブと「実験室・ショップ」のボタンを、同じ形の 4 つにまとめる。スマホでは親指の届く画面の下に置く。

## 読むもの
- `docs/spec/3.73-home-look.md` の 4 節
- `docs/spec/3.73-mock/mock.ts` の `NAV`・`navBtn`、`mock.css` の `.top`〜`.gear`・`.bottom`
- `src/ui/screens/homeHeader.ts`・`homeTabs.ts`・`introSheet.ts`、`stageSelect.ts` と `learn.ts` の `screen` を組み立てる所
- `src/ui/styles/learnList.css` の先頭(`.home-link`・`.home-tab`)、`sheet.css` の `.intro-spot`・`.coins`
- `docs/arch/ui-shop.md` の「面の一覧まわり」、`docs/arch/ui-lab.md` の「入口」

## 作るもの
- `screens/homeNav.ts`(`homeTabs.ts` を置き換える): `homeNav(store, active: 'puzzle' | 'learn')`。4 つのボタンに `data-nav="puzzle|learn|lab|shop"`。実験室は `data-action="open-lab"`、ショップは `open-shop` も残す
- ヘッダーの中と画面の下に 1 つずつ置き、幅 760 px で片方だけを CSS で見せる(隠す側は `display: none`)
- `deskIcons.ts` に塗りの 4 つの絵。使わなくなった線だけの `labIcon`・`shopIcon` は消し、`deskIcons.test.ts` を直す
- はじめての案内: 強調する場所を `data-nav` で指す(見えている方だけが光る)。実験室のカードの「(右上の回路の絵のボタン)」を「(「実験室」のボタン)」に直す
- 文書: 上の arch の 2 か所を今の形に書き直す

## 受け入れ基準
- [ ] `npm run check` が通る
- [ ] プレビュー: PC 幅 1400 で 4 つがヘッダーの 1 行に並ぶ。幅 760・759・375 で折れたりはみ出したりしない。375 で下のバーが 4 等分で、一覧の最後のカードが隠れない(スクショ 1 枚)
- [ ] 学ぶから実験室・ショップを開いて「←」で学ぶへ、パズルからならパズルへ戻る
- [ ] 新しいセーブで、案内の 2〜4 枚目がそれぞれ正しいボタンを光らせる(PC 幅と 375)
- [ ] ホーム画面に追加した iPhone でもバーが下の余白(`env(safe-area-inset-bottom)`)を避ける書き方になっている

## 対象外
- 実験室・ショップ・遊ぶ画面のヘッダー、学ぶの一覧の中身(T372)

## 実装メモ
- 学ぶの一覧はまだ `.home-look` でないので、`--home-star`・`--home-panel` は控え(`#d99a00`・`--surface-2`)付き。T372 で `home-look` を付けたら控えは外してよい。
- 375 px で案内の強調ボタン(z-index 21)がシートの「とばす」に重なったので、760 px 未満では案内のシートを下のバーの上に出す(`--home-nav-h` 75 px)。
- 学ぶの本・店の絵の字の線に `.di-ink` を desk.css に足した。`.home-link`・`.home-tab` の CSS は消した(learnList.css)。
- iPhone 実機は未確認(バーは `env(safe-area-inset-bottom)` を高さと余白に足す書き方)。
