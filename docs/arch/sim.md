# アーキテクチャ 3 節 シミュレータ(src/sim)

`docs/architecture.md` から分けた節。節の番号はそのまま(チケットの「8.5」などはこの番号)。いま守る決まりは architecture.md の 10 節。

## 3. シミュレータ(src/sim)

### 3.1 方式

- 電源をノートン等価に置き換えた**節点解析**。未知数は節点電圧だけ(接地 = 節点 0 は含めない)。
  - 電池・交流電源は「起電力 V と内部抵抗 r = 0.1 Ω の直列」= 「電流源 V/r と コンダクタンス 1/r の並列」。
  - 電源の電流(正極から外へ) = (V − (v₊ − v₋)) / r。
- 時間発展は後退オイラー法。Δt は既定 1 ms。面ごとに `StageDef.dtS`(1e-3・5e-4・2e-4・1e-4・1e-6・2e-7。1e-6・2e-7 はキャリアのある面。T219・T223)で細かくできる。グラフ・判定・診断は 200 点に間引いた値(envelope の判定は 200 区間ごとの最大・最小)と `sim.times` を使うので Δt に依らない。
- 密行列を毎ステップ組み立てて LU 分解する(節点数は最大 30 程度。最適化は不要)。
- すべての節点に 1e-12 S を接地へ付ける(gmin)。

### 3.2 時刻の約束

- ステップ n = 0..S。S = round(duration / Δt)。tₙ = n·Δt。n = 0 から後退オイラーで解く。コンデンサの「直前の電圧」は n = 0 のとき 0 V(未充電で開始)。
- スイッチの状態は、時刻 tₙ + 1e-9 以下のイベントをすべて適用した状態。
- 信号源(`acSource`)の起電力は `offset + amplitude·w(hz·tₙ + phase)·(1 + mod.depth·sin(2π·mod.hz·tₙ)) + extra.amplitude·(1 + extra.mod.depth·sin(2π·extra.mod.hz·tₙ))·sin(2π·extra.hz·tₙ)`(mod・extra.mod がなければ括弧は 1。AM は T218。雑音には mod を付けない)(`src/sim/source.ts` の `sourceEmf`)。`w` は周期 1・振れ幅 ±1 の波(`waveShape`): sine = sin(2πx)、square = (x + 1e-9) の小数部が `duty`(省略は 0.5。T389)未満なら +1・それ以外 −1、triangle = 0 から上がり 1/4 周期で +1・3/4 周期で −1、saw(T282)= 2·frac(x + 0.5) − 1(x = 0 で 0、周期の半ばで +1 から −1 へ落ちる)。wave 省略は sine、offset・phase 省略は 0(phase は周期単位。三角波を 0 s で谷から始めるなら −0.25。id 129)。
- 雑音(T138): `wave: 'noise'` のとき主な波は `bandNoise(seed ?? 1, amplitude, hz, t)`(`src/sim/noise.ts`。`mix32`・`noiseGauss(stream, k)`・`NOISE_POINTS_PER_HZ` = 4 も export。t と seed だけで決まる)。offset・extra は足す。
- ビット列(`wave: 'bits'`、T391): 主な波は `amplitude·bitAt(bits, hz·t)`(`bits` の x マス目が `'1'` なら +1、`'0'` なら −1。端まで来たらくり返す。マスの境目は方形波と同じ `SQUARE_EPS` のずらし。`hz` は 1 秒に進むマスの数)。offset・extra は足す。phase・duty は使わない。mod は付けない。`PeriodicWave` には入れない(`waveShape` は呼ばない)。
- はじいた音(`wave: 'pluck'`): 主な波は `amplitude·Σ_{k=1..6} (1/k)·e^(−t·√k/0.1)·sin(2π·k·hz·t)`(`pluckShape(hz, t)`、`PLUCK_HARMONICS` = 6・`PLUCK_DECAY_S` = 0.1。t < 0 は 0。t = 0 に 1 回はじくだけ)。offset・extra は足す。mod は付けない。
- 鍵盤(T282、`keyboard`)の鍵の状態は、時刻 tₙ + 1e-9 以下の `notes`(`{ t, hz: 高さ | null(離した) }`)をすべて当てた状態(スイッチと同じ約束)。初めは「押していない・高さ `hz`」。位相 φ は φ₀ = 0、φₙ = φₙ₋₁ + fₙ₋₁·Δt(fₙ₋₁ は直前のステップで効いていた高さ。押していない間も進み、高さを変えても飛ばない。周期ごとに 0〜1 へ畳む)。音の起電力 = `amplitude·waveShape(wave, φₙ)`。
- 熱雑音(T139): `SimOptions.thermalNoise` があると、各抵抗に電流源(標準偏差 √(2kT/(R·dt)))を並列に足す。

### 3.3 素子モデル

| kind | 端子 | モデル |
| --- | --- | --- |
| `resistor` | a, b | コンダクタンス 1/R |
| `battery` | pos, neg | ノートン等価、r = 0.1 Ω |
| `acSource` | pos, neg | ノートン等価、r = 0.1 Ω、起電力は 3.2 の式 |
| `capacitor` | a, b | コンダクタンス C/Δt と電流源 (C/Δt)·v_prev。電流(a→b)= C·(v_n − v_{n−1})/Δt を記録 |
| `inductor` | a, b | コンダクタンス Δt/L と a→b の電流源 i_prev。解いたあと i_n = i_prev + (Δt/L)·(v_a − v_b)。初期電流 0。電流(a→b)を記録 |
| `switch` | a, b | 閉 = 1 mΩ、開 = 1 GΩ。初期は開。電流(a→b)を記録 |
| `spdt` | common, a, b | common–a と common–b の 2 つのスイッチ。初期は common–a が閉。common → a・b の電流を `<id>:a`・`<id>:b` に記録 |
| `diode` | anode, cathode | 区分線形。オン: 0.7 V の起電力 + 10 Ω。オフ: 開放。電流(アノード → カソード)を記録 |
| `led` | anode, cathode | ダイオードと同じ 2 状態。降下 2.0 V・オン抵抗 10 Ω。電流を記録 |
| `zener` | anode, cathode | オフ・順(0.7 V + 10 Ω)・降伏(カソード → アノードへ (v_ka − vz)/2 Ω)。電流(アノード → カソード。降伏中は負)を記録 |
| `npn` | base, collector, emitter | 区分線形の 3 状態。遮断: 何も書かない。能動: B–E は 0.7 V + 10 Ω、C → E に β·(v_BE − 0.7)/10 の電圧制御電流源(β = 100)。飽和: B–E は同じ、C–E は 0.2 V + 1 Ω。コレクタ・ベースへ流れ込む電流を `<id>:c`・`<id>:b` に記録 |
| `pnp` | base, collector, emitter | NPN の電圧・電流の向きを全部逆にしたもの(`src/sim/pnp.ts`)。記録は NPN と同じく流れ込む電流 `<id>:c`・`<id>:b`(導通中は負) |
| `nmos` / `pmos` | gate, drain, source | FET(`src/sim/mos.ts`)。区分線形の 3 状態 off・sat・lin(V_th = 2 V、gm = 1 S)。ゲートに電流は流れない。s = N +1・P −1、v_GS = s·(v_G − v_S)、v_DS = s·(v_D − v_S)、v_ov = v_GS − 2。sat: N はドレイン → ソースに gm·v_ov(P は逆向き)。lin: ドレイン–ソース間に 1 Ω。ドレインへ流れ込む電流(off 0、sat s·gm·v_ov、lin s·gm·v_DS)を `<id>:d` に記録 |
| `opamp` | plus, minus, out | 区分線形の 3 状態。電源は内蔵とみなし、出力は GND に対して出す。入力に電流は流れない。線形: out–GND に 1 Ω と GND → out に A·(v₊ − v₋)/1 Ω の電流源(A = 1e5)。上: out–GND に 1 Ω と +9 V/1 Ω の電流源。下: −9 V。out へ流れ出る電流 (目標 − v_out)/1 Ω を `<id>:out` に記録 |
| `gate` | inputs[], out | 論理ゲート(`src/sim/gate.ts`)。`op` は `GateOp` = `'and' \| 'or' \| 'not' \| 'nand' \| 'nor' \| 'xor'`(`not` は入力 1 本)。電源は内蔵 5 V、出力は GND に対して出す。入力に電流は流れない(つないでいない入力は gmin で 0 V)。low・high: out–GND に 1/10 Ω、high なら GND → out に 5/10 A の電流源。out へ流れ出る電流を `<id>:out` に記録 |
| `multiplier` | x, y, out | 乗算器(`src/sim/stamps.ts` の `stampMultiplier`)。OUT = X·Y ÷ `MULTIPLIER_SCALE_V`(10)、上限 ±`OPAMP_VSAT`(9 V)、出力抵抗 `MULTIPLIER_OUT_OHMS`(1 Ω)。出力は GND に対して出す。入力に電流は流れない。**陽に解く**(`DeviceBank` には入れない): ステップ n の起電力 = `multiplierEmf`(直前のステップの v_x, v_y)(n = 0 は 0 V)なので、出力は入力より 1 ステップ遅れる。out–GND に 1 S と GND → out に e A。`stepper.ts` が次の e を持つ。out へ流れ出る電流 (e − v_out)/1 Ω を `<id>:out` に記録。負帰還の中に入れると 1 ステップ遅れで暴れることがある |
| `delay` | inp, out, seconds | 遅延の IC。OUT = τ 秒前の入力、上限 ±`OPAMP_VSAT`、出力抵抗 1 Ω、出力は GND に対して出す(入力に電流は流れない)。**陽に解く**: 遅れのステップ数 D = max(1, round(seconds / dt))(割り切れないときは丸める)。長さ D の輪のバッファ(初めは 0)を素子ごとに持ち、ステップ n の起電力 = `delayEmf(buf[n mod D])`(n < D は 0 V)、解いたあと buf[n mod D] = v_inp。スタンプは `stampMultiplier` と同じ。`<id>:out` に (e − v_out)/1 Ω を記録 |
| `transformer` | p1, p2, s1, s2, ratio | 結合コイル(`src/sim/transformer.ts`)。p1–p2 が一次・s1–s2 が二次、**p1 と s1 が巻き始め(点)**。`ratio` = 巻数比 n(一次 : 二次 = n : 1)。L1 = `XF_PRIMARY_H` = 10 H、L2 = L1/n²、結合 k = `XF_COUPLING` = 0.999、巻線抵抗 `XF_PRIMARY_OHMS` = 100 Ω(二次は /n²)。係数は `createStepper` の始めに素子ごと 1 回(`transformerModel`)、スタンプは `stampTransformer`。状態は `stepper.ts` が持つ(`DeviceBank` には入れない。`update` で ratio が変わったら `transformerModel` を作り直す)。p1・s1 へ流れ込む電流を `<id>:p`・`<id>:s`(負荷へ出しているときは負)に記録。直流は通らず、一次と二次は電気的につながらない |
| `keyboard` | out, gate, com | 鍵盤(`src/sim/keyboard.ts`、T282。シンセのキット)。`wave`(`PeriodicWave`)・`amplitude`・`hz`(初めの高さ)・`notes: KeyEvent[]`(3.2)。**音**(out–com): 起電力は 3.2 の式、内部抵抗 0.1 Ω(`acSource` と同じノートン等価)。**ゲート**(gate–com): 押している間 `KEYBOARD_GATE_VOLTS` = 9 V・離すと 0 V、内部抵抗 `KEYBOARD_GATE_OHMS` = 100 Ω(コンデンサへ直接つないでもショートにならない)。状態(位相・直前の高さ)は `stepper.ts` が持つ(`DeviceBank` には入れない)。端子から外へ流れ出る電流を `<id>:out`・`<id>:gate` に記録。ショート(1 A)は音の `<id>:out` にだけ当てる |
| `tracer` | plus, step | カーブトレーサー(`src/sim/tracer.ts`、T291。カーブトレーサーのキット)。`mode`(`'two' \| 'npn'`)・`ohms`(内部抵抗)・`durationS`(観測時間 T)。**− は GND**(節点を持たない)。**+**(plus–GND): 起電力 e(t) と内部抵抗 `ohms` のノートン等価。`two` は t/T を u として 0 → +`TRACER_VOLTS`(10 V。u = 0.25)→ 0(0.5)→ −10 V(0.75)→ 0(1)の三角波。`npn` は T を `TRACER_STEPS` = 5 つに分け、段 k = min(4, floor(5t/T))の中で 0 → 10 V → 0 の山(`tracerStep`・`tracerEmf`)。**B**(step–GND): `npn` は段 k で (k + 1) × `TRACER_STEP_AMPS`(10 µA)の電流を GND → B へ流し、`two` は 0 A。B–GND に 100 MΩ(`TRACER_STEP_SHUNT_OHMS`)。状態は持たない(時刻だけで決まる)。+ から外へ流れ出る電流を `<id>:i` に記録。ショートの判定には入れない。盤の部品・GND へのつなぎは T292 |
| `pen` | x, y | お絵かきペン(`src/sim/pen.ts`、T296。お絵かきのキット)。`points`(格子点の列 `readonly (readonly [number, number])[]`。値がそのまま電圧 [V]、1 マス = 1 V)・`loops`(観測時間 `durationS` の間の周の数)。**− は GND**(節点を持たない)。**X**(x–GND)・**Y**(y–GND): それぞれ起電力 `penPoint` の x・y と内部抵抗 `SOURCE_RESISTANCE`(0.1 Ω)のノートン等価。状態は持たない(時刻だけで決まる)。端子から外へ流れ出る電流を `<id>:x`・`<id>:y` に記録。ショート(1 A)は信号源と同じく両方に当てる。`update` は `points`・`loops` を差し替える(その場で鳴らすでは使わない)。盤の部品・GND へのつなぎは T297 |
| `ammeter` | a, b | 1 mΩ の抵抗。a→b の電流を記録する |

**`tracerCurves(sim, spec)`**(`src/sim/tracer.ts`、T291): `simulate` の結果を I-V の線に切り分ける純粋な関数。`IvCurve { baseAmps: number | null; v: Float64Array; i: Float64Array }`(v = `sim.voltages[plus]`、i = `sim.currents['<id>:i']`)の配列を返す。`two` は全体 1 本(`baseAmps: null`)、`npn` は段ごとに 5 本(`baseAmps` = (k + 1)·10 µA)。時刻 t は kT/5 ≤ t < (k+1)T/5 の段 k に入る(境目のステップは次の段。終わりの端 t = T は最後の段)。

**`penPoint(points, loops, durationS, t)`**(`src/sim/pen.ts`、T296): お絵かきペンの時刻 t の位置 `[x, y]`(= X・Y の起電力 [V])。最後の点から最初の点へ閉じた折れ線(長さ L)に沿って、始点から frac(t·loops/durationS)·L だけ進んだ点(線分の中は直線で補う。周の境目の丸めは 1e-9 まで次の周に入れる)。点が 0 個なら (0, 0)、L = 0 なら最初の点。

- スピーカー(`speaker`)に専用の素子はない。`boardToNetlist` が `resistor`(`ohms: SPEAKER_OHMS` = 8 Ω、`src/board/speaker.ts`)にするだけ。
- 抵抗(a→b。可変抵抗は `<id>:aw`・`<id>:wb`)の電流も `currents` に入る。

#### 状態を持つ素子の反復(`src/sim/devices.ts`)

ダイオードなど「状態ごとに線形な素子」は `StatefulModel` で表す。`DeviceBank` が 1 ステップの中で「今の状態でスタンプ → 解く → `next` で矛盾を調べて切り替える」を収束するまで繰り返す(前ステップの状態から始める)。上限は `DeviceBank.maxIterations` = `MAX_DEVICE_ITERATIONS`(40)と `ITERATIONS_PER_GATE`(3)× 論理ゲートの数の大きいほう(ゲートは 1 回に 1 個しか切り替わらないため。実測で要るのは多くてゲート数の 1.72 倍)。一度収束しなかったら、以後のステップは 40 回に戻す(決まらない輪で計算が重くならないように)。収束しなければ最後の状態で進め、`warnings` に 1 件(`devices did not converge at t=…`)記録する。

```ts
interface StatefulModel<E extends ElementSpec, S extends string> {
  initial: S;
  stamp(sys: System, el: E, state: S): void;
  next(el: E, state: S, v: (node: NodeId) => number, history: readonly S[]): S; // 矛盾していれば移る先、なければ state
  settle?(el: E, state: S, v): S;   // どの素子も切り替えないときだけ呼ぶ。今の解があり得なければ移る先(T309。propose がこれを返して続ける)
  flip: 'all' | 'one';               // 矛盾した素子をいっせいに切り替えるか、1 回の反復で 1 個だけか
  group?: string;                   // 'one' のとき 1 個ずつ数える組の名前。同じ group はまとめて 1 個。省略時はモデルごと
  priority?(from: S, to: S): number; // 'one' のとき小さいほど先。同じなら素子の並び順。省略時 0
  oldestFirst?: true;               // 'one' のとき、priority がなければ、続けて矛盾している反復が多い素子ほど先(T338)。同じなら並び順
  current?(el: E, state: S, v): number; // 記録する電流。省略した素子は currents に入れない
  terminalCurrents?: { suffixes: readonly string[]; of(el, state, v): number[] }; // 複数の電流を `<id>:<suffix>` で記録
}
type DeviceKind = 'diode' | 'led' | 'zener' | 'npn' | 'pnp' | 'nmos' | 'pmos' | 'opamp' | 'gate'; // 新しい素子はここと MODELS に足す
class DeviceBank {                   // constructor(elements, models: Partial<ModelTable> = MODELS)。models はテストで差し替える用
  beginStep(): void; stamp(sys): void;
  propose(v): { index: number; to: string }[]; apply(changes): void; states(): Record<string, string>;
  currentIds(): string[]; currents(v): [key: string, amps: number][];
}
```

- `history` はそのステップで通った状態(開始時の状態から順に、最後が今の状態)。
- `'one'` は `group` ごとに 1 個(`group` がなければモデルごと。ダイオードの `'all'` とトランジスタの `'one'` が同じ回路にあれば、ダイオードは全部・トランジスタは 1 個を同じ反復で切り替える)。
- 各モデルは `src/sim/` の `diodeModel`・`ledModel`(ダイオード・LED。`'all'`)・`zenerModel`(`'all'`)・`npnModel`(`devices.ts`。`'one'`、`priority` は遮断へが 0・ほかは 1)・`pnpModel`(`pnp.ts`)・`mosModel`(`mos.ts`)・`gateModel`(`gate.ts`)・`opampModel`(`'all'`)。状態の遷移の規則はそれぞれのファイルを見る。
- NPN と PNP は同じ 3 状態・同じ定数(`NPN_BETA` = 100・`NPN_VCE_SAT` = 0.2・`NPN_SAT_OHMS` = 1)で**別のオブジェクト**だが、どちらも `group: 'bjt'` なので `'one'` の 1 個ずつは NPN と PNP を合わせて数える(同じ反復で同時に切り替わらない。同じ優先度なら素子の並び順)。遮断から能動へ移るとき、そのステップの `history` に `'active'` が 2 回以上あれば、能動を飛ばして**飽和**へ移す(正帰還で「能動 ⇄ 遮断」を行き来しないように。1 回で飽和へ移すとオペアンプ・プッシュプルのステージが合格しなくなる)。FET は **`MODELS.nmos` と `MODELS.pmos` が同じオブジェクト**(`group` がないので `'one'` はモデルごと。CMOS の N と P が同じ反復で同時に切り替わらない)。FET の記録は `mosDrainCurrent`、定数は `MOS_VTH`・`MOS_GM`。型 `MosSpec`・`MosState`。
- 論理ゲート: 状態 `'low' | 'high'`、`'one'`(NAND のラッチが行き来しないように)で `oldestFirst: true`(長く矛盾しているゲートから切り替え、同じ長さなら素子の並び順。ラッチを 2 つつないだ輪が部品の並びによらず動く。T338)。入力の電圧 > `GATE_VTH` = 2.5 V を 1 として `gateLogic(op, bits)` を計算(`gateTarget(el, v)`)。遅れはない。記録は `gateOutCurrent`。反転が奇数個の輪は収束せず `devices did not converge` の警告になる(UI は `board/gates.ts` の `gateRingWarning` で盤の上端に出す)。新しい op は `types.ts` の `GateOp` と `gateLogic` に足す。型 `GateSpec`・`GateState`。
- オペアンプ: 状態 `'linear' | 'high' | 'low'`、**初期 high**(0 V から始まる発振器が動き出すように)。**移る先の飽和の状態がそのステップの `history` にすでにあれば(開始時の状態も数える)線形にする**(負帰還で上下を行き来しないように)。ただし、どの素子も切り替えずに収束するとき、線形のまま出力が ±10 V を超えていれば飽和へ戻す(`settle`。T309。FET の貫通電流で電源が一瞬沈む反復で線形に固まり、出力が何 kV にもなるのを防ぐ)。定数 `OPAMP_GAIN` = 1e5・`OPAMP_OUT_OHMS` = 1・`OPAMP_VSAT` = 9。

#### 検出

- ショート: 電池・交流電源の電流の絶対値が 1 A を超えた最初の時刻を `short` に記録する。計算は止めない。
- 火花: どこかの節点の電圧の絶対値が 1000 V を超えた最初の時刻と電圧(絶対値)を `spark` に記録する。計算は止めない。判定には使わない(電流が流れているインダクタを急に切ると、電圧はおよそ i·L/Δt になる)。

### 3.4 型

```ts
// src/sim/types.ts
export type NodeId = number; // 0 = 接地
export type SwitchEvent = { t: number; closed: boolean };
export type SpdtEvent = { t: number; to: 'a' | 'b' };
export type Wave = 'sine' | 'square' | 'triangle' | 'saw' | 'noise' | 'pluck' | 'bits';
export type PeriodicWave = Exclude<Wave, 'noise' | 'pluck' | 'bits'>;   // waveShape の引数
export interface AmMod { depth: number; hz: number } // 振れ幅 × (1 + depth·sin(2π·hz·t))
export interface WaveParams { // 波 1 つ分
  amplitude: number;                  // V
  hz: number;
  wave?: Wave;                        // 省略は sine
  seed?: number;                      // 0〜2147483647 の整数、省略は 1。noise のときだけ意味を持つ
  offset?: number;                    // V。省略は 0
  phase?: number;                     // 位相のずれ(周期単位)。省略は 0
  duty?: number;                      // 方形波が上にいる割合(0 より大きく 1 より小さい)。省略は 0.5。方形波のほかでは使わない(T389)。`readSourceParams` が検証、`sameParams`(board/model.ts)も比べる
  bits?: string;                      // ビット列(wave: 'bits')の 0・1 の並び(2〜16 文字。1 は上、0 は下の電圧)。wave: 'bits' には必要。`readSourceParams` が検証、`sameParams` も比べる(T391)
  mod?: AmMod;                        // 振れ幅の変調(AM)。{ depth: 0〜1, hz: 音 }。noise・pluck・bits には付けない
}
export interface SourceParams extends WaveParams {
  extra?: WaveParams;                 // 合成波。主の波と同じ項目・同じ検証(波の形を省けば正弦波)。起電力 = 主の波 + 合成波
}
export type ElementSpec = /* kind ごとの union。kind と端子名は 3.3 の表のとおり(型の全文は types.ts)。各要素に id: string */;

export interface Netlist { nodeCount: number /* 接地を含む。節点は 0..nodeCount-1 */; elements: ElementSpec[] }

export interface SimOptions {
  duration: number;       // 秒
  dt?: number;            // 既定 1e-3
  recordFromS?: number;   // t ≥ recordFromS − dt/2 のステップだけを times・voltages・currents に入れる(計算は 0 から全ステップ。short・spark・warnings は同じ)。省略は全部
  thermalNoise?: { seed: number; kelvin?: number }; // kelvin 省略は 300
}

export interface SimResult {
  times: Float64Array;               // 長さ S+1
  voltages: Float64Array[];          // voltages[node][n]。node 0 は常に 0
  currents: Record<string, Float64Array>; // 要素 id(または `<id>:<端子>`)→ 時系列。キーは 3.3 の表の「記録」
  short: { t: number; elementId: string; amps: number } | null;
  spark: { t: number; volts: number } | null;
  warnings: string[];
}

export function simulate(netlist: Netlist, options: SimOptions): SimResult;
```

```ts
// src/sim/source.ts
export const WAVES: readonly Wave[];
export function waveShape(wave: PeriodicWave, x: number, duty?: number): number;  // x は周期を単位にした位相。duty は square だけ(省略 0.5)
export function sourceEmf(p: SourceParams, t: number): number;
export function readSourceParams(v: unknown, path: string, fail: (path: string, msg: string) => never): SourceParams;
// 有限の数・hz > 0・wave は WAVES のどれか・seed・extra・mod(depth は 0 以上 1 以下、hz は正、noise・pluck・bits に mod は不可、bits は 0・1 の 2〜16 文字で wave: 'bits' なら必須)も調べる。不正なら fail(場所, 理由)。validateStage とセーブの読み込みが使う
```

```ts
// src/sim/probe.ts
export type Probe = { kind: 'voltage'; node: NodeId } | { kind: 'current'; elementId: string };
export function readProbe(result: SimResult, probe: Probe): Float64Array; // 全ステップ
export function sampleUniform(times: Float64Array, values: Float64Array, n = 200, from = 0): Float64Array;
// tᵢ = i·T/(n−1) に最も近いステップの値(T = 最後の時刻。from を渡したときの扱いは probe.ts を見る)
```

```ts
// src/sim/sweep.ts(周波数特性。純粋)
export const SWEEP_SETTLE = 15, SWEEP_MEASURE = 5, SWEEP_PPP = 200; // 待つ周期・測る周期・1 周期の点
export interface ResponsePoint { db: number; phaseDeg: number } // 利得 [dB]・位相 [度](−180〜180)
export function responseAt(netlist: Netlist, probes: Probe[], hz: number, amplitude: number): ResponsePoint[];
// simulate(duration: 20 / hz, dt: 1 / (200·hz)) の後ろ 5 周期で、測定点ごとに sin・cos 成分から振幅と位相を出し、db = 20·log10(振幅 / amplitude)。
// netlist は呼ぶ側がその周波数の正弦波の信号源で作る(stages/labSweep.ts の sweepNetlist)。
export function sweepFrequencies(fMin: number, fMax: number, perDecade = 10): number[]; // fMin·10^(k/10)、両端を含む
```

### 3.5 内部関数

```ts
// src/sim/linalg.ts
export class SingularMatrixError extends Error {}
export function solveLinear(A: Float64Array[], b: Float64Array): Float64Array; // 入力は書き換えない

// src/sim/stamps.ts — 節点 k は行・列 k-1。節点 0 は書かない
export const SOURCE_RESISTANCE = 0.1, AMMETER_RESISTANCE = 1e-3, GMIN = 1e-12, SWITCH_CLOSED_OHMS = 1e-3, SWITCH_OPEN_OHMS = 1e9;
export const LED_VF = 2.0, LED_ON_OHMS = 10, ZENER_BREAKDOWN_OHMS = 2, MOS_VTH = 2, MOS_GM = 1, GATE_VDD = 5, GATE_VTH = 2.5, GATE_OUT_OHMS = 10, MULTIPLIER_SCALE_V = 10, MULTIPLIER_OUT_OHMS = 1;
export interface System { G: Float64Array[]; b: Float64Array }
export function createSystem(nodeCount: number): System;
// stampConductance・stampCurrent(from から引いて to へ)・stampVccs(from, to, p, q, gm。電流 gm·(v_p − v_q)。行列は非対称)・stampDrop(from, to, vf, ohms)・stampGmin
// stampResistor・stampSource・stampAmmeter・stampCapacitor・stampInductor(+ inductorCurrent)・stampSwitch・stampSpdt・stampDiode(+ diodeCurrent)・stampMultiplier(sys, out, emf)・delayEmf(v)・multiplierEmf(vx, vy)(÷10 して ±9 V で切る。陽に解く素子は `stepper.ts` が直前の値を Map で持つ)
```

`createStepper`(`simulate` も通る)は最初に全素子を検証し(節点の範囲外は `Error`、未実装の kind は `Error('not implemented: <kind>')`)、ステップごとに `createSystem` → スタンプ → `solveLinear` で解く。スイッチのイベントは配列の順序によらず時刻の昇順に適用する。

### 3.6 createStepper(`src/sim/stepper.ts`。T281)

1 刻みずつ進めるシミュレータ。計算の本体はここだけで、`simulate`(`transient.ts`)は `createStepper` を `0..steps` 回 `step` して `recordFromS` 以降を配列に写すだけ(結果は T281 の前と 1 ビットも変わらない)。

```ts
export interface StepperOptions { dt: number; thermalNoise?: SimOptions['thermalNoise'] }
export interface Stepper {
  readonly dt: number;
  readonly n: number;                       // 次に解くステップの番号(作った直後は 0)。直近に解いた時刻は (n − 1)·dt
  step(): void;                             // 1 刻み解く
  voltage(node: NodeId): number;            // 直近に解いた節点電圧(step の前は 0)
  current(id: string): number;              // 直近の電流(キーは SimResult.currents と同じ。ない id は 0)
  readonly currentIds: readonly string[];   // 電流のキーの一覧(simulate が結果の配列を作るのに使う)
  setSwitch(id: string, closed: boolean): void; // 次の step から効く。events より優先、以後その素子の events は見ない
  setKey(id: string, hz: number | null): void;  // 鍵盤を押す(hz)・離す(null)。次の step から効き、以後その素子の notes は見ない。離しても高さは残り、音は鳴り続ける(T282)
  update(netlist: Netlist): boolean;        // 形が同じなら値だけ差し替えて true、違えば何もせず false
  readonly short: SimResult['short']; readonly spark: SimResult['spark']; readonly warnings: readonly string[];
}
export function createStepper(netlist: Netlist, options: StepperOptions): Stepper;
```

- 形(`sameShape`。`src/sim/shape.ts`): 節点の数・素子の並び・id・種類・端子の節点(論理ゲートは `op` も)・遅延の `seconds` が同じ。`terminals`・`validate` も shape.ts にある。
- `update` で差し替わる値: 抵抗・容量・インダクタンス・電池の電圧・信号源のパラメータ・スイッチの events・トランスの巻数比(モデルを作り直す)・状態を持つ素子の定数(`DeviceBank.replaceElements`)。コンデンサの電圧・インダクタの電流・トランスの電流・乗算器の起電力・遅延のバッファ・素子の状態は引き継ぐ。
- 熱雑音の強さ(√(2kT/(R·dt)))は作ったときの抵抗値のまま。`update` で抵抗を変えても作り直さない。
- `update` は `tracer` の `mode`・`ohms`・`durationS`、`pen` の `points`・`loops`・`durationS` を差し替える(状態を持たないので引き継ぐものはない)。
- `update` は `keyboard` の `wave`・`amplitude`・`hz`・`notes` を差し替える(位相・今の鍵・`setKey` の鍵はそのまま)。端子の節点が変わると形が違う。
- `setSwitch` は kind が `switch` の素子だけに効く(`spdt` には効かない)。
