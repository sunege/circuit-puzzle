# T102: 部品が焼ける

## 目的
LED に抵抗を付け忘れる、トランジスタのベースに直接つなぐ、といった実物で壊す失敗を、ゲームの中で「焼けた」と見せる。失敗が楽しく、実物で気をつける点も身につく。

## 読むもの
- `docs/architecture.md` の 3.3(記録する電流)・4(判定)・8.5(測定)・8.10(テスター)・10「第 6 回の拡張」の「部品が焼ける」
- `src/stages/evaluate.ts`(`Evaluation`)、`src/board/netlist.ts`(部品 id と素子 id の対応。可変抵抗は 2 つの抵抗に分かれる)、`src/sim/types.ts`(`currents`)、`src/ui/screens/measureController.ts`・`src/ui/screens/boardBanner.ts`・`src/ui/screens/result.ts`、`src/stages/diagnose.ts`(手がかりの文)、`src/ui/board/render.ts`

## 作るもの
- **判定**(純粋。`src/stages/burn.ts`): `burnedParts(netlist, sim, dt, partOf: (elementId) => partId): Burn[]`。`Burn = { partId; kind: 'resistor' | 'led' | 'transistor' | 'fet'; value: number; limit: number }`。
  - 窓 = min(0.1 s, 観測時間)。窓の移動平均の最大が次を超えたら焼けた:
    - 抵抗(可変抵抗の半分ずつも。部品は 1 つにまとめる)の電力 i²R > 1 W
    - LED の電流の絶対値 > 50 mA
    - トランジスタ(NPN・PNP)のベース電流の絶対値 > 50 mA、またはコレクタ電流の絶対値 > 500 mA
    - FET のドレイン電流の絶対値 > 1 A
  - 定数は `BURN_LIMITS` にまとめる。
- **評価**: `Evaluation.burned: Burn[]`(issues があれば空)。ふつうの面で 1 つでもあれば合格にしない(`judge.passed` を変えず、`measureController` が合否を出す前に見て、手がかりの先頭を「LED が焼けました(約 700 mA 流れています。50 mA までにしてください)」の趣旨にする)。目標と同じでもクリアにしない。
- **見せ方**: 焼けた部品は「出力」のあと、本体を黒くして小さな煙の印(CSS のアニメーションでよい)。盤を編集したら消える。実験室でも見せる(合否はない)。
- 試し表示(T67)の線では焼けを見せなくてよい(「出力」だけ)。
- architecture.md の 4・8.5 を書き換え、10 の T102 を「実装済み」にする。

## テスト(数値は Opus が実際のパイプラインで調べた実測)
- 既存の 39 面の想定解はどれも焼けない(最大は 抵抗 0.808 W(面 17、100 Ω)・LED 10.1 mA(面 21)・ベース 1.25 mA(面 36)・コレクタ 9.4 mA(面 36))。
- 9 V → LED → GND(抵抗なし): LED が焼ける(約 700 mA)。9 V → 100 Ω → LED: 焼ける(約 64 mA)。9 V → 680 Ω → LED: 焼けない。
- 9 V → 47 Ω → GND: 焼ける(約 1.7 W)。9 V → 100 Ω: 焼けない(0.81 W)。
- 方形波 0/9 V をトランジスタのベースに直接(抵抗なし)、コレクタ 1 kΩ: トランジスタが焼ける(ベース約 830 mA)。
- 面 21 で LED に 100 Ω をつないだ盤面は合格にならない(目標と違うので元々不合格だが、手がかりの先頭が焼けの文になる)。

## 受け入れ基準
- [ ] プレビューの面 21 で抵抗なしで LED をつないで「出力」を押すと、LED が黒くなって煙が出て、焼けた理由が出る
- [ ] 既存の面の想定解がすべて合格のまま(既存のテストが通る)
- [ ] `npm run check` が成功する

## 対象外
- 焼けた部品をシミュレーションで開放にすること(見せるだけ)
- ダイオード・ツェナー・オペアンプ・インダクタの焼け

## 実装メモ
- 焼けの判定は src/stages/burn.ts(`burnedParts`・`BURN_LIMITS`・`burnText`・`partIdOf`)。`Evaluation.burned` は必須フィールドで、`measureOutcome`(src/ui/measure.ts)が焼けを不合格にし、`measureHints` の先頭に焼けの文を置く。電流の記録の向きに関係なく絶対値で比べる。
- 見せ方は src/ui/board/burnMarks.ts(`.burned` + 煙)と styles/burn.css。measureController の `syncBurns` が測定した盤面のままのときだけ出す。400 行対策で見出し描画を screens/measureHead.ts の `renderHead` に切り出した(動作は同じ)。焼けた LED は ledGlow から外した。
- ブラウザ確認: 面 27(id 21)の LED を抵抗なしでつなぎ「出力」→ LED が黒くなり煙、手がかりに「LED が焼けました(約 693 mA…)」。再生中の電位の色(T85)の間は部品が黒くならず、閉じると黒くなる。
- 前のログの「Cannot access 'measure' before initialization」は古いコードの記録(play.ts:157・labCsvButton の sync)で、今のコードでは新しく出ない。
