# T282: 鍵盤の素子とのこぎり波(シミュレータ)

## 目的
シンセのキットの「鍵盤」の中身をシミュレータの素子にする。押した鍵の高さの波を出す「音」と、押している間 9 V になる「ゲート」を持つ。弾いたその場で鳴らすときは、T281 の `Stepper` から鍵を押す・離す。仕様は `docs/spec.md` の「シンセのキット(フェーズ 3.58)」の「鍵盤の部品」。

## 読むもの
- `docs/spec.md` の「シンセのキット(フェーズ 3.58)」
- `docs/arch/sim.md` の 3.2・3.3 と、T281 で足した `createStepper` の節
- `tickets/done/T281-sim-stepper.md` の実装メモ、`tickets/done/T246-delay-sim.md` の実装メモ(素子を足したときに触った所)
- `src/sim/types.ts`・`src/sim/source.ts`(`waveShape`)・`src/sim/stepper.ts`・`src/sim/stamps.ts`

## 作るもの
- **のこぎり波**: `Wave`・`PeriodicWave` に `'saw'` を足す。`waveShape('saw', x)` = `2·frac(x + 0.5) − 1`(x = 0 で 0、周期の半ばで +1 から −1 へ落ちる。±1)。`acSource` でも使える。`readSourceParams` が読めるようにする。実験室の信号源の一覧に出すかは対象外(出さない)。
- **素子 `keyboard`**: `{ kind: 'keyboard'; id; out: NodeId; gate: NodeId; com: NodeId; wave: PeriodicWave; amplitude: number; hz: number; notes: KeyEvent[] }`。`export type KeyEvent = { t: number; hz: number | null }`(hz = 押した鍵の高さ、null = 離した)。
  - 今の鍵の状態は、時刻 tₙ + 1e-9 以下の `notes` をすべて当てた状態(スイッチと同じ約束)。初めは「押していない・高さは `hz`」。
  - **音**(out–com): 起電力 `amplitude · waveShape(wave, φₙ)`、内部抵抗 0.1 Ω のノートン等価(`acSource` と同じ)。位相 φ は φ₀ = 0、φₙ = φₙ₋₁ + f·dt(f は直前のステップの高さ。押していない間も直前の高さで進む)。高さを変えても位相が飛ばない(音がプツッと鳴らない)。
  - **ゲート**(gate–com): 押している間 9 V・離すと 0 V の起電力と、内部抵抗 `KEYBOARD_GATE_OHMS` = 100 Ω(ノートン等価)。
  - 電流を `<id>:out`・`<id>:gate`(端子から外へ流れ出す向き)に記録する。ショートの判定(1 A)は音の出力にだけ当てる(`acSource` と同じ。ゲートは 100 Ω なので 90 mA を超えない)。
- **Stepper に鍵を押す口**: `setKey(id: string, hz: number | null): void`(次の step から効く。以後その素子の `notes` は見ない)。T281 の `update` は `keyboard` の `wave`・`amplitude` を差し替える(位相・今の鍵はそのまま)。
- `src/board/potential.ts` など、`ElementSpec` を網羅している所は型が通る分だけ直す(盤の部品は T283)。
- `docs/arch/sim.md` の 3.2(位相の式)・3.3(表に `keyboard`)・`createStepper` の節を書き換える。

## テスト(`src/sim/keyboard.test.ts`)
- のこぎり波: `waveShape('saw', 0)` = 0、0.25 → 0.5、0.5 の直前 → ほぼ 1、0.5 → −1、0.75 → −0.5。
- 音: out に 1 kΩ、刻み 1e-5、`hz: 1000`・方形波・振れ幅 5・notes なし。ステップ 0〜49 は約 +5 V(内部抵抗で 1 kΩ に 4.9995 V)、ステップ 50〜99 は約 −4.9995 V(押していなくても鳴る)。
- 高さを変えても位相が続く: 正弦波・振れ幅 5・1000 Hz・out に 1 kΩ・刻み 1e-5、notes `[{ t: 0.00025, hz: 2000 }]`(ステップ 25 から 2000 Hz)。φₙ = φₙ₋₁ + fₙ₋₁·dt(fₙ₋₁ はステップ n − 1 で効いている高さ)なので、ステップ 25・26・27 の電圧が 5·sin(2π·0.25)・5·sin(2π·0.27)・5·sin(2π·0.29) に 1000/1000.1 を掛けた値と `toBeCloseTo(…, 6)`。
- ゲート: gate に 1 kΩ、notes `[{ t: 0.001, hz: 440 }, { t: 0.003, hz: null }]`、刻み 1e-4。t < 0.001 は 0 V、0.001 ≦ t < 0.003 は 9·1000/1100 = 8.1818 V、t ≧ 0.003 は 0 V。
- ゲートにコンデンサを直接(10 µF)つないでもショートにならない(`short` が null)。
- `setKey`: Stepper で 10 ステップ進めて `setKey(id, 880)`。次のステップからゲートが 9 V 側、位相の進みが 880 Hz 分。`setKey(id, null)` でゲートが 0 V、音は 880 Hz のまま鳴り続ける。
- `update` で波の形を正弦波 → 方形波に替えても位相が続く。

## 受け入れ基準
- [ ] 上のテストが通る
- [ ] 全面の想定解と通しのテストの数字が変わらない
- [ ] `npm run check` が成功し、触ったファイルが 400 行以下

## 対象外
- 盤の部品・記号・部品カード(T283)
- 和音、押し替えたときにゲートを一度落とすこと(レガートのまま)

## 実装メモ
- `src/sim/keyboard.ts` に型 `KeyboardSpec`・状態・`advanceKeyboard`(位相と起電力)・`stampKeyboard` をまとめ、`stepper.ts`(345 行)は呼ぶだけにした。位相は周期ごとに 0〜1 へ畳む(長く弾いても精度が落ちない)。
- `setKey(id, null)` で離すときの高さは、直前のステップで効いていた高さ(まだ step 前なら素子の `hz`)。
- 既存テスト 2 件(`source.test.ts`・`stages.test.ts`)が `saw` を「不正な波」の例にしていたので、`sawtooth` に替えた(拒むことの確認は同じ)。
- 型の網羅のため `board/potential.ts`(辺は out–com・gate–com)、`ui/format.ts`(「のこぎり波」)、`ui/board/symbols.ts`(信号源の印)を最小限触った。盤の部品・netlist 化は T283。`WAVES` に `saw` が入るが、実験室の信号源の一覧には出ていない(一覧は別)。
