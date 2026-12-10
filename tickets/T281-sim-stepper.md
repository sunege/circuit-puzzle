# T281: シミュレータを 1 刻みずつ進められるようにする

## 目的
シンセのキット(フェーズ 3.58)で、弾いたその場で音を鳴らすための土台。今の `simulate` は全ステップを一度に計算して配列で返すだけなので、**状態を持ったまま 1 刻みずつ進め、途中でスイッチや値を変えられる** `createStepper` を作る。`simulate` はその上に作り直し、結果は今と 1 ビットも変えない。仕様は `docs/spec.md` の「シンセのキット(フェーズ 3.58)」。

## 読むもの
- `docs/spec.md` の「シンセのキット(フェーズ 3.58)」の最初の 2 項目
- `docs/arch/sim.md` の 3.1〜3.3
- `src/sim/transient.ts`(全部。280 行)・`src/sim/types.ts`

## 作るもの
- 新しいファイル `src/sim/stepper.ts`:
  ```ts
  export interface StepperOptions { dt: number; thermalNoise?: SimOptions['thermalNoise'] }
  export interface Stepper {
    readonly dt: number;
    /** 次に解くステップの番号(作った直後は 0)。直近に解いた時刻は (n − 1)·dt */
    readonly n: number;
    /** 1 刻み解く(今の simulate のループ 1 回分と同じ計算) */
    step(): void;
    /** 直近に解いた節点の電圧(0 = 接地は 0)。step の前は 0 */
    voltage(node: NodeId): number;
    /** 直近に解いた電流(キーは SimResult.currents と同じ)。ない id は 0 */
    current(id: string): number;
    /** スイッチを今から開け閉めする(次の step から効く。events より優先し、以後その素子の events は見ない) */
    setSwitch(id: string, closed: boolean): void;
    /** 形(素子の数・id・種類・端子の節点・節点の数)が同じなら、数値(抵抗・容量・起電力・遅延の長さを除く値)だけ差し替えて true。違えば何もせず false */
    update(netlist: Netlist): boolean;
    readonly short: SimResult['short'];
    readonly spark: SimResult['spark'];
    readonly warnings: readonly string[];
  }
  export function createStepper(netlist: Netlist, options: StepperOptions): Stepper;
  ```
- `simulate` は `createStepper` で 1 刻みずつ進め、`recordFromS` 以降を配列に写すだけにする(計算の本体を 2 か所に持たない)。
- `update` で差し替える数値: `resistor.ohms`・`capacitor.farads`・`inductor.henries`・`battery.volts`・`acSource` の起電力の値(params の振れ幅・高さなど)・`transformer.ratio`(差し替えたら `transformerModel` を作り直す)・状態を持つ素子の定数。コンデンサの電圧・インダクタの電流・素子の状態・遅延のバッファ・乗算器の起電力はそのまま引き継ぐ。`delay.seconds` が変わったら false(バッファの長さが変わるため)。
- `docs/arch/sim.md` に `createStepper` の節を足す(今の状態だけを短い箇条書きで)。

## 仕様
- `simulate` の戻り値(times・voltages・currents・short・spark・warnings)は、今のすべての呼び出しで今と同じ値(`toBe` で同じ)。
- 速さ: `npx vitest run src/stages` のかかる時間が、作業の前と比べて 10 % を超えて遅くならないこと(前後の時間を実装メモに書く)。1 刻みごとに配列やクロージャを作り直さない。
- `stepper.ts` も `transient.ts` も 400 行以下。

## テスト(`src/sim/stepper.test.ts`)
- RC(電池 5 V → 1 kΩ → 1 µF → 接地、刻み 1e-4・0.01 s)で、`createStepper` を 101 回 step した各ステップの電圧が `simulate` の配列と `toBe` で同じ。
- `setSwitch`: 電池 5 V → スイッチ → 1 kΩ → 1 µF。10 ステップ目の前に閉じると、9 ステップ目までコンデンサの電圧 0、10 ステップ目から増える。events に t = 0 で閉じる事象があっても、`setSwitch(id, false)` の後は開いたまま。
- `update`: 同じ RC で 50 ステップ進め、抵抗を 2 kΩ にした netlist で `update` → true。51 ステップ目のコンデンサの電圧が「51 ステップ目の直前の電圧から 2 kΩ で充電した 1 刻み」と一致(式で計算した値と `toBeCloseTo(…, 9)`)。素子を 1 つ足した netlist では false で、そのあとも元のまま進む。
- 遅延の長さを変えた netlist は false。
- ダイオードを含む回路(半波整流)・乗算器・遅延・トランスを含む回路で、`createStepper` の各ステップが `simulate` と同じ(各 1 つ)。

## 受け入れ基準
- [ ] 上のテストが通る
- [ ] 既存のテストがすべて今のまま通る(全面の想定解・通しのテストの数字が変わらない)
- [ ] `npx vitest run src/stages` の時間が 10 % を超えて遅くならない(実装メモに前後の時間)
- [ ] `npm run check` が成功し、触ったファイルが 400 行以下

## 対象外
- 鍵盤の素子(T282)、音を鳴らす仕組み(T284)
- 熱雑音の列を `update` で作り直すこと(抵抗の値を変えても熱雑音の強さは作ったときのまま。実装メモに一言)

## 実装メモ
- `createStepper` に `currentIds`(電流のキー一覧)を足した(`simulate` が結果の配列を作るため)。`terminals`・`validate` と `sameShape` は `src/sim/shape.ts`、`DeviceBank.replaceElements` を足した。`update` は素子の配列ごと差し替える(スイッチの events・信号源の波の形も新しい値になる)。`setSwitch` は `switch` だけ(`spdt` には効かない)。
- 電流は slot の `Float64Array` に書き、`simulate` は記録前(`r < 0`)のステップを写さない。ステップごとの `x`・`v` のクロージャは作らず 1 つを使い回す。
- 熱雑音の強さは作ったときの抵抗値のまま(`update` で作り直さない)。
- 速さ: `npx vitest run src/stages` は作業前 30.3 s、作業後 29.6 s・30.2 s(遅くなっていない)。`npm run check` は 249 ファイル・2556 テストが成功。
- テストの注意: 開いたスイッチ(1 GΩ)から漏れる電流で、閉じるまでのコンデンサの電圧は 1e-5 V ほどたまる(`toBeCloseTo(0, 4)`)。

