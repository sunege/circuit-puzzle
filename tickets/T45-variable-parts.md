# T45: 可変抵抗と可変コンデンサ

## 目的
置いた後に値を連続して動かせる素子を足す。可変抵抗は 3 端子(両端と中点)のボリュームにして、1 個で分圧が作れるようにする。可変コンデンサは E6 にない容量を作れる。

## 読むもの
- `docs/architecture.md` の 5.2・5.3・8.3・8.6・10(「第 3 回の拡張」の節)
- `src/board/catalog.ts`(`adjustable`)、`src/board/model.ts`、`src/board/items.ts`、`src/board/eseries.ts`、`src/board/netlist.ts`、`src/game/economy.ts`、`src/game/save.ts`(盤の検証)、`src/ui/valueSlider.ts`、`src/ui/board/toolbar.ts`(T38)、`src/ui/popover.ts`(T39)、`src/ui/board/selection.ts`、`src/ui/board/symbols.ts`、`src/ui/board/labels.ts`

## 作るもの
- **盤のモデル**
  - `PlacedPart.setting?: number`(0〜1、0.001 刻み。置いたときは 0.5)。`adjustable` の部品だけが持つ。交換しても setting は残す。盤の検証・セーブの読み込みで範囲を確かめる。
  - **可変抵抗** `'pot'`: 端子 a(0,0)・b(2,0)・中点 w(1,−1)。本体 (1,0)。値は全体の抵抗 `POT_VALUES` = 1 kΩ・10 kΩ・100 kΩ。ネットリストでは a–w に R·s、w–b に R·(1−s) の抵抗 2 本(それぞれ 1 mΩ 未満にしない)。
  - **可変コンデンサ** `'varcap'`: 端子と本体はコンデンサと同じ。値は最大の容量 `VARCAP_VALUES` = 1・10・100・1000 µF。容量は C = 最大 × 10^(s−1)(最大の 1/10〜最大を対数で)。
  - 品物のキーは値ごと(`pot:10000`、`varcap:0.0001`)。部品の文字は「10 kΩ 41.1%」「40.0 µF」のように、今の効き方が分かるもの。
  - `PRICES.pot = 30`、`PRICES.varcap = 40`、`PART_DEBUT_STAGE.pot = 11`、`PART_DEBUT_STAGE.varcap = 14`。コストは品物の値段で、setting は関係しない。
- **調整の UI**
  - ツールバー(T38)に「⚙ 調整」(adjustable の部品だけ)。押すとポップアップ(T39)にスライダを出す。可変抵抗は 0〜100% を 0.1% 刻み、可変コンデンサは対数で 0.001 刻み。今の値の文字と、−/＋(1 刻みずつ。長押しで連続)。
  - 動かしている間は仮の盤面で描き直し(今のスライダの `preview`)、指を離す・−/＋ で履歴に 1 件積む(`commit`)。
  - PC では、選んでいる間 `[` `]` で −/＋(Shift で 10 倍)。`playKeys.ts` の操作の一覧にも足す。
  - `valueSlider.ts` は、今の「候補の添字のスライダ」を使う部品がもうないので、setting のスライダに作り替えてよい(作り替えたら architecture.md の 8.6 を直す)。
- **見た目**: 可変抵抗は抵抗の記号に中点への矢印、可変コンデンサはコンデンサの記号に斜めの矢印。
- テスト: 可変抵抗で 9 V を分けると、s = 0.411 で中点が 3.70 V。両端で抵抗が 1 mΩ を下回らない。可変コンデンサの容量の式。setting が範囲外の盤は検証で弾く。
- architecture.md の 5.2・5.3・7・8.3・8.6 を更新する。

## 受け入れ基準
- [ ] 上のテストが通る
- [ ] プレビューで `__cp.place('pot', …)` した可変抵抗を選び、「調整」のスライダを動かすと、部品の文字とテスターの値が動く。元に戻すで 1 回ぶん戻る
- [ ] 375×812 でスライダのポップアップが盤の中に収まり、つまみが指で動かせる
- [ ] `npm run check` と `npm run build` が成功する

## 対象外
- 2 端子の可変抵抗(可変抵抗の a と w だけを使えば同じことができる)
- 可変抵抗・可変コンデンサを使う面(T51)

## 実装メモ
