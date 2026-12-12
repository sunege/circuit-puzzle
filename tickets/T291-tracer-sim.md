# T291: カーブトレーサーの素子(シミュレータ)

## 目的
カーブトレーサーのキットの中身をシミュレータの素子にする。+ の端子で電圧を掃き、B の端子からベースへ段々の電流を流す。グラフ用に、掃いた結果を I-V の線に切り分ける純粋な関数も作る。仕様は `docs/spec/3.60-curve-tracer.md` の「カーブトレーサーの部品」。

## 読むもの
- `docs/spec/3.60-curve-tracer.md`
- `docs/arch/sim.md` の 3.2・3.3(表の `acSource`・`keyboard` の行)と `createStepper` の節
- `tickets/done/T282-keyboard-sim.md` の実装メモ(素子を足したときに触った所)
- `src/sim/types.ts`・`src/sim/keyboard.ts`(ノートン等価の書き方)・`src/sim/stamps.ts`

## 作るもの
- **素子 `tracer`**: `{ kind: 'tracer'; id; plus: NodeId; step: NodeId; mode: 'two' | 'npn'; ohms: number; durationS: number }`(`TracerSpec`。− は GND なので節点を持たない。GND へのつなぎは T292 のネットリストが受け持つ)。`src/sim/tracer.ts` にまとめる。
  - **+**: 起電力 e(t) と内部抵抗 `ohms` のノートン等価(+ と GND の間)。+ から外へ流れ出る電流を `currents['<id>:i']` に記録する。
  - e(t)(T = `durationS`、u = 区間の中の位置 0〜1、`TRACER_VOLTS` = 10):
    - `two`: t/T を u として、0 → +10(u = 0.25)→ 0(0.5)→ −10(0.75)→ 0(1)の三角波
    - `npn`: T を `TRACER_STEPS` = 5 つに分け、区間 k(= min(4, floor(5t/T)))の中で 10·(1 − |2u − 1|)(0 → 10 → 0)
  - **B**: GND → B へ電流源 I_B と、B–GND に 100 MΩ(`TRACER_STEP_SHUNT_OHMS`)。`two` は I_B = 0、`npn` は区間 k で (k + 1) × `TRACER_STEP_AMPS`(= 10 µA)。
  - ショートの判定には入れない(内部抵抗が 100 Ω 以上なので 0.1 A を超えない)。
- **線に切り分ける純粋な関数**: `tracerCurves(sim: SimResult, spec: TracerSpec): IvCurve[]`。`IvCurve { baseAmps: number | null; v: Float64Array; i: Float64Array }`(v = + の電位、i = `<id>:i`)。`two` は全体を 1 本(`baseAmps: null`)、`npn` は区間ごとに 5 本(`baseAmps` = その区間の I_B)。区間の境目のステップは前の区間に入れない(時刻 t が kT/5 ≤ t < (k+1)T/5)。
- `createStepper` も型が通るようにする(`update` は `mode`・`ohms` を差し替えるだけ。その場で鳴らすでは使わない)。
- `ElementSpec` を網羅している所(`board/potential.ts` など)は型が通る分だけ直す(辺は plus–GND・step–GND)。盤の部品は T292。
- `docs/arch/sim.md` の 3.3 の表に `tracer` を足し、`tracerCurves` を書く。

## テスト(`src/sim/tracer.test.ts`)
素子を直接組んだネットリストで、刻み 2e-4・T = 2 s。比べるのは `toBeCloseTo` か相対誤差。
- `two`・1 kΩ・+ にダイオード(カソードは GND): t = 0.5 で v = 0.79208、i = 9.2079 mA(= 9.3 V / 1010 Ω)。t = 1.5 で v = −10.000、i = 0(1e-6 A 未満)。
- `two`・1 kΩ・LED: t = 0.5 で v = 2.07921、i = 7.9208 mA(= 8 V / 1010 Ω)。
- `two`・1 kΩ・ツェナー 5.1 V: t = 1.5 で v = −5.10978、i = −4.8902 mA(= −4.9 V / 1002 Ω)。
- `two`・1 kΩ・抵抗 2.2 kΩ: t = 0.5 で v = 6.8750、i = 3.1250 mA(相対 1e-3)。
- `two`・100 Ω・ダイオード: t = 0.5 で i = 84.545 mA(= 9.3 V / 110 Ω。相対 1e-3)。
- `npn`・1 kΩ・NPN(コレクタ = +、ベース = B、エミッタ = GND): `tracerCurves` が 5 本、`baseAmps` が 10・20・30・40・50 µA。k 本目のいちばん大きい v で i = (k + 1) mA(相対 2e-3)、v = 10 − (k + 1) = 9・8・7・6・5 V(±0.02)。
- `npn`・100 Ω: k 本目のいちばん大きい v = 9.9・9.8・9.7・9.6・9.5 V(±0.02)。
- `two` は `tracerCurves` が 1 本で `baseAmps` が null、点の数 = ステップの数。

## 受け入れ基準
- [ ] 上のテストが通る
- [ ] 全面の想定解と通しのテストの数字が変わらない
- [ ] `npm run check` が成功し、触ったファイルが 400 行以下

## 対象外
- 盤の部品・記号・設定のシート・GND へのつなぎ(T292)、グラフ(T293)
- PNP・FET、段の数や刻みを選ぶこと

## 実装メモ
- `src/sim/tracer.ts` に定数・`tracerStep`/`tracerEmf`/`tracerBaseAmps`(時刻だけで決まる。状態なし)・`stampTracer`・`tracerAmps`・`tracerCurves` をまとめた。`stepper.ts` は呼ぶだけ(353 行)。
- 段の番号は floor(5t/T + 1e-9)(丸めで境目が前の段に入らないように)。t = T の端は最後の段。`tracerCurves` も同じ `tracerStep` で切る(2 端子は常に 1 本)。
- 型の網羅は `sim/shape.ts`(端子 plus・step)と `board/potential.ts`(辺は plus–GND・step–GND)だけ。盤の部品・GND へのつなぎ・`sameShape` で見る端子は T292 が使う。
- テストの数値(ダイオード 0.79208 V・9.2079 mA、NPN の 1〜5 mA など)は仕様どおりで一発で通った。境目: 段 0 は 2000 点、段 4 は終わりの端を含む 2001 点。
