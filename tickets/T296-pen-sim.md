# T296: お絵かきペンの素子(シミュレータ)

## 目的
お絵かきのキットの中身をシミュレータの素子にする。描いた絵(格子点の列)を、X・Y の 2 本の電圧で一定の速さでなぞる。仕様は `docs/spec/3.61-xy-drawing.md` の「お絵かきペンの部品」。

## 読むもの
- `docs/spec/3.61-xy-drawing.md`
- `docs/arch/sim.md` の 3.2・3.3(表の `acSource`・`tracer` の行)と 3.6 `createStepper`
- `tickets/done/T291-tracer-sim.md` の実装メモ(素子を足したときに触った所。ここを手本にする)
- `src/sim/types.ts`・`src/sim/tracer.ts`・`src/sim/stamps.ts`(`SOURCE_RESISTANCE`)

## 作るもの
- **素子 `pen`**: `{ kind: 'pen'; id; x: NodeId; y: NodeId; points: readonly (readonly [number, number])[]; loops: number; durationS: number }`(`PenSpec`。− は GND なので節点を持たない。GND へのつなぎは T297 のネットリストが受け持つ)。`src/sim/pen.ts` にまとめる。`points` の値はそのまま電圧 [V](1 マス = 1 V)。
- **位置の純粋な関数** `penPoint(points, loops, durationS, t): [number, number]`: 最後の点から最初の点へ閉じた折れ線の長さ L に沿って、始点から frac(t · loops / durationS) · L だけ進んだ点(線分の中は直線で補う)。点が 0 個なら (0, 0)、L = 0 なら最初の点。
- **X・Y**: それぞれ GND に対する起電力 penPoint の x・y と内部抵抗 0.1 Ω(`SOURCE_RESISTANCE`)のノートン等価。端子から外へ流れ出る電流を `currents['<id>:x']`・`currents['<id>:y']` に記録する。ショート(1 A)の判定は信号源と同じく両方に当てる。
- `createStepper` も通るようにする(`update` は `points`・`loops` を差し替える。その場で鳴らすでは使わない)。
- `ElementSpec` を網羅している所(`sim/shape.ts`・`board/potential.ts` など)は型が通る分だけ直す(辺は x–GND・y–GND)。盤の部品は T297。
- `docs/arch/sim.md` の 3.3 の表に `pen` を足し、`penPoint` を書く。

## テスト(`src/sim/pen.test.ts`)
比べるのは `toBeCloseTo` か相対誤差。星 = (0,5) (3,−4) (−5,2) (5,2) (−3,−4)、四角 = (−4,−4) (4,−4) (4,4) (−4,4)。
- `penPoint`(四角・4 周・T = 2): t = 0 → (−4,−4)、0.0625 → (0,−4)、0.125 → (4,−4)、0.25 → (4,4)、0.4375 → (−4,0)、0.5 → (−4,−4)、1.9375 → (−4,0)。点 0 個 → (0,0)。1 点 (2,3) → (2,3)。
- 以下は素子を直接組んだネットリストで、刻み 2e-4・T = 2 s・4 周。
- 星・負荷なし: t = 1.625 で X = 0.7947、Y = −2.3460(3 桁)。t = 1.5 で (0, 5)。
- 星・X と Y にそれぞれ 1 kΩ → 10 µF → GND の RC。C の電圧が t = 1.5 で X = −0.3097・Y = 4.0708、t = 1.625 で X = 1.5110・Y = −2.8403(どれも `toBeCloseTo(…, 2)`)。t ≥ 1.5 の X の最大が 4.358(±0.01)。
- 同じ RC で 33 µF: t = 1.5 で X = −0.8424・Y = 2.1968(`toBeCloseTo(…, 2)`)。
- 同じ RC(10 µF)で 8 周: t = 1.5 で X = −0.6016・Y = 3.1664(`toBeCloseTo(…, 2)`)。
- X に 1 kΩ の負荷: X = 起電力 × 1000/1000.1(相対 1e-6)、`<id>:x` = X/1000。
- X を GND に直接つなぐとショート。

## 受け入れ基準
- [ ] 上のテストが通る
- [ ] 全面の想定解と通しのテストの数字が変わらない
- [ ] `npm run check` が成功し、触ったファイルが 400 行以下

## 対象外
- 盤の部品・記号・GND へのつなぎ・評価(T297)、絵を描くシート(T298)、XY の縦横そろえ(T299)
- ペンを持ち上げる(線を切る)こと

## 実装メモ
- `src/sim/pen.ts` に `penPoint`・`penEmf`・`stampPen`・`penAmps` をまとめた(状態なし)。`stepper.ts` は呼ぶだけ。電流の slot は `<id>:x`・`<id>:y`、ショートは 2 本のうち大きい方で判定。
- 型の網羅は `sim/shape.ts`(端子 x・y)と `board/potential.ts`(辺は x–GND・y–GND)だけ。`board/wireFlow.ts` は部品の種類で分けているので触っていない(T297 で `pen` の電流 `<id>:x`・`<id>:y` を com へ戻す形を足す)。
- 周の境目は u = t·loops/T の小数部を `u − floor(u + 1e-9)` で出す(丸めで次の周の始点に入れる)。仕様の数値はテストすべて一発で通った。
