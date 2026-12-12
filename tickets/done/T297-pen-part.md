# T297: お絵かきペンの部品

## 目的
T296 の素子を、実験室の盤に置ける部品「お絵かきペン」にする。絵と周の数を部品の欄に持ち、セーブ・ファイル・共有の URL・貼り付けで残す。評価の結果にペンの絵を入れる(XY に重ねるのは T299)。仕様は `docs/spec/3.61-xy-drawing.md` の「お絵かきペンの部品」「見本の絵」。

## 読むもの
- `docs/spec/3.61-xy-drawing.md`
- `docs/arch/board.md` の部品の表(`tracer` の行)・`PlacedPart`・「実験室だけ」の段落・`boardToNetlist` の段落
- `docs/arch/stages.md` の「実験室だけの部品」と `Evaluation.ivCurves` の段落
- `tickets/done/T292-tracer-part.md` の実装メモ(トレーサーの部品を足したときに触った所。ここを手本にする)
- `src/sim/pen.ts`(T296)・`src/board/tracer.ts`

## 作るもの
- **部品 `pen`**: `PartType` に足す。本体・本体の点はトレーサーと同じ。端子 com (0,0)・x (3,−1)・y (3,1)。記号は箱に小さな星の線(部品と一緒に回す)、端子の印「−」「X」「Y」(`terminalMarks.ts`)。焼けない。`isTriangleShaped` に含む。
  - `LAB_ONLY_TYPES` に入れ、実験室で 1 個まで。`PRICES`・`PART_DEBUT_STAGE`・ショップの部品には入れない。トレイは T300 でキットとつなぐまで、いつも出してよい。
  - 部品の欄 `PlacedPart.pen?: PenParams`(`{ points: [number, number][]; loops: 1 | 2 | 4 | 8 }`。`board/pen.ts`)。既定 `DEFAULT_PEN_PARAMS` = 見本の「星」・4 周。見本 8 つは `PEN_PRESETS: readonly { name: string; points: [number, number][] }[]`(仕様の表の順・点のとおり)として `board/pen.ts` に置く(T298 のシートと T300 の回路例が使う)。
  - `readPenParams`: 読み込みで壊れた欄を直す(点が −5〜5 の整数の組でないものを含む → 既定、41 点目以降は捨てる、`loops` が 1・2・4・8 でない → 4)。セーブ・回路のファイル・共有の URL・貼り付け・元に戻すで失われないようにする。`setPartPen(board, id, pen)` で変える。
- **ネットリスト**: `{ kind: 'pen', id, x, y, points, loops, durationS }`(`durationS` は `ctx.durationS`、なければ 2)。**com の端子の格子点は GND と同じ節点**(トレーサーと同じ union)。電流は x が `<id>:x`・y が `<id>:y` の逆向き、com が 2 つの和。
- **評価**: `Evaluation.penPicture: readonly (readonly [number, number])[] | null`(盤にペンがあればその `points`、なければ null)。
- **設定の口**: 部品を選ぶとツールバーに「設定」(トレーサーと同じ口)。押すと T298 のシートを開く。この チケットでは口だけ作り、シートは仮に「周」のチップだけでよい(T298 で置き換える)。
- 名前札「ペン 4 周」(`ui/format.ts`)。部品カード(トレイの説明)は「描いた絵を X・Y の電圧で出す。− は GND」。データシートは要らない。
- `docs/arch/board.md`(表に `pen`)・`docs/arch/stages.md`・`docs/arch/ui-lab.md` を更新する。

## テスト
- 置ける数: 実験室は 1 個、2 個目は置けない。ほかの面は 0。
- 盤の評価(`evaluateBoard(LAB_STAGE を観測時間 2 s にしたもの, 盤)`): ペン(既定 = 星・4 周)の X に OUT1、Y に OUT2(− の端子はつながない)。t = 1.625 で OUT1 = 0.7947・OUT2 = −2.3460(3 桁。T296 と同じ)。− の端子だけを GND につないでも同じ。`penPicture` が星の 5 点。
- ペンのない盤は `penPicture` が null。
- `pen` の欄がセーブ・回路のファイル・共有の URL を通して残る。壊れた値(点 (6,0)・`loops: 3`)は直る。41 点は 40 点になる。
- `PEN_PRESETS` が 8 つで、どれも 40 点以下・−5〜5 の整数。

## 受け入れ基準
- [ ] 上のテストが通る
- [ ] プレビューの実験室で、ペンを置き、回して、OUT1・OUT2 を置いて XY(いまの自動の軸)で星が出る(スクショはスマホ幅で 1 枚まで)
- [ ] 全面の想定解と通しのテストの数字が変わらない
- [ ] `npm run check` が成功し、触ったファイルが 400 行以下

## 対象外
- 絵を描くシート(T298)、XY の縦横そろえ・絵を重ねる・自動で XY にする(T299)、品物・回路例(T300)

## 実装メモ
- 部品はトレーサー(T292)の写し。設定は `PlacedPart.pen`(`board/pen.ts`。`readPenParams` が `save.ts`・`validateParse.ts` から呼ばれ、点が (−5〜5 の整数, 整数) の組でないものを含めば既定の絵、41 点目以降は捨てる、`loops` 不正は 4)。com は `boardToNetlist` が GND と union、電流は `wireFlow` で x・y の逆向き・com は和。
- `Evaluation.penPicture`(`evaluate.ts` の `pictureOf`)を足した。`Evaluation` を手で作るテスト(`diagnose.test.ts`)には `penPicture: null` を足した。T299 は `penPicture` を XY に重ねる。
- 設定の口は `sourceSheet.ts` → `screens/penSheet.ts`(仮: 「周」のチップだけ。T298 が絵を描くシートに置き換える)。トレイは `labUnlockedTypes` を触らず、ペンはいつも出る(T300 でキットとつなぐ)。データシートは作っていない(仕様どおり)。
- プレビュー(スマホ幅)で、置く・回す・設定で 8 周にして名前札が「ペン 8 周」になる・X→OUT1、Y→OUT2 で XY に星が出る、を確かめた。XY の自動軸は縦横べつべつのまま(T299 でそろえる)。
