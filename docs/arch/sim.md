# アーキテクチャ 3 節 シミュレータ(src/sim)

`docs/architecture.md` から分けた節。節の番号はそのまま(チケットの「8.5」などはこの番号)。いま守る決まりは architecture.md の 10 節。

## 3. シミュレータ(src/sim)

### 3.1 方式

- 設計書の MNA を、**電源をノートン等価に置き換えた節点解析**として実装する。未知数は節点電圧だけ(接地 = 節点 0 は未知数に含めない)。
  - 電池・交流電源は「起電力 V と内部抵抗 r = 0.1 Ω の直列」= 「電流源 V/r と コンダクタンス 1/r の並列」。電圧源の枝がないので行列は特異になりにくい。
  - 電源の電流(正極から外へ流れ出る向き) = (V − (v₊ − v₋)) / r。
- 時間発展は後退オイラー法。Δt は既定 1 ms。面ごとに `StageDef.dtS`(1e-3・5e-4・2e-4・1e-4)で細かくできる(T42)。グラフ・判定・診断は 200 点に間引いた値と `sim.times` を使うので Δt に依らない。
- 行列は密行列。節点数は最大でも 30 程度なので、毎ステップ組み立てて LU 分解してよい(最適化は不要)。
- すべての節点に 1e-12 S を接地へ付ける(gmin)。

### 3.2 時刻の約束

- ステップ n = 0, 1, …, S。S = round(duration / Δt)。tₙ = n·Δt。
- n = 0 から後退オイラーで解く。コンデンサの「直前の電圧」は n = 0 のとき 0 V(全コンデンサ未充電で開始)。
- スイッチの状態は、時刻 tₙ + 1e-9 以下のイベントをすべて適用した状態。
- 熱雑音(T139): `SimOptions.thermalNoise` があると、各抵抗に電流源(標準偏差 √(2kT/(R·dt)))を並列に足す(10 章)。
- 雑音(T138): `wave: 'noise'` のとき主な波は `bandNoise(seed ?? 1, amplitude, hz, t)`(`src/sim/noise.ts`。`mix32`・`noiseGauss(stream, k)`・`NOISE_POINTS_PER_HZ` = 4 も export。t と seed だけで決まる)。offset・extra は足す。
- 信号源(`acSource`)の起電力は `offset + amplitude·w(hz·tₙ) + extra.amplitude·sin(2π·extra.hz·tₙ)`(T43。`src/sim/source.ts` の `sourceEmf`)。`w` は周期 1・振れ幅 ±1 の波(`waveShape`): sine = sin(2πx)、square = (x + 1e-9) の小数部が 0.5 未満なら +1・それ以外 −1(t = 0 で +1)、triangle = 0 から上がり 1/4 周期で +1・3/4 周期で −1。wave 省略は sine、offset 省略は 0。

### 3.3 素子モデル

| kind | 端子 | モデル |
| --- | --- | --- |
| `resistor` | a, b | コンダクタンス 1/R |
| `battery` | pos, neg | ノートン等価、r = 0.1 Ω |
| `acSource` | pos, neg | ノートン等価、r = 0.1 Ω、起電力は 3.2 の信号源の式(正弦波・方形波・三角波・混ざった波) |
| `capacitor` | a, b | コンダクタンス C/Δt と電流源 (C/Δt)·v_prev。電流(a→b)= C·(v_n − v_{n−1})/Δt(n = 0 の直前は 0 V)を `currents` に記録(T65) |
| `inductor` | a, b | コンダクタンス Δt/L と、a→b へ流す電流源 i_prev(T44)。解いたあと i_n = i_prev + (Δt/L)·(v_a − v_b)。初期電流 0。電流(a→b)を `currents` に記録 |
| `switch` | a, b | 閉 = 1 mΩ、開 = 1 GΩ。初期は開。電流(a→b)を記録(T65) |
| `spdt` | common, a, b | common–a と common–b の 2 つのスイッチ。初期は common–a が閉。common → a・common → b の電流を `<id>:a`・`<id>:b` に記録(T65) |
| `diode` | anode, cathode | 区分線形。オン: 0.7 V の起電力 + 10 Ω(ノートン等価)。オフ: 開放。電流(アノード → カソード)を `currents` に記録 |
| `led` | anode, cathode | ダイオードと同じ 2 状態で、降下 2.0 V・オン抵抗 10 Ω(T46)。電流を記録 |
| `zener` | anode, cathode | オフ・順(ダイオードと同じ 0.7 V + 10 Ω)・降伏(カソード → アノードへ (v_ka − vz)/2 Ω)(T46)。電流(アノード → カソード。降伏中は負)を記録 |
| `npn` | base, collector, emitter | 区分線形の 3 状態(T47)。遮断: 何も書かない。能動: B–E は 0.7 V + 10 Ω、C → E に β·(v_BE − 0.7)/10 の電圧制御電流源(β = 100)。飽和: B–E は同じ、C–E は 0.2 V + 1 Ω。コレクタ・ベースへ流れ込む電流を `<id>:c`・`<id>:b` に記録 |
| `pnp` | base, collector, emitter | NPN の電圧・電流の向きを全部逆にしたもの(T100。`src/sim/pnp.ts`)。能動: E–B は 0.7 V + 10 Ω、E → C に β·(v_EB − 0.7)/10。飽和: E–B は同じ、E–C は 0.2 V + 1 Ω。記録は NPN と同じくコレクタ・ベースへ**流れ込む**電流 `<id>:c`・`<id>:b`(導通中は負) |
| `nmos` / `pmos` | gate, drain, source | FET(T101。`src/sim/mos.ts`)。区分線形の 3 状態 off・sat・lin(V_th = 2 V、gm = 1 S)。ゲートに電流は流れない。s = N +1・P −1、v_GS = s·(v_G − v_S)、v_DS = s·(v_D − v_S)、v_ov = v_GS − 2。off: 何も書かない。sat: N はドレイン → ソースに gm·v_ov(P はソース → ドレイン)。lin: ドレイン–ソースに 1/gm = 1 Ω。ドレインへ**流れ込む**電流(off 0、sat s·gm·v_ov、lin s·gm·v_DS。P の導通中は負)を `<id>:d` に記録 |
| `opamp` | plus, minus, out | 区分線形の 3 状態(T48)。電源は内蔵とみなし、出力は GND に対して出す。入力に電流は流れない。線形: out–GND に 1 Ω と、GND → out に A·(v₊ − v₋)/1 Ω の電圧制御電流源(A = 1e5)。上: out–GND に 1 Ω と +9 V/1 Ω の電流源。下: −9 V。オペアンプから out へ流れ出る電流 (目標 − v_out)/1 Ω(目標は線形 A·(v₊ − v₋)・上 +9・下 −9)を `<id>:out` に記録(T65) |
| `gate` | inputs[], out | 論理ゲート(T116。`src/sim/gate.ts`)。`op` は `'and' \| 'or' \| 'not' \| 'nand' \| 'nor' \| 'xor'`(`GateOp`。`not` は入力 1 本で、入力が 0 なら 1)。電源は内蔵 5 V とみなし、出力は GND に対して出す。入力に電流は流れない(つないでいない入力は gmin で 0 V = 0)。状態 low・high: out–GND に 1/10 Ω と、high なら GND → out に 5/10 A の電流源。ゲートから out へ流れ出る電流 (目標 5 V か 0 V − v_out)/10 Ω を `<id>:out` に記録 |
| `transformer` | p1, p2, s1, s2, ratio | 結合コイル(T188。`src/sim/transformer.ts`)。p1–p2 が一次・s1–s2 が二次、**p1 と s1 が巻き始め(点)**。`ratio` = 巻数比 n(一次 : 二次 = n : 1)。L1 = `XF_PRIMARY_H` = 10 H、L2 = L1/n²、M = k·√(L1·L2)(k = `XF_COUPLING` = 0.999)、R1 = `XF_PRIMARY_OHMS` = 100 Ω、R2 = R1/n²(巻線抵抗は式に含め、内部節点は作らない)。後退オイラー: A = L/Δt + diag(R1, R2)、Γ = A⁻¹、H = Γ·L/Δt、i_n = H·i_prev + Γ·v_n(i1 は p1 → p2、i2 は s1 → s2)。Γ・H は `simulate` の始めに素子ごと 1 回(`transformerModel`)。スタンプは行 p1・p2 に ±(Γ11·v1 + Γ12·v2)、行 s1・s2 に ±(Γ12·v1 + Γ22·v2)(`stampTransformer`)と電流源 H·i_prev。状態は `transient.ts` が持つ(`DeviceBank` には入れない)。p1 へ流れ込む電流を `<id>:p`、s1 へ流れ込む電流を `<id>:s`(負荷へ出しているときは負)に記録。直流は通らず、一次と二次は電気的につながらない(gmin で解ける) |
| `ammeter` | a, b | 1 mΩ の抵抗。a→b の電流を記録する |

注(T194): 部品の `speaker`(スピーカー)に専用の素子はない。`boardToNetlist` が `{ kind: 'resistor', id, a, b, ohms: SPEAKER_OHMS }`(`src/board/speaker.ts`、8 Ω)にするだけで、シミュレータは変えない。

状態を持つ素子の反復(T42。`src/sim/devices.ts`): ダイオードなど「状態ごとに線形な素子」は `StatefulModel` で表し、`DeviceBank` が 1 ステップの中で「今の状態でスタンプ → 解く → `next` で矛盾を調べて切り替える」を収束するまで繰り返す。前ステップの状態から始める。上限は `MAX_DEVICE_ITERATIONS` = 40 回。収束しなければ最後に解いた状態のまま進め、`warnings` に 1 件(`devices did not converge at t=…`)記録する。

```ts
interface StatefulModel<E extends ElementSpec, S extends string> {
  initial: S;
  stamp(sys: System, el: E, state: S): void;
  next(el: E, state: S, v: (node: NodeId) => number, history: readonly S[]): S; // 矛盾していれば移る先、なければ state
  flip: 'all' | 'one';               // 矛盾した素子をいっせいに切り替えるか、1 回の反復で 1 個だけか
  priority?(from: S, to: S): number; // 'one' のとき小さいほど先。同じなら素子の並び順。省略時 0
  current?(el: E, state: S, v): number; // 記録する電流(T46)。省略した素子は currents に入れない
  terminalCurrents?: { suffixes: readonly string[]; of(el, state, v): number[] }; // 複数の電流を `<id>:<suffix>` で記録(T47)
}
type DeviceKind = 'diode' | 'led' | 'zener' | 'npn' | 'pnp' | 'nmos' | 'pmos' | 'opamp' | 'gate'; // 新しい素子はここと MODELS に足す
class DeviceBank {                   // constructor(elements, models: Partial<ModelTable> = MODELS)。models はテストで差し替える用(書いていない kind は MODELS)
  beginStep(): void; stamp(sys): void;
  propose(v): { index: number; to: string }[]; apply(changes): void; states(): Record<string, string>;
  currentIds(): string[]; currents(v): [key: string, amps: number][]; // current(キー = id)・terminalCurrents(キー = `<id>:<suffix>`)を持つ素子
}
```

- `history` はそのステップで通った状態(ステップ開始時の状態から順に。最後が今の状態)。オペアンプの「同じ飽和に 2 回目に入るなら線形」のような規則に使う。
- `'one'` はモデルごとに 1 個(ダイオードの `'all'` と、トランジスタの `'one'` が同じ回路にあれば、ダイオードは全部・トランジスタは 1 個を同じ反復で切り替える)。
- ダイオード(`diodeModel`): 状態 `'off' | 'on'`、初期 `'off'`、`'all'`。「オンなのに電流 < 0 → オフ」「オフなのに電圧 > 0.7 V → オン」。
- LED(`ledModel`、T46): ダイオードと同じ規則で、しきい値が 2.0 V。
- ツェナー(`zenerModel`、T46): 状態 `'off' | 'forward' | 'breakdown'`、初期 `'off'`、`'all'`。「オフ: v_ak > 0.7 → 順、v_ka > vz → 降伏」「順: 電流 < 0 → オフ」「降伏: 逆向きの電流 < 0 → オフ」。
- トランジスタ(`npnModel`、T47): 状態 `'cutoff' | 'active' | 'saturation'`、初期 `'cutoff'`、`'one'`(`priority` は遮断へが 0・それ以外 1 なので、遮断への切り替えを先にする)。「遮断: v_BE > 0.7 → 能動」「能動: I_B < 0 → 遮断、v_CE < 0.2 → 飽和」「飽和: I_B < 0 → 遮断、I_C > β·I_B → 能動」(I_B = (v_BE − 0.7)/10、I_C は能動で β·I_B・飽和で (v_CE − 0.2)/1)。定数は `stamps.ts` の `NPN_BETA` = 100・`NPN_VCE_SAT` = 0.2・`NPN_SAT_OHMS` = 1。
- PNP(`pnpModel`、T100。`src/sim/pnp.ts`): NPN と同じ 3 状態・初期 `'cutoff'`・`'one'`・同じ `priority`・同じ定数で、**別のオブジェクト**(`'one'` はモデルごとなので、NPN 1 個と PNP 1 個を同じ反復で切り替えうる)。「遮断: v_EB > 0.7 → 能動」「能動: I_B < 0 → 遮断、v_EC < 0.2 → 飽和」「飽和: I_B < 0 → 遮断、I_C > β·I_B → 能動」。ここの I_B = (v_EB − 0.7)/10・I_C(能動 β·I_B、飽和 (v_EC − 0.2)/1)は端子から**流れ出る**向きで、記録はその符号を反転したもの。
- FET(`mosModel`、T101。`src/sim/mos.ts`): 状態 `'off' | 'sat' | 'lin'`、初期 `'off'`、`'one'`、`priority` は off へが 0・それ以外 1。**`MODELS.nmos` と `MODELS.pmos` は同じオブジェクト**(`'one'` はモデルごとに 1 個なので、CMOS の N と P が同じ反復で同時に切り替わらない)。「v_ov ≤ 0 → off」「off: v_DS > v_ov なら sat・それ以外 lin」「sat: v_DS < v_ov → lin」「lin: v_DS > v_ov → sat」。`mosDrainCurrent(el, state, v)` が記録の式。定数は `stamps.ts` の `MOS_VTH` = 2・`MOS_GM` = 1。型 `MosSpec`・`MosState`。
- 論理ゲート(`gateModel`、T116。`src/sim/gate.ts`): 状態 `'low' | 'high'`、初期 `'low'`、**`'one'`**(NAND を 2 つ交差させたラッチが行き来しないように)、`priority` なし(素子の並び順)。`next` は入力の電圧 > `GATE_VTH` = 2.5 V を 1 として `gateLogic(op, bits)` を計算し、1 なら high・0 なら low(`gateTarget(el, v)`)。遅れはない。反転が奇数個の輪は収束せず `devices did not converge` の警告になる(UI は `board/gates.ts` の `gateRingWarning` で盤の上端に出す)。`gateOutCurrent(el, state, v)` が記録の式。定数は `stamps.ts` の `GATE_VDD` = 5・`GATE_VTH` = 2.5・`GATE_OUT_OHMS` = 10。型 `GateSpec`・`GateState`。新しい op は `types.ts` の `GateOp` と `gateLogic` に足す。
- オペアンプ(`opampModel`、T48): 状態 `'linear' | 'high' | 'low'`、**初期 `'high'`**(全部 0 V から始まる発振器が動き出すように)、`'all'`。「線形: v_out > 9 → 上、< −9 → 下」「上・下: A·(v₊ − v₋) ≥ 9 → 上、≤ −9 → 下、それ以外 → 線形」。**移る先の飽和の状態がそのステップの `history` にすでにあれば(ステップ開始時の状態も数える)線形にする**(負帰還で上下を行き来しないように)。定数は `stamps.ts` の `OPAMP_GAIN` = 1e5・`OPAMP_OUT_OHMS` = 1・`OPAMP_VSAT` = 9。

ショート検出: 電池・交流電源の電流の絶対値が 1 A を超えた最初の時刻を `short` に記録する。計算は止めない。

火花(T44): どこかの節点の電圧の絶対値が 1000 V を超えた最初の時刻と電圧(絶対値)を `spark` に記録する。計算は止めない。判定には使わない。後退オイラーでは、電流 i が流れているインダクタを急に切ったときの電圧はおよそ i·L/Δt になる。

### 3.4 型

```ts
// src/sim/types.ts
export type NodeId = number; // 0 = 接地

export type SwitchEvent = { t: number; closed: boolean };
export type SpdtEvent = { t: number; to: 'a' | 'b' };

export type Wave = 'sine' | 'square' | 'triangle';
export interface SourceParams {       // T43。T138 で wave に 'noise'、seed?(0〜2147483647 の整数、省略は 1。noise のときだけ意味を持つ)を追加。PeriodicWave = Exclude<Wave, 'noise'>(waveShape の引数)
  amplitude: number;                  // V
  hz: number;
  wave?: Wave;                        // 省略は sine
  offset?: number;                    // V。省略は 0
  extra?: { amplitude: number; hz: number }; // 2 つ目の正弦波を足す(混ざった波)
}

export type ElementSpec =
  | { kind: 'resistor'; id: string; a: NodeId; b: NodeId; ohms: number }
  | { kind: 'battery'; id: string; pos: NodeId; neg: NodeId; volts: number }
  | ({ kind: 'acSource'; id: string; pos: NodeId; neg: NodeId } & SourceParams)
  | { kind: 'capacitor'; id: string; a: NodeId; b: NodeId; farads: number }
  | { kind: 'inductor'; id: string; a: NodeId; b: NodeId; henries: number } // T44
  | { kind: 'switch'; id: string; a: NodeId; b: NodeId; events: SwitchEvent[] }
  | { kind: 'spdt'; id: string; common: NodeId; a: NodeId; b: NodeId; events: SpdtEvent[] }
  | { kind: 'transformer'; id: string; p1: NodeId; p2: NodeId; s1: NodeId; s2: NodeId; ratio: number } // T188。p1・s1 が巻き始め(点)。ratio = 巻数比 n(一次 : 二次 = n : 1)
  | { kind: 'diode'; id: string; anode: NodeId; cathode: NodeId }
  | { kind: 'led'; id: string; anode: NodeId; cathode: NodeId }             // T46
  | { kind: 'zener'; id: string; anode: NodeId; cathode: NodeId; vz: number } // T46。vz = 降伏電圧
  | { kind: 'npn'; id: string; base: NodeId; collector: NodeId; emitter: NodeId } // T47
  | { kind: 'pnp'; id: string; base: NodeId; collector: NodeId; emitter: NodeId } // T100
  | { kind: 'nmos'; id: string; gate: NodeId; drain: NodeId; source: NodeId } // T101
  | { kind: 'pmos'; id: string; gate: NodeId; drain: NodeId; source: NodeId } // T101
  | { kind: 'opamp'; id: string; plus: NodeId; minus: NodeId; out: NodeId } // T48。出力は GND に対して出す
  | { kind: 'gate'; id: string; op: GateOp; inputs: NodeId[]; out: NodeId } // T116。GateOp = 'and' | 'or' | 'not' | 'nand' | 'nor' | 'xor'
  | { kind: 'ammeter'; id: string; a: NodeId; b: NodeId };

export interface Netlist {
  nodeCount: number; // 接地を含む節点の数。節点は 0 .. nodeCount-1
  elements: ElementSpec[];
}

export interface SimOptions {
  duration: number; // 秒
  dt?: number;      // 既定 1e-3
  recordFromS?: number; // T129: t ≥ recordFromS − dt/2 のステップだけを times・voltages・currents に入れる(計算は 0 から全ステップ。short・spark・warnings は同じ)。省略は全部
}

export interface SimResult {
  times: Float64Array;               // 長さ S+1
  voltages: Float64Array[];          // voltages[node][n]。node 0 は常に 0
  currents: Record<string, Float64Array>; // 電池・交流電源・電流計・インダクタ・ダイオード・LED・ツェナーの電流(要素 id → 時系列)。トランジスタは `<id>:c`・`<id>:b`(T47。コレクタ・ベースへ流れ込む向き。T100 の PNP も同じキー・同じ向きで、導通中は負)。FET(T101)は `<id>:d`(ドレインへ流れ込む向き。P の導通中は負)。トランス(T188)は `<id>:p`(p1 へ流れ込む)・`<id>:s`(s1 へ流れ込む。負荷へ出しているときは負)。T65 で抵抗・コンデンサ・スイッチ(a→b。可変抵抗は `<id>:aw`・`<id>:wb`)、切替スイッチの `<id>:a`・`<id>:b`(common → a・b)、オペアンプの `<id>:out`(out へ流れ出る向き)を足した。論理ゲート(T116)も `<id>:out`(ゲートから out へ流れ出る向き)
  short: { t: number; elementId: string; amps: number } | null;
  spark: { t: number; volts: number } | null; // T44。どこかの節点が初めて |v| > 1000 V になった時刻
  warnings: string[];
}

export function simulate(netlist: Netlist, options: SimOptions): SimResult;
```

```ts
// src/sim/source.ts(T43)
export const WAVES: readonly Wave[];
export function waveShape(wave: Wave, x: number): number;        // x は周期を単位にした位相
export function sourceEmf(p: SourceParams, t: number): number;   // 時刻 t の起電力
export function readSourceParams(v: unknown, path: string, fail: (path: string, msg: string) => never): SourceParams;
// 有限の数・hz > 0・wave は WAVES のどれか・extra も同じ、を調べる。不正なら fail(場所, 理由)。validateStage と セーブの読み込みが使う
```

```ts
// src/sim/probe.ts
export type Probe = { kind: 'voltage'; node: NodeId } | { kind: 'current'; elementId: string };
export function readProbe(result: SimResult, probe: Probe): Float64Array; // 全ステップ
export function sampleUniform(times: Float64Array, values: Float64Array, n?: number): Float64Array;
// n 既定 200。tᵢ = i·T/(n−1)(i = 0..n−1, T = 最後の時刻)に最も近いステップの値
```

```ts
// src/sim/sweep.ts(T131。周波数特性。純粋)
export const SWEEP_SETTLE = 15, SWEEP_MEASURE = 5, SWEEP_PPP = 200; // 待つ周期・測る周期・1 周期の点
export interface ResponsePoint { db: number; phaseDeg: number } // 利得 [dB]・位相 [度](−180〜180)
export function responseAt(netlist: Netlist, probes: Probe[], hz: number, amplitude: number): ResponsePoint[];
// simulate(netlist, { duration: 20 / hz, dt: 1 / (200·hz) }) の後ろ 5 周期(ステップ 3001〜4000)で、測定点ごとに
// s = Σ y·sin(2πft)・c = Σ y·cos(2πft)、振幅 = 2√(s² + c²) / 1000、位相 = atan2(c, s)。db = 20·log10(振幅 / amplitude)。
// netlist は呼ぶ側がその周波数の正弦波の信号源で作る(stages/labSweep.ts の sweepNetlist)。
export function sweepFrequencies(fMin: number, fMax: number, perDecade = 10): number[]; // fMin·10^(k/10)、両端を含む
```

### 3.5 内部関数(T02 で実装済み)

```ts
// src/sim/linalg.ts
export class SingularMatrixError extends Error {}
export function solveLinear(A: Float64Array[], b: Float64Array): Float64Array; // 入力は書き換えない

// src/sim/stamps.ts — 節点 k は行・列 k-1。節点 0 は書かない。`settings`(T91)は観測時間・盤の大きさ(`parseLabSettings` で読み、候補外は捨てる。`saveLabSettings(save, settings)` で書く。`saveLabBoard` は settings を残す)
export const SOURCE_RESISTANCE = 0.1, AMMETER_RESISTANCE = 1e-3, GMIN = 1e-12;
export interface System { G: Float64Array[]; b: Float64Array }
export function createSystem(nodeCount: number): System;
export function stampConductance(sys, a, b, g): void;
export function stampCurrent(sys, from, to, amps): void; // from から引いて to へ流し込む
export function stampGmin(sys): void;
export function stampResistor(sys, a, b, ohms): void;
export function stampSource(sys, pos, neg, volts): void; // 電池・交流電源のノートン等価
export function stampAmmeter(sys, a, b): void;
// T03 で追加
export const SWITCH_CLOSED_OHMS = 1e-3, SWITCH_OPEN_OHMS = 1e9;
export function stampCapacitor(sys, a, b, farads, dt, vPrev): void; // C/Δt と b→a の電流源 (C/Δt)·v_prev
export function stampSwitch(sys, a, b, closed): void;
export function stampSpdt(sys, common, a, b, to: 'a' | 'b'): void;
export function stampDiode(sys, anode, cathode, on: boolean): void; // オン: 0.1 S と 0.07 A、オフ: 何も書かない
// T46 で追加
export const LED_VF = 2.0, LED_ON_OHMS = 10, ZENER_BREAKDOWN_OHMS = 2;
export function stampDrop(sys, from, to, vf, ohms): void; // from → to へ (v_from − v_to − vf)/ohms を流す枝(1/ohms と to → from の電流源 vf/ohms)
export function diodeCurrent(vAnodeCathode: number, on: boolean): number; // オンなら (v − 0.7)/10、オフなら 0
// T44 で追加
export function stampInductor(sys, a, b, henries, dt, iPrev): void; // Δt/L と a→b の電流源 i_prev
export function inductorCurrent(henries, dt, iPrev, vab): number;   // i_prev + (Δt/L)·vab
// T42 で追加
export function stampVccs(sys, from, to, p, q, gm): void; // 電流 gm·(v_p − v_q) を from から引き出し to へ流し込む(行列は非対称)
// T101 で追加
export const MOS_VTH = 2, MOS_GM = 1; // FET のしきい値 [V]・相互コンダクタンス [S](lin は 1/gm Ω)
// T116 で追加
export const GATE_VDD = 5, GATE_VTH = 2.5, GATE_OUT_OHMS = 10; // 論理ゲートの内蔵電源 [V]・入力のしきい値 [V]・出力抵抗 [Ω]
```

`simulate` は最初に全素子を検証し(節点の範囲外は `Error`、未実装の kind は `Error('not implemented: <kind>')`)、ステップごとに `createSystem` → スタンプ → `solveLinear` で解く。`short` は電池・交流電源の電流が初めて 1 A を超えたステップで記録する(`amps` は絶対値)。スイッチのイベントは配列の順序によらず、時刻の昇順に適用する。ダイオードは区分線形(`DeviceBank` で状態を最大 40 回反復)。
