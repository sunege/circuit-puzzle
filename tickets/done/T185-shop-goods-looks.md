# T185: ショップの「道具・飾り」の棚と、盤の色・配線の色

## 目的
フェーズ 3.31(ショップの品物)。部品は減らず売り戻せるので、後半はコインが余る(星を全部取ると 1845)。コインの使い道として、部品のほかに見た目・道具・作業机の飾りを売る。このチケットは、品物の土台(表・セーブ・売り買い・授業モード)と棚と、見た目の品物(盤の色 3 種・配線の色 3 種)まで。作業机の飾りは T186、回路の電卓は T187。

## 読むもの
- `docs/spec.md` の「ショップの品物(フェーズ 3.31)」
- `src/game/economy.ts`(65 行)・`src/game/progress.ts` の `SaveData`(`classroom`・`debugUnlockAll`)・`buy`・`sell`・`src/game/save.ts` の `parseSave`
- `src/ui/screens/shop.ts`(種類のタブ `shop-types`・`panel`・`shop-body`。231 行なので、棚は別のファイルに作る)・`src/ui/styles/shop.css`
- `src/ui/styles/base.css` の色の変数(`--wire`・`--grid-dot`・`--board-fill`・`--board-edge`。明るい配色と暗い配色の両方)・`src/ui/styles/board.css`(87・133・138・150 行目の `--wire`)
- 盤の SVG を作る所(`src/ui/board/render.ts` などで、盤の外側の要素のクラスを確かめる)
- `src/ui/app.ts`(起動時にセーブを読む所)
- `docs/architecture.md` の「7. 進行と経済」とショップの段落

## 作るもの

### 1. 品物の表(`src/game/economy.ts`)
```ts
export type GoodKind = 'board' | 'wire' | 'tool' | 'desk';
export interface GoodDef { id: string; kind: GoodKind; name: string; price: number; note: string }
export const GOODS: readonly GoodDef[] = [
  { id: 'board-green', kind: 'board', name: '基板の緑', price: 120, note: '盤を緑の基板の色にする' },
  { id: 'board-paper', kind: 'board', name: '方眼紙', price: 120, note: '盤を方眼紙の色にする' },
  { id: 'board-navy', kind: 'board', name: '夜の紺', price: 120, note: '盤を紺色にする' },
  { id: 'wire-red', kind: 'wire', name: '赤い配線', price: 60, note: '配線を赤にする' },
  { id: 'wire-orange', kind: 'wire', name: 'だいだいの配線', price: 60, note: '配線をだいだい色にする' },
  { id: 'wire-green', kind: 'wire', name: '緑の配線', price: 60, note: '配線を緑にする' },
  { id: 'calc', kind: 'tool', name: '回路の電卓', price: 200, note: '分圧・合成抵抗・時定数・LC の周期・LED の抵抗を計算する' },
];
```
- 作業机の飾り(`kind: 'desk'`)は T186 が足す。電卓は T187 が使う(このチケットでは買えるだけでよい)。

### 2. セーブと純粋な関数(`src/game/goods.ts` を新しく作る)
- `SaveData.goods?: string[]`(買った品物の id。買った順)・`SaveData.look?: { board?: string; wire?: string }`(使っている見た目の id。なければ元の見た目)。`parseSave` は `GOODS` にない id と重複を捨て、`look` は「持っている」品物の id だけ残す(形違いならその項目だけ捨てる)。`version` は 4 のまま。
- `ownsGood(save, id)`: `goods` に入っているか、**授業モード(`save.classroom`)か全開放(`save.debugUnlockAll`)なら true**。
- `boughtGood(save, id)`: `goods` に入っているか(授業モードを見ない。売れるかの判定に使う)。
- `buyGood(save, id)`: 1 回だけ。`boughtGood` なら例外、`coins < price` なら例外(文は部品の `buy` に合わせる)。授業モードでもコインを払って買える(買わなくても使えるので、棚では買うボタンを出さない。下の 3)。
- `sellGood(save, id)`: 買った値段で売り戻す(部品の `SELL_RATE` と同じ考え)。`boughtGood` でなければ例外。使っている見た目なら `look` からも外す。
- `setLook(save, kind: 'board' | 'wire', id | undefined)`: `ownsGood` でない id・種類の違う id は例外。undefined で元に戻す。
- 部品の `buy`・`sell`・通しのテスト(`src/e2e/playthrough.test.ts`)の数字は変えない。

### 3. ショップの棚(新しいファイル、例: `src/ui/screens/shopGoods.ts`)
- 種類のタブ(`shop-types`)の最後に **「道具・飾り」** のタブを足す。選ぶとパネルに「見た目」「道具」「飾り」の見出しで品物のカードを並べる(飾りの見出しは、品物がまだないので T186 まで出さないか「準備中」でよい)。
- カード: 名前・説明・値段と、状態に応じたボタン:
  - 持っていない: 「買う 120」(コインが足りなければ押せず、カードに「コインが足りません」)
  - 見た目で持っていて使っていない: 「使う」/ 使っている: 「使用中」(押すと元に戻す)
  - 道具・飾りで持っている: 「持っている」(押せない)
  - 買った品物には小さく「売る(+120)」。授業モードで買っていない品物は「授業モード」の札だけで、買う・売るを出さない
- 見た目のカードには小さな見本(盤の色の四角に配線の線を 1 本。下の CSS の変数を当てる)。
- 見た目の見出しの横に「元の見た目に戻す」(盤・配線とも undefined)。
- 手持ちの一覧(`shop-owned`)には品物を出さない(部品だけ)。ショップの説明の 1 行に「道具・飾りも買った値段で売り戻せます。」を足す。

### 4. 見た目を当てる
- `document.documentElement` に `data-board-look="board-green"`・`data-wire-look="wire-red"` を付け外しする(起動時と `save.look` が変わったとき)。DOM に触るのは `src/ui` だけ。
- CSS(新しいファイル `src/ui/styles/looks.css`。`index.css` から読む)で、**盤の SVG の中だけ**の変数を上書きする(グラフ・パネルの `--wire` は変えない)。明るい配色と暗い配色の両方を書く:

| id | 明るい: 盤 / 縁 / 点 | 暗い: 盤 / 縁 / 点 |
| --- | --- | --- |
| board-green | #e3f1e6 / #8fbf9a / #9cc2a4 | #0f2417 / #2e5a3b / #3d6b4a |
| board-paper | #fffdf6 / #d8cfb8 / #c9bfa6 | #1d1b16 / #4a4538 / #5a5444 |
| board-navy | #e8edf8 / #9aa8c8 / #a7b3cf | #0e1630 / #2c3a66 / #3b4a7a |

| id | 明るい: 配線 | 暗い: 配線 |
| --- | --- | --- |
| wire-red | #d1242f | #ff6b6b |
| wire-orange | #d4730b | #ffa94d |
| wire-green | #1a7f37 | #4cc76a |

- 研修の回路の図・面のカードのサムネイルにも当たってよい(盤と同じ見た目なので)。電位の色・電流の流れ・選んだ部品の色が、見た目の変数より後に効く(上書きされない)ことを確かめる。

### 5. 文書
- `docs/architecture.md` に `GOODS`・`goods.ts`・`SaveData.goods`/`look`・`data-board-look`/`data-wire-look`・ショップの棚を書き足す。

## テスト
- `buyGood`: 120 コインで `board-green` が買え、所持金が 0 になる。2 回目は例外。119 コインでは例外。
- `sellGood`: 買った値段(120)が戻り、`goods` から消える。使っていた見た目なら `look.board` も消える。買っていない品物は例外。
- `ownsGood`: 授業モード・全開放では買っていなくても true。`boughtGood` は false。
- `setLook`: 持っていない id・種類の違う id(`setLook(save, 'board', 'wire-red')`)は例外。undefined で戻る。授業モードなら買っていない見た目も使える。
- `parseSave`: 知らない id・重複の `goods` を捨てる。持っていない品物の `look` を捨てる。
- 棚のカードの状態(買う/使う/使用中/持っている/足りない/授業モード)を決める純粋な関数のテスト。
- 通しのテストの数字(報酬 2380・買い物 535・残り 1845 など)が変わらない。

## 受け入れ基準(プレビューで確かめる。スマホ幅 375 と PC 幅 1100、明るい配色と暗い配色)
- [ ] ショップの種類のタブの最後に「道具・飾り」があり、見た目 6 つと電卓が並ぶ
- [ ] 盤の色を買って「使う」と、遊ぶ画面・実験室の盤の色が変わる。配線の色も同じ。グラフの線の色は変わらない
- [ ] 暗い配色でも、配線・部品・点が盤の上で読める
- [ ] 「使用中」を押す・「元の見た目に戻す」で元に戻る。再読み込みしても選んだ見た目が残る
- [ ] 売ると買った値段が戻り、使っていた見た目は元に戻る
- [ ] コインが足りないと買えない
- [ ] 授業モードをオンにすると、買っていない見た目も「使う」で使え、コインは減らない
- [ ] `npm run check` が成功する

## 対象外
- 作業机の飾り(T186)・回路の電卓の中身(T187)。
- ほかの品物(挑戦状の面・効果音など)。spec の未決事項。
- 部品の値段・報酬の変更。

## 実装メモ
- 品物の純粋ロジックは `src/game/goods.ts`、カードの状態は `src/ui/shopGoodsModel.ts` の `goodCardState`。棚は `src/ui/screens/shopGoods.ts`、CSS は `shopGoods.css` と `looks.css`。
- 当てる見た目は `activeLook(save)`(持っていない品物を外す)。授業モードで使った見た目は、授業モードを外すと元に戻る(save.look は次の読み込みで捨てる)。
- 全開放(`debugUnlockAll`)で買っていない品物の札は「全開放」と出す。カードの並びはパネルの幅で 300 px ごとに折り返す(PC 版はパネルが狭いので 1 列)。
- T186 は `GOODS` に `kind: 'desk'` を足せば「飾り」の見出しに並ぶ(「準備中」は品物があれば消える)。T187 は `ownsGood(save, 'calc')` で開けるかを決める。

