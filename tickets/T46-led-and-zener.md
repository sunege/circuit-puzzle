# T46: LED とツェナーダイオード

## 目的
ダイオードの仲間を 2 つ足す。LED は流れる電流で盤の上で光り、電気の知識がなくても分かる手応えになる。ツェナーダイオードは逆向きに一定の電圧で導通し、揺れる電源から一定の電圧を作れる。

## 読むもの
- `docs/architecture.md` の 3・5.3・7・8.2・10(「第 3 回の拡張」の節)
- `src/sim/devices.ts`(T42)、`src/sim/stamps.ts`、`src/sim/types.ts`、`src/board/catalog.ts`、`src/board/items.ts`、`src/board/eseries.ts`、`src/board/netlist.ts`、`src/game/economy.ts`、`src/ui/board/symbols.ts`、`src/ui/board/render.ts`、`src/ui/screens/play.ts`(評価が変わるたびに描き直す所)

## 作るもの
- **シミュレータ**(T42 の状態を持つ素子として)
  - **LED** `{ kind: 'led'; id; anode; cathode }`: ダイオードと同じ 2 状態で、降下 2.0 V・オン抵抗 10 Ω。
  - **ツェナー** `{ kind: 'zener'; id; anode; cathode; vz }`: 状態は オフ・順(ダイオードと同じ 0.7 V + 10 Ω)・降伏(カソード → アノード向きに、v_ka − vz を 2 Ω で流す)。切り替え: オフで v_ak > 0.7 → 順、v_ka > vz → 降伏。順で電流 < 0 → オフ。降伏で逆向きの電流 < 0 → オフ。`flip: 'all'`。
  - LED・ツェナー・ダイオードの電流(アノード → カソード)も `SimResult.currents` に記録する。
- **盤と品物**
  - `'led'`(値なし、`label: 'LED'`)と `'zener'`(値 = 降伏電圧、`ZENER_VALUES` = 3.3・4.7・5.1・6.2 V、`label: 'ツェナー'`、`formatValue` は「5.1 V」)。端子はダイオードと同じ形。
  - `PRICES.led = 15`、`PRICES.zener = 40`、`PART_DEBUT_STAGE.led = 21`、`PART_DEBUT_STAGE.zener = 22`。
- **LED が光る**
  - 盤の LED の記号に、今の盤面の評価(`play.ts` が編集のたびに回している評価)から、観測時間の最後の 20% の平均電流で明るさを決めた光(`.led-glow`、ぼかした円。0 mA で消え、20 mA 以上で最大)を重ねる。明るさの式は純粋な関数にしてテストする。
  - 測定の演出中も光ってよい。評価にエラーがある盤は光らせない。
- **見た目**: LED はダイオードの記号に外向きの矢印 2 本、ツェナーはカソードの線の両端を曲げた記号。
- テスト: 9 V・680 Ω・LED で約 10.1 mA。9 V・470 Ω・ツェナー 5.1 V で OUT が 5.1 V 付近、電源が ±1 V 揺れても OUT の揺れが 0.05 V 以内。ツェナーを順向きにつなぐと 0.7 V。
- architecture.md の 3.3・3.4・5.3・7・8.2 を更新する。

## 受け入れ基準
- [x] 上のテストが通る
- [x] プレビューで面 1 の盤に `__cp.place` で LED と抵抗を置いて電池につなぐと、LED が光り、外すと消える
- [x] 今の面 8〜10 の目標波形が変わらない
- [x] `npm run check` と `npm run build` が成功する

## 対象外
- LED の色の種類、電流が多すぎて切れる演出
- LED・ツェナーを使う面(T53)

## 実装メモ
- 素子の電流は `StatefulModel.current` で各モデルが出し、`DeviceBank.currents` を `transient.ts` が記録する(ダイオードも記録するようになった。電圧は変わらず、`targetBaseline` のテストも通る)。導通の枝は `stamps.ts` の `stampDrop` に共通化した。
- 光は `ui/board/ledGlow.ts`。`draw` では位置を今の盤・明るさを直前の評価で重ね、次の評価で合わせる(ドラッグ中に光がちらつかないように)。明るさは 0〜20 mA を比例、見た目は半径 10〜18 px・opacity 0.25〜0.9。
- 受け入れ基準のプレビュー: 面 1 の上限は電池だけで、抵抗と LED を置くと検証エラー(=光らない仕様)になる。T45 と同じく、プレビューの中だけ面 1 の上限を書き換えて確かめた(9 V・680 Ω で 10.1 mA・明るさ 0.51、元に戻すで消えた。ツェナーで 5.11 V)。
- play.ts が 400 行を超えるので、盤面の保存を `screens/boardSaver.ts` に分けた(390 行)。
- `DeviceBank` の差し替え用の `models` は `Partial<ModelTable>` にした(素子が増えてもテストで全部書かなくてよい)。
