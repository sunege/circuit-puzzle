# アーキテクチャ

docs/spec.md(設計書)を実装に落とすための共通の決めごとです。各チケットはこの文書の型と規約に従います。
**インターフェースを追加・変更したチケットは、この文書も同じコミットで更新してください。** 後続のセッションはこの文書だけを頼りに既存コードとつなぎます。

## 1. 技術スタック

| 項目 | 採用 | 理由 |
| --- | --- | --- |
| 言語 | TypeScript(`strict: true`) | 設計書の「ブラウザ(JavaScript)」をそのまま満たし、セッションをまたいでも型で整合を保てる |
| ビルド | Vite | 静的ファイルを出力するだけで静的ホスティングに載る |
| テスト | Vitest(node 環境) | ロジックはすべて DOM なしでテストする |
| UI | フレームワークなし。DOM + SVG を素の TS で描く | 画面が少なく、依存を増やさない |
| 状態 | 自作の小さなストア(`src/ui/store.ts`) | 購読と再描画だけで足りる |
| 保存 | localStorage(書き出し・読み込み付き) | 設計書の推奨に従う |

ランタイム依存は入れません。devDependencies は `vite` `typescript` `vitest` のみ。追加が必要ならチケットに明記されている場合に限ります。

## 2. ディレクトリ構成

```
src/
  sim/              回路シミュレータ(DOM 禁止・純粋関数)
    types.ts        Netlist / ElementSpec / SimOptions / SimResult
    linalg.ts       密行列の LU 分解(部分ピボット)
    stamps.ts       素子ごとの行列への書き込み
    devices.ts      状態を持つ素子(区分線形)の反復の仕組み(T42)
    pnp.ts          PNP のモデル pnpModel(T100。devices.ts の MODELS が使う)
    transient.ts    simulate(): 後退オイラー法の時間発展
    probe.ts        readProbe() / sampleUniform()
  judge/            判定と星(DOM 禁止)
    judge.ts
  board/            盤面モデル(DOM 禁止)
    catalog.ts      素子の種類・端子位置・値の候補・価格
    eseries.ts      E24 / E6 の値リスト
    model.ts        BoardState と編集操作・検証
    netlist.ts      boardToNetlist()
    history.ts      元に戻す/やり直す
  stages/           ステージ定義(DOM 禁止)
    types.ts        StageDef
    data/stage01.json … stage39.json
    index.ts        getStage() / allStages()
    validate.ts     StageDef の実行時検証
    target.ts       想定解から目標波形を作る
    evaluate.ts     evaluateBoard()
    cost.ts         boardCost()(盤面の合計コイン)
  game/             進行と経済(DOM 禁止)
    economy.ts      価格・報酬などの定数
    progress.ts     SaveData とその更新関数
    save.ts         localStorage・書き出し・読み込み
  learn/            「学ぶ」(T141。DOM 禁止・純粋)
    types.ts        ChapterDef / LessonDef / LessonCard など
    chapters.ts     parseChapter・allChapters・getLesson・chapterOf・lessonNo・nextLessonId・lessonsForStage・chaptersForWorld
    stages.ts       lessonStages・getLessonStage・isLessonStageId(単元の面 801〜809。allStages には入れない)
    check.ts        parseNumberInput・isNumberCorrect
    tweak.ts        tweakBoard・tweakReadings(「動かす」カードの盤と読み値・熱。熱は盤のどの部品でも)
    progress.ts     LESSON_REWARD・isLearned・applyLearned・learnedCount
    data/           chapter1.json・lesson801〜809.json(Opus が書いた中身。書き換えない)
  e2e/              DOM なしの通しテスト(全面の想定解で進行を再現)
  ui/               画面(DOM を触ってよいのはここだけ)
    store.ts  app.ts  screens/  board/  graph.ts  tray.ts
    board/interaction.ts  盤面の操作の組み立て(gesture / selection / testerMode / overlay / context に分割)
    popover.ts      盤の上のポップアップ(T39。交換の値の格子・T45 の調整)
    styles/         CSS(index.css が base → layout → board → graph → graph-status → panels → toolbar → sheet → screens → valueGrid → popover → shop → clear → wide の順に @import)
  main.ts           styles/index.css を読み込んでアプリを起動
```

テストは対象ファイルの隣に `*.test.ts` で置きます。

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
| `ammeter` | a, b | 1 mΩ の抵抗。a→b の電流を記録する |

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
  currents: Record<string, Float64Array>; // 電池・交流電源・電流計・インダクタ・ダイオード・LED・ツェナーの電流(要素 id → 時系列)。トランジスタは `<id>:c`・`<id>:b`(T47。コレクタ・ベースへ流れ込む向き。T100 の PNP も同じキー・同じ向きで、導通中は負)。FET(T101)は `<id>:d`(ドレインへ流れ込む向き。P の導通中は負)。T65 で抵抗・コンデンサ・スイッチ(a→b。可変抵抗は `<id>:aw`・`<id>:wb`)、切替スイッチの `<id>:a`・`<id>:b`(common → a・b)、オペアンプの `<id>:out`(out へ流れ出る向き)を足した。論理ゲート(T116)も `<id>:out`(ゲートから out へ流れ出る向き)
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

## 4. 判定(src/judge)

```ts
export type JudgeSpec =
  | { type: 'waveform'; tolerance: number; fromS?: number }                  // 面 1〜8。fromS は T49
  | { type: 'ripple'; fromS: number; tolerance: number; rippleMaxV: number } // 面 9・10
  | { type: 'oscillation'; fromS: number; tolerance: number }                // T49。周波数と振れ幅(位相は問わない)
  | { type: 'answer'; fromS?: undefined }                                    // T106。ブラックボックスの面。測るだけ
  | { type: 'logic'; inputs: string[]; rows: LogicRow[]; fromS?: undefined };  // T113。論理の面(真理値表)

export interface LogicRow { atS: number; in: (0 | 1)[]; out: (0 | 1)[] }   // in は inputs の順、out は測定点の順
export const LOGIC_HIGH_V = 3.5; export const LOGIC_LOW_V = 1.5; export const LOGIC_PRECISION_V = 0.5;
export interface LogicCell { v: number; bit: 0 | 1 | null; ok: boolean }  // JudgeResult.logic[行][測定点]
// Target.logicLevels?: number[][](行 × 測定点。想定解の各 atS に最も近いステップの電圧)

export interface OscillationStats { hz: number | null; pp: number }  // hz = null は発振していない

export interface Target {
  samples: Float64Array[];   // プローブごとの 200 点(グラフと waveform 判定用)
  average?: number;          // ripple 判定用: 想定解の判定区間の平均値
  oscillation?: { hz: number; pp: number }[];  // oscillation 判定用: 想定解のプローブごとの周波数と振れ幅
  referenceCost: number;     // 想定解の合計コイン(固定部品を除く)
}

export interface JudgeInput {
  spec: JudgeSpec;
  target: Target;
  result: SimResult;         // プレイヤー回路の結果
  probes: Probe[];
  playerCost: number;
}

export interface JudgeResult {
  passed: boolean;
  error: number;             // waveform: プローブごとの E の最大 / ripple: |平均 − 目標| / 目標 / oscillation: 下記
  perProbe: number[];        // waveform・oscillation はプローブごと。ripple では [error]
  ripple?: number;           // ripple のみ(V)
  average?: number;          // ripple のみ(V)
  oscillation?: OscillationStats[]; // oscillation のみ。プレイヤーのプローブごとの値
  short: boolean;
  stars: { clear: boolean; precision: boolean; cost: boolean };
}

export function judge(input: JudgeInput): JudgeResult;
```

- waveform の E: 200 点で計算。分母は目標 200 点の (max − min)。それが 1e-6·max(1, |平均|) 未満なら |目標の平均| を分母にする。この決め方は `errorDenominator(target)`(`{ denom, fromSpan, span, mean }`)として export(グラフの帯 `bandHalfWidth` と `diagnose` が同じ値を使う)。
- waveform の `fromS`(T49): 200 点のうち時刻 tᵢ = i·T/199 が fromS 以上の点だけで E を出す(分母もその点の目標で決める)。区切りの番号は `windowStartIndex(n, totalS, fromS)`(export。グラフ・`diagnose` も使う)。
- ripple: プレイヤーの**全ステップ**のうち fromS 以降を使い、平均と (max − min) を求める。
- oscillation(T49): `measureOscillation(times, values, fromS): OscillationStats`(export、純粋)が全ステップの fromS 以降から 振れ幅 pp = max − min と、中間の高さ (max + min)/2 を下から上へ横切る時刻(線形補間)を集めて 周波数 = (回数 − 1)/(最後 − 最初) を出す。横切り 2 回未満は hz = null。`oscillationError(player, goal)`(export)= 発振していなければ 1、それ以外は 周波数・振れ幅の相対誤差の大きいほう。error はプローブごとの最大。
- passed = 誤差 ≤ tolerance(ripple は加えて ripple ≤ rippleMaxV)かつ short でない。
- logic(T113): 各行・各測定点で、`nearestStepIndex(times, atS)` のステップの電圧を `logicBit` で 1(3.5 V 以上)/ 0(1.5 V 以下)/ null(決まらない)にし、`out` と同じなら `ok`。passed = すべて ok(かつショートでない)、error = 合わないマス ÷ (行 × 測定点)、perProbe = 測定点ごとの合わない割合、`JudgeResult.logic`。星: clear = passed、precision = passed かつ全マスで |電圧 − `Target.logicLevels`| ≤ 0.5 V、cost は今まで。`logicVoltages(times, series, rows)` が目標(`getTarget`)とプレイヤーで共通。`validateStage` は rows 1 個以上・`in` が inputs と・`out` が probes と同じ長さ・atS が 0〜durationS を確かめる。**想定解の出力が out と合うこと**は面のテストで確かめる(`logicBit` を `getTarget(stage).logicLevels` に当てる。`src/judge/logicJudge.test.ts` が例)。手がかりは `diagnoseLogic`(合わない最初の行の「A=1, B=0 のとき OUT が 0.70 V(1 のはず。3.5 V 以上で 1)」、決まらないは「1.5〜3.5 V の間で 0 か 1 か決まりません」)。`closeness` は合えば 0、合わなければ 1 + error。
- answer(T106): `judge()` は `{ passed: false, error: 0, perProbe: [], short, stars: すべて false }` を返す(測定では合否を出さない。合否は UI の「答える」)。`diagnose` は手がかりを出さず、`closeness` は 0。
- stars.clear = passed。stars.precision = passed かつ 誤差 ≤ 0.01。stars.cost = passed かつ playerCost ≤ referenceCost。
- 部品が焼ける(T102。`src/stages/burn.ts`、純粋): `burnedParts(netlist, sim, dt, partOf): Burn[]`(`Burn = { partId; kind: 'resistor' | 'led' | 'transistor' | 'fet'; value; limit; what }`)。窓 = min(0.1 s, 観測時間)の移動平均(`maxMovingAverage`)の最大が `BURN_LIMITS`(抵抗の電力 > 1 W、LED の電流の絶対値 > 50 mA、トランジスタのベース > 50 mA・コレクタ > 500 mA、FET のドレイン > 1 A)を超えた部品。可変抵抗の `:aw`・`:wb` は `partIdOf` で部品 1 つにまとめる。`judge.passed` は変えず、`evaluateBoard` が `Evaluation.burned` に入れる(issues があれば空)。`burnText(b)` が手がかりの文。(T134 で)`Burn` に `atS`(窓の移動平均が限度を初めて超えた時刻。`firstOver(values, n, threshold)` の添字の `sim.times`)を足した。`partHeat(netlist, sim, dt, partOf): { burned; hot }` が本体で、部品ごとに割合が最大の量を代表にする。`hot`(`Hot = Burn`)は割合が `BURN_HOT_RATIO`(0.7)以上・1 以下の部品で、`atS` は限度 × 0.7 を初めて超えた時刻。`burnedParts` は `partHeat(...).burned` を返す。`Evaluation.hot` に入る(issues があれば空)。

## 5. 盤面モデル(src/board)

### 5.1 座標と素子

- 盤面はグリッドの**格子点**で表す。x = 0..cols−1、y = 0..rows−1。y は下向き。
- 素子は基準点 (x, y) と回転 rot(0/90/180/270、時計回り)を持つ。端子位置 = 基準点 + 回転後のオフセット。
- 回転: オフセット (dx, dy) を 90° 回すと (−dy, dx)。部品を回すときは、中心(rot 0 のオフセット (1,0) の点)を動かさずに回す(T20)。
- 各部品は端子のほかに**本体の点**(`PartDef.body`、rot 0 のオフセット)を持つ。2 端子の部品は (1,0)、切替スイッチとトランジスタ(NPN・PNP)・FET は (1,0) と (2,0)、オペアンプと論理ゲートは三角形が覆う (1,−1)・(1,0)・(1,1)・(2,0)(T48・T116)。本体の点は、他の部品の本体・端子・配線と重ねられない(T20)。
- 同じ格子点にある端子どうしは接続される。配線は 2 つの格子点を結ぶ線分(UI が引くのは縦横だけ。前の版の斜めの配線も読める)で、**線分上のすべての格子点**で、その点の端子・マーカー・他の配線の**端点**とつながる(T22)。2 本の配線が、どちらにとっても途中の点で交わるだけならつながらない。部品の本体の点は接続点ではない。

| PartType | 端子(rot 0 のオフセット) | value の意味 |
| --- | --- | --- |
| `battery` | pos (0,0)、neg (2,0) | 電圧 V |
| `resistor` | a (0,0)、b (2,0) | 抵抗 Ω |
| `capacitor` | a (0,0)、b (2,0) | 容量 F |
| `inductor` | a (0,0)、b (2,0) | インダクタンス H(T44) |
| `pot` | a (0,0)、b (2,0)、w (1,−1) | 全体の抵抗 Ω(T45。調整は `setting`) |
| `varcap` | a (0,0)、b (2,0) | 最大の容量 F(T45。調整は `setting`) |
| `switch` | a (0,0)、b (2,0) | なし |
| `spdt` | common (0,0)、a (2,−1)、b (2,1) | なし |
| `diode` | anode (0,0)、cathode (2,0) | なし |
| `led` | anode (0,0)、cathode (2,0) | なし(T46) |
| `zener` | anode (0,0)、cathode (2,0) | 降伏電圧 V(T46) |
| `npn` | base (0,0)、collector (2,−1)、emitter (2,1) | なし(T47) |
| `pnp` | base (0,0)、emitter (2,−1)、collector (2,1)(エミッタが上) | なし(T100) |
| `nmos` | gate (0,0)、drain (2,−1)、source (2,1) | なし(T101) |
| `pmos` | gate (0,0)、source (2,−1)、drain (2,1)(ソースが上) | なし(T101) |
| `opamp` | minus (0,−1)、plus (0,1)、out (3,0) | なし(T48。基準点は端子でない。回転の中心は他と同じ (1,0)) |
| `gateAnd` / `gateOr` / `gateNand` / `gateNor` / `gateXor` | a (0,−1)、b (0,1)、y (3,0) | なし(T116。オペアンプと同じ形。ネットリストは kind `gate`、op は種類から `GATE_OPS`) |
| `gateNot` | a (0,0)、y (3,0)(本体は他のゲートと同じ 4 点) | なし(T121。入力 1 本。ネットリストの inputs は [a]) |
| `acSource` | pos (0,0)、neg (2,0) | なし(params に `SourceParams`) |
| `ammeter` | a (0,0)、b (2,0) | なし |

`acSource` と `ammeter` は固定部品専用で、プレイヤーは置けない(MVP)。

### 5.2 型

```ts
export type PartType = 'battery' | 'resistor' | 'capacitor' | 'inductor' | 'pot' | 'varcap' | 'switch' | 'spdt' | 'diode' | 'led' | 'zener' | 'npn' | 'pnp' | 'nmos' | 'pmos' | 'opamp' | 'gateAnd' | 'gateOr' | 'gateNot' | 'gateNand' | 'gateNor' | 'gateXor' | 'acSource' | 'ammeter';
export type Rot = 0 | 90 | 180 | 270;
export interface GridPoint { x: number; y: number }

export interface PlacedPart {
  id: string;
  type: PartType;
  x: number; y: number; rot: Rot;
  value?: number;                                // battery / resistor / capacitor / inductor / pot / varcap / zener
  setting?: number;                              // 調整 0〜1(0.001 刻み)。adjustable の部品(pot / varcap)だけが持つ(T45)
  params?: SourceParams;                         // acSource(3.4。T43 で wave・offset・extra を追加)
  timing?: SwitchTiming;                         // switch・spdt だけ。時刻を決められる面での最初の状態と切り替える時刻(T70)
  fixed?: boolean;                               // ステージが置いた固定部品
}
/** start: switch は 0 = 開・1 = 閉、spdt は 0 = a(上)・1 = b(下)。flips: 切り替える時刻 [s](強い昇順・0 より大きい・TIMING_STEP_S = 0.1 の倍数・最大 MAX_FLIPS = 4 個) */
export interface SwitchTiming { start: 0 | 1; flips: number[] }
export interface Wire { id: string; from: GridPoint; to: GridPoint; fixed?: true } // fixed: ステージが置いた固定の配線(T74。id は fw1, fw2, …)
export interface BoardState { parts: PlacedPart[]; wires: Wire[]; markerMoves?: Record<string, GridPoint>; markerOff?: string[] } // markerMoves: 面の定義から動かした OUT の位置(キーはラベル。T87)。動かしていなければ省く。markerOff: 実験室で消した測定点のラベル(T90。ふつうの面は持たない。実験室は空でも持つ = T90 以降の形)。repaired?: string[] は故障の面で新品に交換した固定部品の id(T104。空なら省く)

export interface Marker { label: string; x: number; y: number; rail?: boolean } // 'GND', 'OUT', 'OUT1', 'OUT2' など。rail は GND レールの点
```

- 編集操作は `BoardState` を受け取り新しい `BoardState` を返す純粋関数(不変更新)。
- **部品のまとまり(T120)**: `catalog.ts` の `PartFamily = 'transistor'`(T121 で `'gate'`)、`PART_FAMILIES`(`transistor`: npn・pnp・nmos・pmos)、`PART_FAMILY_LABELS`(「トランジスタ」)、`FAMILY_MEMBER_LABELS`(種類のチップの文字 NPN・PNP・FET(N)・FET(P)。カード・ショップは `CATALOG[type].label` のまま)、`familyOf(type)`。同じまとまりの種類は端子の位置と本体の形が同じ(`catalog.test.ts` が守る)。`model.ts` の `setPartType(board, id, type)` が種類だけを替える(id・位置・向き・配線はそのまま、value・setting・params・timing は消す。違うまとまり・同じ種類・固定部品なら元の盤面)。セーブ・回路ファイルの部品の種類はそのまま(UI だけまとめる)。
- **ブラックボックスの箱(T106。`board/blackBox.ts`、純粋)**: `BoxArea { x; y; w; h; terminals }`(格子点 x..x+w−1 × y..y+h−1、端子は縁の点で番号 1, 2, … の順)。`BoardConstraints.blackBox?: BoxArea` があれば `validateBoard` が `boxAreaIssues(board, box)` で、箱の長方形の中(端子の点を除く)に部品の端子・配線の点がある、または本体が長方形(端子の点も)にある物を `BOX_INSIDE`「箱の中には置けません」(1 件)にする。id が `BOX_ID_PREFIX` = `box-` の部品・配線(箱の中身)は除く(`isBoxId`)。`inBoxRect`・`boxTerminalNo`・`boxBlocks(box, p)`(使えない点)・`segmentPoints`・`partBoxProblem(box?, part)`・`wireBoxProblem(box?, from, to)`(UI の `placeCheck`・`moveCheck`・`rotateCheck`・`markerCheck`・`tryWirePath`・`planBlocked(board, plan, box?)` も使う)。
- **故障(T104)**: `NetlistContext.fault?: FaultDef`(`{ partId; mode: 'open' | 'short' | 'value'; value? }`。`netlist.ts` に定義、`stages/types.ts` から再エクスポート)。`boardToNetlist` はその id の部品を、open → `FAULT_OPEN_OHMS` = 1 GΩ・short → `FAULT_SHORT_OHMS` = 1 mΩ の抵抗(1 つ目の端子 → 2 つ目の端子。抵抗・ダイオードなどの記録の向きと同じ)、value → 値を変えた同じ部品で作る(id は部品の id のまま)。`src/board` は面を知らないので、`netlistContextOf(stage, board)` が「`stage.fault` があり `board.repaired` にその id がない」ときだけ `ctx.fault` を入れる。`repaired` はセーブの `parseBoard` が残す(文字列の配列でなければ・空なら省く)。`withFixedParts`・`clearBoard`・`restoreFixtures` は spread で残す。
- **調整(T45)**: `setting` は adjustable の部品だけが持ち、置いたときは `DEFAULT_SETTING` = 0.5。交換(`setPartValue`)しても残る。`validateBoard` は「adjustable なのに setting がない・0〜1 の外」「adjustable でないのに setting がある」を弾き、セーブの読み込み(`save.ts`)も同じ条件で盤面を拒否する。`board/adjustable.ts`(純粋): `potResistances(total, s)` → `{ aw: max(R·s, 1 mΩ), wb: max(R·(1−s), 1 mΩ) }`、`varcapFarads(max, s)` = 最大 × 10^(s−1)、`adjustedText(part)`(部品の文字。可変抵抗「10 kΩ 41.1%」、可変コンデンサは今の容量を有効数字 3 桁で「40.0 µF」)、`adjustDetail(part)`(スライダの補足「a–w 4.11 kΩ・w–b 5.89 kΩ」「10.0 µF〜100 µF」)。
- **スイッチのタイミング(T70)**: `timing` は switch・spdt だけが持つ。時刻を決められる面(`switchEvents` を持たない面。6)でスイッチを置くと既定の `defaultTiming(durationS)` = `{ start: 0, flips: [観測時間の 1/3 を 0.1 秒に丸めた値(最小 0.1)] }` が付く(`placeCheck`)。時刻が決まっている面では付けない。交換・移動・回転では残る。`setPartTiming(board, id, timing)`(固定部品・switch/spdt でない部品・同じ値なら元の盤面)。`validateBoard` は `timingProblem(timing, durationS?)` の形の検査(start は 0/1、flips は 0 より大きく強い昇順・0.1 の倍数・最大 4 個、`BoardConstraints.durationS` があれば flips < durationS)と「switch/spdt 以外に timing がある」を弾く。
- 可変抵抗・可変コンデンサの見た目(T45): 可変抵抗は抵抗の記号に w から本体への矢印、可変コンデンサはコンデンサの記号に斜めの矢印。可変抵抗の文字はいつも w の反対側に置く(`layoutAnnotations`)。選択の枠(`selectionFrame`)は可変抵抗だけ上に w まで広い。
- **上限の検証(T50)**: `validateBoard` は固定部品を除いた種類ごとの数を `BoardConstraints.limits`(書いていない種類は 0)と比べる。自由な面は `constraintsOf` が全種類の記録(電池・置けない種類 0、ほかは `Infinity`)を渡すので、電池だけが弾かれる。
- プレイ中の `BoardState` は固定部品・固定の配線(`fixed: true`)も含む。`StageDef.reference` はどちらも含まないので、`withStageFixtures(stage, board)`(`stages/types.ts`。中身は `withFixedParts(stage.fixedParts, board, stage.fixedWires)`)で足してから使う。id が同じものは重ねない。
- 部品を動かす・回すと、その部品の端子位置にあった配線の端点も一緒に動く。ただし固定の配線は動かさない(部品だけが離れる。`followTerminals`)。
- **動かした OUT**(T87。`src/board/markers.ts`、純粋): `BoardState.markerMoves`。`moveMarker(board, label, to, home)`(home は面の定義の位置。今の点に端点があったプレイヤーの配線も `followTerminals` で動かし `normalizeWires` を通す。home に戻すとキーを消し、空なら項目ごと消す。同じ点なら同じ盤面)、`applyMarkerMoves(markers, moves?)`(レールは変えない)、`MarkerRules { cols; rows; groundY; home; movable }`、`markerMoveProblem(board, label, to, rules)`(動かせないラベル・盤の外・GND レールの行・部品の本体の点・ほかのマーカーと同じ点なら理由の日本語 `MARKER_*`。端子の点には置ける)、`markerMovesIssues(board, rules?)`(`validateBoard` が使う。rules がなければ動かした OUT はすべて問題)。**消した測定点**(T90、同じ `markers.ts`): `removeMarker(board, label)`(`markerOff` に足し、その `markerMoves` を捨てる。配線は残す)、`addMarker(board, label, to, home)`(`markerOff` から外して `to` に出す。配線は動かさない)、`firstOffMarker(board, rules)`(消えている測定点のうち番号の小さいラベル)、`withoutMarkerOff(markers, off?)`、`markerOffIssues(board, rules?)`(`validateBoard` が使う。ふつうの面で `markerOff` があれば問題、実験室ではラベルが測定点でない・重複・全部消しが問題)、`MARKER_LAST`・`MARKER_MAX`。`MarkerRules.lab?`(実験室)。`markerMoveProblem` は消した測定点を「ほかのマーカー」に数えない。`clearBoard`・`withFixedParts`・`movePart`・`rotatePart` は `markerMoves`・`markerOff` を残す(全消去でも動かした固定部品と OUT はそのまま)。
- 端子・本体の位置(`terminalPositions`・`bodyPositions`・`rotateOffset`)は T87 で `src/board/shape.ts` に移した(`model.ts` から再エクスポート。`markers.ts` が `model.ts` を値で読まないように)。
- **固定の配線(T74)**: `Wire.fixed`。`clearBoard` は固定部品と固定の配線を残す。`removeWire`・`normalizeWires` は固定の配線を消さない。UI は固定の配線を選べず(`hitWire` が除く。`pickTarget` は、固定の配線の途中の点からは接続点と同じ `point` を返し、配線を引き始められる)、範囲選択・消しゴム・つながった配線の選択からも外す(`multiSelect.ts`・`connectedWires`)。色は `.wire.fixed`(`--part-fixed`)。`withFixedParts` `clearBoard` `normalizeWires` `followTerminals` は 400 行対策で `src/board/fixed.ts` に移した(`model.ts` から再エクスポート)。`withoutFixedWires(board)` は固定の配線を外す。
- **置き場所の印(T74)**: `StageDef.slots?: SlotDef[]`(`{ type, x, y, rot }`)。`board/slots.ts` の `openSlots(slots, board)` が「まだ埋まっていない印」(同じ種類の部品が同じ x・y・rot か、本体の点が重なる位置にあれば埋まり)を返し、`ui/board/slotMarks.ts` の `renderSlots` が薄い破線の記号(`.slot`。値の文字なし)を、配線・部品より下の層に描く。`renderBoard` の最後の引数 `stage` の `slots`(T88 で `slots` から `stage` に変えた)。
- **配線の掃除(T56)**: 動かした・回した結果、配線の長さが 0 になる、または同じ 2 点(逆向きも)を結ぶ配線が 2 本になることがある。`normalizeWires(board)`(純粋)が長さ 0 の配線と 2 本目以降の重複を消す(何も消さなければ同じ参照)。`movePart` / `rotatePart` は `followTerminals` のあとに通す。`validateBoard` の「長さ 0」「重なり」の検査は安全網として残す。
- `layout.ts`(T20): `placementConflict(board, part, ignoreId?, groundY?)`(重なりの理由の日本語、なければ null。本体×本体・本体×端子・端子×本体・本体×配線(線分上の全格子点)。端子×端子は許す。固定部品も相手。T29: `groundY` を渡すと、本体の点がその行にあれば `CONFLICT_RAIL`「GND レールの上には部品の本体を置けません」。端子をレールに置くのは許す。UI の `placeCheck` / `moveCheck` / `rotateCheck` は `stage.ground.y` を渡す)、`wireGridPoints(wire)`、`terminalJunctions(board)`(2 つ以上の端子が集まる点)。T22 で `wireInteriorPoints(wire)`(両端を除く途中の格子点)、`wireBlocked(board, from, to)`(線分が部品の本体の点を通る・終わるなら true)、`pointInfo(board, markers)`(格子点ごとの `{degree, attached}`。degree = その点を端点とする配線の数 + 途中を通る配線の数×2 + 端子の数 + マーカーの数、attached = 端点・端子・マーカーの数)、`junctionPoints(board, markers)`(●を描く点 = degree ≥ 3 かつ attached ≥ 1 の点 + `terminalJunctions`。途中どうしの十字の交差は degree 4 だが attached 0 なので●にしない。T29: `rail` のマーカーの点には描かない)、`floatingEnds(board, markers)`(degree 1 の配線の端点)を足した。 T69: `openTerminals(board, markers): { partId; point }[]`(degree 1 の部品の端子 = その点に他の端子・配線・マーカーがない。固定部品も含む)。
- 信号源の見た目(T43。`ui/board/symbols.ts`・`ui/board/labels.ts`・`ui/format.ts`): `symbolShapes(type, params?, rot?)` は丸の中に波の印(~・⊓⊔・∧∨。extra があれば元の波の下に小さな ~ を重ねる)を描き、部品の向きによらず横向きに見えるよう -rot だけ回し戻す。部品の文字は `partLabelText(part)`(信号源は `formatSource(params)`: 「交流 ±5 V・10 Hz」「方形波 0〜5 V・1 Hz」、extra があれば 2 行目に「＋ ±1 V・200 Hz」で、元が正弦波なら 1 行目の種類を「混ざった波」)。`LabelPlacement.text` は `\n` で複数行になり、`labelSize(text)` が全角を広く数えた大きさを返す。
- `boardToNetlist(board, stage)`(board は固定部品込み): 格子点を Union-Find でまとめ(配線は、線分上の格子点のうち端子・マーカー・配線の端点がある点とすべてつなぐ。T22)、GND マーカーの点を節点 0 にする(GND が複数あればすべて 1 つの節点にまとめる。GND レールはこれで扱う)。端子かマーカーを含む成分だけに節点番号を振る。スイッチ類のイベントは、時刻が決まっている面は `stage.switchEvents` から、決められる面は部品の `timing` から付ける(5.4)。戻り値は `{ netlist, markerNodes: Record<string, NodeId>, probes: Probe[], pointNodes: Record<string, NodeId> }`(`probes` は `stage.probes` を節点・要素 id に解決したもの)。`pointNodes`(T25)はテスター用の「格子点 `"x,y"` → 節点」で、端子・マーカー・配線の線分上のすべての格子点のうち、回路(端子かマーカーのある成分)につながる点だけが入る。端子もマーカーもない孤立した配線の点は入らず(節点も増やさない)、2 本の配線が途中で交わるだけの点も入らない。
- トランジスタの見た目(T47): 丸の中にベースの縦線、コレクタ・エミッタへの斜線、エミッタに外向きの矢印。切替スイッチと同じ形なので、トレイの縦長のアイコン・選択の枠(`selectionFrame`)・文字の障害物(基準点から残りの 2 端子への線)・鍵の位置は切替スイッチと同じ扱い。PNP(T100)は同じ形で、エミッタ(上)の矢印がベースへ向く(内向き)。FET(T101)も同じ形の枠で、丸の中に離れたゲートの線と 3 つに切れたチャネルの線、ドレイン・ソースへの折れ線、ソースにつながる真ん中の線に矢印(N は内向き・P は外向き)。この 5 種類は `ui/board/geometry.ts` の `isForkShaped(type)` でまとめて判定する(トレイのアイコン・`selectionFrame`・labels.ts の障害物と鍵)。
- オペアンプの見た目(T48): 右向きの三角形(局所 (20,±56)・(106,0))に、− (0,−40)・+ (0,40)・out (120,0) への線。− と + の印は部品を回しても横向きに見えるよう -rot だけ回し戻す(`symbolShapes` の rot。ドラッグ中の影も rot を渡す)。選択の枠は `{ x: -12, y: -52, w: 144, h: 104 }`、トレイのアイコンの viewBox は `-8 -60 136 120`、文字の障害物は 3 端子を結ぶ三角形の 3 辺、鍵は局所 (84, ±28)。空の盤(13×13・GND レールあり)では、置けるどの位置・向きからでも回せる(`placement.test.ts`)。
- **論理ゲートの部品(T116。`board/gates.ts`、純粋)**: `GatePartType`(`gateAnd`・`gateOr`・`gateNot`・`gateNand`・`gateNor`・`gateXor`)、`GATE_OPS`(種類 → `GateOp`)、`isGateType(type)`、`GATE_RING_WARNING`「ゲートが輪になって決まりません(反転が奇数個の輪は揺れ続けます)」、`gateRingWarning(board, sim)`(sim の warnings に `devices did not converge` があり、盤にゲートがあれば `GATE_RING_WARNING`、それ以外は null。play が評価のたびに `.board-banner` の `setAlert` へ渡す)。見た目(`ui/board/symbols.ts`): AND は D 字形、OR は盾形、NOT は三角と出力の丸(入力の線は (0,0) から)、NOR は OR + 出力の丸、NAND は D 字形と出力の丸、XOR は後ろがへこんだ盾形と後ろの弧(T121)。電源の線は描かない。選択の枠・トレイのアイコン・文字の障害物・鍵の位置はオペアンプと同じ扱いで、`ui/board/geometry.ts` の `isTriangleShaped(type)`(opamp と全ゲート)で判定する。
- ElementSpec の id は PlacedPart の id をそのまま使う。ただし可変抵抗は抵抗 2 本 `<id>:aw`(a–w)・`<id>:wb`(w–b)になる(T45)。可変コンデンサは今の容量(`varcapFarads`)のコンデンサ。

### 5.4 公開関数(T06 で実装済み)

- `catalog.ts`: `CATALOG: Record<PartType, PartDef>`(`label` 表示名、`terminals`、`valueKind`、`placeable`、`adjustable`(置いた後に `setting` をスライダで変えられるか。T45 で pot・varcap が true)、`defaultValue`(pot 10 kΩ、varcap 100 µF)、`candidates`)、`PART_TYPES`。T120 で `PART_FAMILIES`・`PART_FAMILY_LABELS`・`FAMILY_MEMBER_LABELS`・`familyOf`(5.2)。
- `eseries.ts`: `RESISTOR_VALUES`(121 個)、`CAPACITOR_VALUES`(25 個)、`INDUCTOR_VALUES`(25 個。T44)、`POT_VALUES`(1 k・10 k・100 kΩ。T45)、`VARCAP_VALUES`(1・10・100・1000 µF。T45)、`ZENER_VALUES`(3.3・4.7・5.1・6.2 V。T46)、`BATTERY_VALUES`。`model.ts` の `ValuedType`(値を持つ種類 = `allowedValues` で絞れる種類)は `'battery' | 'resistor' | 'capacitor' | 'inductor' | 'pot' | 'varcap' | 'zener'`、判定は `isValuedType(type)`。`validateBoard` の値の検証はこのすべての種類が対象(T45 から。前は電池・抵抗・コンデンサだけ)。
- `model.ts`: `normalizeWires(board)`(T56。長さ 0・同じ 2 点を結ぶ配線を消す。`movePart` `rotatePart` が内部で使う)。5.2 の型に加え `BoardConstraints { cols; rows; limits; allowedValues?; durationS? }`(StageDef からは `constraintsOf` で作る)、`StageProbe`、`terminalPositions(part)`、`bodyPositions(part)`(本体の点)、`addPart(board, {type,x,y,rot?,value?,setting?,params?,fixed?})`(末尾に追加。`value` 省略時は `defaultValue`。adjustable の部品は `setting` 省略時 0.5)、`movePart(board, id, x, y, opts?)`(**絶対座標**)、`rotatePart(board, id, shift?, opts?)`(中心を軸に回す。shift は回したあとの基準点のずらし。T87: `opts: MoveOptions { allowFixed? }` が true なら固定部品も動かす・回す。固定の配線は動かさない)、`removePart`、`setPartValue`、`setPartType(board, id, type)`(T120。5.2)、`setPartTiming(board, id, timing)`・`defaultTiming(durationS)`・`timingProblem(v, durationS?)`・`TIMING_STEP_S`・`MAX_FLIPS`(T70)、`setPartSetting(board, id, s)`(T45。0〜1・0.001 刻みに丸める `roundSetting`。adjustable でない部品・固定部品・同じ値なら元の盤面)、`addWire(board, from, to)`、`removeWire`、`clearBoard`、`withFixedParts(fixedParts, board)`、`validateBoard(board, constraints): string[]`、`nextPartId` / `nextWireId`。固定部品に対する移動・回転(`allowFixed` なし)・削除・値変更は元の盤面(同じ参照)を返す。`BoardConstraints.markers?: MarkerRules`(T87。`constraintsOf` が入れる)で `validateBoard` は `markerMoves` を検証する。
- `netlist.ts`: `boardToNetlist(board, ctx: NetlistContext)`。`NetlistContext { markers; probes: StageProbe[]; switchEvents? }`(`switchEvents` がある = 時刻が決まっている面。別のフラグは持たない。T70)。T29 から `StageDef` をそのまま渡さず、`netlistContextOf(stage)`(レールを展開したマーカー込み)を渡す。GND マーカーがなければ例外。`switchEvents` がある(時刻が決まっている面)ときは盤面内のすべての switch / spdt に同じものを付ける(その種類がなければ空配列)。ないとき(時刻を決められる面)は部品の `timing` から作る。純粋な `partSwitchEvents(part, ctx): SwitchEvent[] | SpdtEvent[]`(T70。switch は start 1 なら `{ t: 0, closed: true }` から始め flips ごとに反転、spdt は start 1 なら `{ t: 0, to: 'b' }` から。timing がなければイベントなし = 開・a のまま)を export する。
- `items.ts`(T31): 手持ちの品物のキー `ItemKey = string`。値を持つ種類(battery / resistor / capacitor / inductor / pot / varcap / zener)は `` `${type}:${String(value)}` ``(例 `resistor:10000`、`capacitor:0.0001`、`battery:1.5`、`pot:10000`、`varcap:0.0001`)、持たない種類は `type` だけ(`switch`)。`itemKey(type, value?)`、`partItemKey(part)`、`defaultItemKey(type)`(`CATALOG` の既定値の品物)、`parseItemKey(key): { type; value? } | null`(プレイヤーが置ける種類で、値は候補リストの要素そのもの・書き方が `String` と同じ、値の要らない種類に値がない、のときだけ返す)、`itemLabel(key)`(「抵抗 10 kΩ」「スイッチ」)、`formatValue(type, value)`(値の書式。インダクタは「1 mH」「470 mH」「10 H」、ツェナーは電池と同じ「5.1 V」。`ui/format.ts` はこれを再エクスポートする)。
- `history.ts`: `History<T> { past; present; future }` とその関数。`push` は同じ参照なら何もしない。`past` は最大 100 件(= 100 回戻れる)。

### 5.5 配線ごとの電流(T65 で実装済み)

`src/board/wireFlow.ts`(純粋)。T66 が破線の向き・大きさに使う。

```ts
export interface SegmentFlow { wireId: string; from: GridPoint; to: GridPoint; amps: number } // amps > 0 は from → to。GND レールの区間は wireId = 'rail'
export function sampleIndex(sim: Pick<SimResult, 'times'>, t: number): number;   // 時刻 t に最も近いステップ
export function partTerminalCurrents(part: PlacedPart, sim: SimResult, n: number): number[]; // 端子ごとの、配線から部品へ入る電流。並びは terminalPositions(part)
export function wireFlows(board, markers, sim, pointNodes, n): SegmentFlow[];
export function opampGroundReturns(board, markers, sim, n): { x: number; y: number; amps: number }[]; // T116 から論理ゲートの y も含む
```

- 配線を、線分上のうち 5.1 の規則でつながりが起きる点(両端・端子・マーカー・他の配線の端点)で区間に分け、GND レールの隣り合う格子点も区間にする(`rail`)。区間をすべて 1 Ω とみなした網に、端子から配線へ入る電流を流し込み、つながった成分ごとにラプラシアン L·φ = s を解く。区間の電流 = φ_from − φ_to(網が木なら一意、輪があれば全体で最も小さい流れ方)。`pointNodes` に点が 1 つもない成分は 0。
- オペアンプの out と論理ゲートの y(T116)は GND に対して出る(3.3)ので、`<id>:out` と同じ量が GND から引き込まれる。`opampGroundReturns` は、その分を out にいちばん近い GND マーカーの点から配線へ入る電流として返す(`wireFlows` が足す)。
- **ひと続きの道**(T86。`src/board/currentPaths.ts`、純粋): `currentPaths(flows: SegmentFlow[], board, markers): CurrentPath[]`、`CurrentPath { segments: SegmentFlow[]; amps: number }`。ちょうど 2 つの区間だけが集まり、端子・マーカーがない点でつながる区間を 1 本の道にまとめる(そこでは電流が分かれない)。`segments` は道をたどる向き(最初の区間の from → to)にそろえ(逆向きの区間は from・to を入れ替えて amps を反転)、各区間の `amps` は道の `amps` と同じ。GND レール(`wireId = 'rail'`)と長さ 0 の区間は道にしない。
- `partTerminalCurrents` の約束: 電池・信号源は + から出る向きが記録の正。ダイオード類は anode → cathode。トランジスタ(NPN・PNP)は c・b が入る向きで e = −(c + b)。FET は gate 0、drain は `<id>:d`、source は −`<id>:d`。オペアンプの − と + は 0、out は −`<id>:out`。論理ゲート(T116)は a・b が 0、y が −`<id>:out`。可変抵抗の w は `<id>:wb` − `<id>:aw`。

### 5.6 電位の色の計算(T85 で実装済み)

`src/board/potential.ts`(純粋)。
- `definedNodes(netlist, t): boolean[]`(長さ nodeCount): 節点 0 から、2 端子の素子の両端・閉じたスイッチ(3.2 の約束で時刻 t + 1e-9 以下のイベントを適用)・切替スイッチの common とつながっている側・トランジスタ(NPN・PNP)の 3 端子・FET のドレインとソース(ゲートはつながない)・オペアンプと論理ゲート(T116)の出力と節点 0 をたどって届く節点が true(ゲートの入力はつながない)。届かないものは電位不定。
- `potentialRange(sim): { lo; hi }`(全節点・全ステップの最小・最大に 0 を含める)、`potentialFraction(v, range)`(0〜1。幅 1e-6 未満は 0)。

### 5.3 値の候補

- 抵抗: E24(10, 11, 12, 13, 15, 16, 18, 20, 22, 24, 27, 30, 33, 36, 39, 43, 47, 51, 56, 62, 68, 75, 82, 91)× 10ⁿ、10 Ω〜1 MΩ(両端含む)。
- コンデンサ: E6(10, 15, 22, 33, 47, 68)× 10ⁿ、0.1 µF〜1000 µF(両端含む)。
- インダクタ(T44): E6 × 10ⁿ、1 mH〜10 H(両端含む。25 個)。既定の値は 100 mH。
- 可変抵抗(T45): 全体の抵抗 1 kΩ・10 kΩ・100 kΩ。既定 10 kΩ。値の書式は抵抗と同じ。
- 可変コンデンサ(T45): 最大の容量 1・10・100・1000 µF。既定 100 µF。値の書式はコンデンサと同じ(品物は最大の容量で表す)。
- ツェナー(T46): 降伏電圧 3.3・4.7・5.1・6.2 V。既定 5.1 V。品物のキーは `zener:5.1`、表示は「ツェナー 5.1 V」。
- LED(T46): 値なし(品物のキーは `led`、表示名「LED」)。
- トランジスタ(T47): 値なし(品物のキーは `npn`、表示名「トランジスタ」)。
- PNP(T100): 値なし(品物のキーは `pnp`、表示名「トランジスタ(PNP)」)。
- FET(T101): 値なし(品物のキーは `nmos`・`pmos`、表示名「FET(N)」「FET(P)」)。
- オペアンプ(T48): 値なし(品物のキーは `opamp`、表示名「オペアンプ」)。
- 論理ゲート(T116・T121): 値なし(品物のキーは `gateAnd`・`gateOr`・`gateNot`・`gateNand`・`gateNor`・`gateXor`、表示名は「AND」「OR」「NOT」「NAND」「NOR」「XOR」。トレイは `PART_FAMILIES.gate` の 1 つのボタン「論理ゲート」)。
- 電池: 1.5 / 3 / 5 / 9 V。
- ステージの `allowedValues` があれば、その値だけに絞る。
- 浮動小数の誤差を避けるため、値は候補リストの要素そのもの(同じ number)を使う。
- 手持ちは値ごとの品物(`items.ts` の `ItemKey`)で数える(T31)。キーの値も候補リストの要素そのもので、`String` と `Number` の往復で同じ数に戻る。

## 6. ステージ定義(src/stages)

```ts
export interface StageDef {
  id: number;                       // 1..
  title: string;                    // 例: "電池をつなぐ"
  goal: string;                     // プレイヤーに見せる目標文
  durationS: number;
  dtS?: number;                     // 時間刻み [s]。1e-3・5e-4・2e-4・1e-4 のどれか(ALLOWED_DT_S)。省くと 1e-3(T42)。実験室(`lab`)と自作の問題(`custom`)は例外で、1e-6 以上かつ durationS/dtS ≤ 20000(T91・T108)
  judge: JudgeSpec;
  board: { cols: number; rows: number };
  markers: Marker[];                // OUT・OUT1・OUT2 など。GND は書かない
  ground: { y: number };            // この行のすべての格子点が GND(GND レール)。全面 y = rows − 1
  fixedParts: PlacedPart[];         // fixed: true
  fixedWires?: Wire[];              // 固定の配線(T74)。fixed: true・id は fw1, fw2, …。reference.wires には入れない
  slots?: SlotDef[];                // 置き場所の印(T74)。{ type: PartType; x; y; rot }
  probes: StageProbe[];
  limits?: Partial<Record<PartType, number>>;          // 書いていない種類は 0 個。省くと自由な面(T50)
  allowedValues?: Partial<Record<'battery' | 'resistor' | 'capacitor', number[]>>;
  switchEvents?: { switch?: SwitchEvent[]; spdt?: SpdtEvent[] };  // あれば「時刻が決まっている面」(部品の timing は使わない)。なければ「時刻を決められる面」(T70。`isTimingLocked(stage)`)
  debut?: Record<ItemKey, number>;                     // 初登場で無料支給する品物と個数(T31。例 { "resistor:1800": 2 })
  lab?: true;                       // 実験室(T72。id 900 だけ。目標・判定・報酬なし。allStages() に入らない)
  lesson?: true;                    // 単元の中の面(T141。id は 800〜899 だけ。手持ちを使わず(isInventoryFree)allStages には入らない。lab・custom とは同時に付けられず、ほかの面の id が 800〜899 なら validateStage が拒否する。getLessonStage は src/learn/stages.ts)
  custom?: true;                    // 自作の問題(T108。実験室の盤面から作る。id はファイル・保存では 0、遊ぶときは customStageId(i) = 1000 + i。lab とは同時に付けられない)
  coach?: true;                     // はじめの案内を出す面(T63。面 1 だけ。validateStage は省略か true だけ受け付ける)
  hints: string[];                  // 段階ヒント(方針 → 並べ方 → 値の目安。1〜3 個。T36)
  circuitName: string;              // クリア後に明かす回路の名前
  reference: BoardState;            // 想定解(固定部品は含めない)。故障の面は { parts: [], wires: [], repaired: [故障の id] }
  fault?: FaultDef;                 // 故障の面(T104)。{ partId(固定の 2 端子の部品。電池・信号源以外); mode: 'open' | 'short' | 'value'; value?(value のときだけ。その部品の候補の値) }
  blackBox?: BlackBoxDef;           // ブラックボックスの面(T106)。judge は { type: 'answer' }
}

// stages/blackBox.ts(T106)
export interface BlackBoxDef extends BoxArea {   // x; y; w; h; terminals
  parts: PlacedPart[];              // 箱の中だけ(端子の点は縁でよい)。id は盤面に足すとき box-<id>
  wires?: Wire[];
  choices: { label: string; correct?: true }[];  // 2〜6 個、correct はちょうど 1 つ
  measureBudget: number;            // コストの星: 答えるまでの「出力」の回数がこれ以下
}

export type StageProbe =
  | { kind: 'voltage'; marker: string; label: string }      // V(marker) − V(GND)
  | { kind: 'current'; fixedPartId: string; label: string }; // 固定の電流計
```

- **自由な面**(T50): `limits` を省いた面。電池は 0 個(電源は固定部品で支給する)、ほかの `placeable` な種類は無制限。`types.ts` の `isFreeStage(stage)`、`typeLimitOf(stage, type)`(その種類の上限。`limits` がある面は書いていない種類 0、自由な面は電池・置けない種類 0・ほか `Infinity`)。**上限は `stage.limits[type]` を直接読まず `typeLimitOf` を使う**。`validateStage` は `limits` がなければ自由な面として読む。
- **実験室の設定(T91)**: `lab.ts` の `LabSettings`・`LAB_DURATIONS`・`LAB_SIZES`・`DEFAULT_LAB_SETTINGS`・`labDtOf(durationS)`・`labSourceHzMax(board)`・`labDtFor(durationS, board)`・`defaultExtraHz(hz)`・`withExtraAmplitude`・`withExtraHz`(T133。信号源のシートの「足す波」)・`labCoarseNote(durationS, board)`・`LAB_MAX_STEPS`(T124。実験室の計算の刻み = `max(durationS / 100000, min(durationS / 10000, 1 / (40 · hzMax)))`。`labStageFor` の `dtS` は今のまま `labDtOf`(検証・自作の問題用)で、`evaluateBoard` だけが `stage.lab` のとき `labDtFor(durationS, 盤)` で解く。`labCoarseNote` は 1 周期の点が 10 未満なら注意の文、なければ null)・`labStageFor(settings)`(面を作る。`LAB_STAGE` = `labStageFor(DEFAULT_LAB_SETTINGS)`)・`labInitialBoard(settings?)`(電池・信号源は下端からの距離で置く)・`parseLabSettings(raw)`・`fitLabBoard(board, settings)`(盤に入らない部品・線を捨てる)。`dynamic.ts` の `setDynamicStage`・`clearDynamicStage`・`getDynamicStage`(`getStage` が先に見る)。`gotoStage` は実験室に入るとき `save.lab.settings ?? DEFAULT_LAB_SETTINGS` から面を登録する。
- **実験室**(T72): `stages/lab.ts` の `LAB_STAGE`(id `LAB_STAGE_ID` = 900、`lab: true`、盤 15×13・OUT1 (12,3)・OUT2 (12,8)・OUT3 (12,10)(プローブも 3 つ。`LAB_MAX_PROBES` = 3。T90)・観測 2 秒・`dtS` 2e-4・`limits` なしの自由な面・`fixedParts` は空(T89)。判定は使わず `reference` は空)。`getStage(900)` は返すが `allStages()` には入れない(面の数・星・全面クリアに数えない)。`LAB_DEFAULT_SOURCE`(正弦・5 V・1 Hz)、選べる値 `LAB_AMPLITUDES`・`LAB_HZS`、`labInitialBoard()`(保存がないときの初めの盤面 = 電池 9 V((0,8) rot 90)と信号源((3,10) rot 90)の 2 つをふつうの部品 `p1`・`p2` として置いたもの。`markerOff: ['OUT3']` も持つ = 初めの測定点は 2 つ)・`migrateLabBoard(board, source?)`(T72〜T88 の盤面の固定の電池 `b1`・信号源 `v1` から `fixed` を外し、`v1` の params を古い `lab.source` にする。`markerOff` がなければ(T89 より前の保存)`['OUT3']` を入れる。変わらなければ同じ参照)。`typeLimitOf`・`constraintsOf` は `stage.lab` のとき電池・信号源・置ける種類を `Infinity`(電流計など置けない種類は 0)にする(信号源は `CATALOG` では置けない種類のまま、`parseItemKey` は `acSource` を例外で読み、トレイは `trayTypes` が実験室だけ出す)。`setPartParams(board, id, params)`(`model.ts`。信号源・固定でない・違う値のとき新しい盤面)。`validateStage` は `lab` を省略か true だけ受け付ける。**電流計(T183)**: `board/catalog.ts` の `LAB_ONLY_TYPES = ['acSource', 'ammeter']`(実験室のトレイだけに出る種類。`parseItemKey`・`placeCheck`・`trayTypeShown`・`labUnlockedTypes` が使う)。`LAB_LIMITS.ammeter` = 2(`placeableItemCount` は実験室でも種類の上限を見る)。`stages/labCurrent.ts`: `labAmmeterNames(board): { id; label }[]`(部品の並びの順に「電流1」「電流2」。消すと詰める)・`labCurrentProbes(board)`(`{ kind: 'current', fixedPartId: <電流計の id>, label }`。向きは端子 a → b が正)。`types.ts` の `measuredProbes(stage, board)` = `activeProbes`(電圧)+ 実験室は盤の電流計。`netlistContextOf`・`Evaluation.probes`/`probeLabels` はこの並び(**電圧 → 電流**。`LabGraphView.hidden` の電圧の番号は変わらない)。`activeProbes` は電圧だけのまま、`evaluateBoard` の `judge` にも電圧だけを渡す。見出し行・XY(`graphXy.ts`・`measureController` の `setCount`)・スペクトル・音・周波数特性(`sweepNetlist` は電圧だけに切る)は電圧の測定点だけ。CSV・測定は電流も(A)。盤の札は `layoutAnnotations(board, markers, bounds, names?)` の `names`(`render.ts` が実験室のとき `labAmmeterNames` を渡す)。`labels.ts` から候補の作り方を `labelCands.ts` に切り出した。
- `StageProbe` は T06 で `src/board/model.ts` に置き、`src/stages/types.ts` から再エクスポートする(board が stages に依存しないように)。
- **GND レール**(T29): `stageMarkers(stage, board?): Marker[]`(`types.ts`。ステージごとにメモ化。T87: board を渡すと `markerMoves` を当てた位置で返し、T90: `markerOff` の測定点を除く。「stage と `markerMoves`・`markerOff` の参照」の組でメモ化。どちらもなければ今のキャッシュ)が `stage.markers` にレールの各格子点 `{ label: 'GND', x, y: ground.y, rail: true }`(x = 0..cols−1)を足して返す。**markers を受け取る関数(`connectionPoints` `pointInfo` `junctionPoints` `floatingEnds` `testerPoints` `renderBoard` `layoutAnnotations` `placeCallout` `contentBounds` など)には `stage.markers` ではなくこれを渡す**。**盤面があるなら board も渡す**(T87。`evaluate.ts`・`diagnose.ts`・`ui/` の hover・selection・coach・coachController・flowModel・gesture・testerMode・overlay・potentialController・play。想定解の `target.ts`・`reference.ts`(想定解を見る)・置き場所のヒントは渡さず、面の定義の位置。`boardTime.ts` はスイッチの時刻だけ使うので渡さない)。`netlistContextOf(stage, board?): NetlistContext` も `types.ts`(board の扱いは同じ。T90: `markerOff` の測定点のプローブも除く)。`activeProbes(stage, board?): StageProbe[]`(`markerOff` を除いたプローブ)。`Evaluation.probeLabels: string[]`(`probes` と同じ並びの測定点の名前。issues があれば空。T90)。UI(`ui/placement.ts`): `markerAddCheck(board, stage, to)`(消えている番号の小さいラベルを `to` に出す。残りがなければ `MARKER_MAX`、置けない点は `markerMoveProblem` の理由)・`markerRemoveCheck(board, stage, label)`(最後の 1 つは `MARKER_LAST`)。`validateStage` は「`ground` が必須で盤の中」「markers に GND がない」「マーカーがレールの行にない」「固定部品の本体がレールの行にない」を検証する。
- **動かせる電源と OUT**(T87。`stages/fixtures.ts`、純粋): `movableFixedPartIds(stage): ReadonlySet<string>`(電池・信号源の固定部品のうち、面の定義の位置でどの端子も他の固定部品の端子・固定の配線の線分上の点・`stage.markers` と重ならないもの)、`movableMarkerLabels(stage)`(`stage.markers` のうち、点が固定部品の端子・固定の配線の線分上の点と重ならないもの)。どちらもステージごとにメモ化。39 面では、動かせない電源は id 17・18・22・31〜36、動かせない OUT は id 8・9・10・18・19・20・24・31・33〜37(`fixtures.movable.test.ts`)。`markerRulesOf(stage): MarkerRules`、`restoreFixtures(stage, board)`(セーブから戻した盤面の、動かせない固定部品を面の定義の位置に戻し、動かせない OUT の `markerMoves` を消す。動かせる固定部品は位置・向きだけ残す。変わらなければ同じ参照)。UI(`ui/placement.ts`): `moveCheck(board, stage, id, x, y, movable?)`・`rotateCheck(board, stage, id, movable?)`(movable に入った固定部品は `allowFixed` で試す。重なりの検査は同じ `placementConflict`)、`markerCheck(board, stage, label, to): EditResult`(`markerMoveProblem` → `moveMarker`)。
- 配置の目安(T29): OUT は x = 10 か 11(右端から 2〜3 列目。幅 15 の面 30 は 12 か 13。T54)、レールから 4 マス以上上。2 つの OUT は 3 マス以上離す。電池は x = 6 に縦置きで − をレールへ。
- **電池の支給**(T31): 電圧を指定する面 2〜7 は、電池を固定部品(id `b1`、(6,8) rot 90。面 2〜5 は 9 V、面 6・7 は 5 V)にする。`limits.battery` と `allowedValues.battery` は持たず、`reference` に電池は入れない。面 1 だけは手持ちの電池から選ぶ。
- **段階ヒント**(T36): `hints` は 1〜3 個の空でない文字列。`validateStage` は配列でない・空の配列・空文字・4 個以上を拒否する(旧形式の `hint` も拒否)。面 1 だけ 2 個、ほかは 3 個。
- 支給(`debut`)の品物: 面 3 `resistor:1800` ×2 / 面 33 `diode` ×1(練習の面。面 8 の 1 個と合わせて 2 個) / 面 5 `switch` / 面 6 `capacitor:0.00001`・`capacitor:0.0001`・`capacitor:0.001` 各 1 / 面 7 `spdt` / 面 8 `diode` / 面 11 `pot:10000` / 面 14 `varcap:0.0001` / 面 16 `inductor:10`・`resistor:100` / 面 21 `led` / 面 22 `zener:5.1` / 面 23 `npn` / 面 26 `opamp`。`validateStage` はキーを `parseItemKey` で検証する。
- JSON は `src/stages/data/stageNN.json`。`index.ts` で import し、`validate.ts` で検証してから返す。
- 目標波形は `target.ts` が**実行時に**想定解をシミュレートして作り、ステージごとにメモ化する(手計算の値は使わない)。想定解がバンドルに含まれるのは MVP では許容する。
- 公開関数(T07 で実装済み):
  - `index.ts`: `allStages(): StageDef[]`(検証済み・id 昇順。初回呼び出しで検証)、`getStage(id)`(なければ `Error`)。
  - `validate.ts`: `validateStage(raw: unknown): StageDef`。不正なら `ステージ定義が不正です: <場所> <理由>` の `Error`。判定の `fromS`(waveform は省略可)は 0 以上 durationS 未満(T49)。oscillation の面は `getTarget` で想定解を解き、判定区間に 2 周期以上(hz × (durationS − fromS) ≥ 2)発振していなければ拒否する。
  - `target.ts`: `getTarget(stage): Target`(`WeakMap` でメモ化)。想定解 + 固定部品をシミュレートし、プローブごとに 200 点へ間引く。ripple の面は `fromS` 以降の全ステップの平均を `average` に入れる。oscillation の面は `measureOscillation` の値を `oscillation` に入れる(発振していなければ Error)。
  - `worlds.ts`(T55、T73): `WORLDS: readonly WorldDef[]`(`{ id; title; stages: readonly number[]; opensAfter?: number }`。`opensAfter`(T103)はそのワールドの最初の面を開く面の id。`stages` はそのワールドの面の id を並び順に。1 直流と時間 `[1,31,2,32,3,4,5,38,6,7,39,8,9,33,10]`(15 面)・2 波の形を変える 11〜15・3 コイル `[16,17,34,18,19,20]`・4 半導体 `[21,22,23,35,24,36,25]`・5 オペアンプ `[26,27,28,29,37,30]`・6 調べる `[40,44,41,45,42,46,43,47]`(`opensAfter: 10`)・7 増幅 `[50〜58]`(`opensAfter: 25`)・8 論理 `[60〜71]`(`opensAfter: 23`)。全 68 面・8 ワールド(15・5・6・7・6・8・9・12)。T73〜T117)。面の id はセーブのキーで不変、**並び順と表示の番号はここから決める**。純粋関数(末尾の引数 `worlds = WORLDS` でテスト用に並びを差し替えられる): `stageOrder()`(全ワールドをつないだ id の列)、`orderIndex(id)`(0 から、なければ −1)、`displayNo(id)`(1 から。表示の「面 N」。なければ 0)、`nextStageId(id)`(最後・なければ null)、`worldOf(id)`、`groupByWorld(stages)`(ワールドの順・ワールド内は並び順に `{ world; stages }`。面のないワールドは出さない)。`StageDef.practice?: true` は練習の面で、一覧のカードと play のヘッダーに `ui/practiceTag.ts` の `.practice-tag`「練習」を出す。goal・hints に「面 N」と書くと `validateStage` が拒否する(題名で言い換える)。
  - `cost.ts`: `boardCost(board)`。固定部品を除く部品の `PRICES` の合計(`PRICES` にない種類は 0)。T104: `board.repaired` の固定部品は値段を足す。`getTarget` の `referenceCost` と「想定解を見る」は `withStageFixtures(stage, stage.reference)` で数える(固定部品は今までどおり 0)。
  - `blackBox.ts`(T106、純粋): `isBlackBoxStage(stage)`・`measuresOnly(stage)`(実験室か answer の面 = 測るだけ。graph・measure の見出し・手がかりが実験室と同じ扱いにする)・`blackBoxParts(box)` / `blackBoxWires(box)`(id を box-<id>、fixed: true にしたもの。メモ化)・`withoutBlackBox(board)`・`isCorrectChoice(box, index)`・`answerStars(tries, measures, budget)`(`{ clear: true, precision: tries === 1, cost: measures ≤ budget }`。tries は正解を含めて答えた回数)・`checkBlackBox(stage, fail)`(`validateStage` が使う: answer と blackBox はどちらも、またはどちらもなし・w,h ≥ 2・盤の中で GND レールの行にかからない・端子 2 つ以上・縁の点で重複なし・部品(端子と本体)と配線が箱の長方形の中・id の重複・choices 2〜6 個で correct ちょうど 1 つ・measureBudget ≥ 1 の整数・固定部品/固定の配線/マーカーが箱の中にない)。`constraintsOf` は `blackBox` を渡すので、想定解(実験の回路)も箱の中に置けない。**`withStageFixtures(stage, board)` は箱の部品・配線も足す**(評価・目標・流れ・電位・想定解を見る)。プレイヤーの盤面(履歴)は `withPlayerFixtures(stage, board)`(固定部品と固定の配線だけ。`state.ts` の `gotoStage`・`loadReference`)。
  - `custom.ts`(T108、純粋): `customStageFromLab(input: CustomStageInput): { stage } | { error }`。input は `{ settings: LabSettings; board(実験室の盤面); removed: string[](プレイヤーが置く部品の id); mode: 'blank' | 'fill'; title; goal; tolerance(`CUSTOM_TOLERANCES` = 0.05・0.1); fromS?; sameTypeUnlimited; hints(0〜3。trim して空は捨て、0 個なら `CUSTOM_DEFAULT_HINT`) }`。面は id 0・`custom: true`・`durationS`/`dtS`/`board`/`ground`/`allowedValues`(コンデンサは 1 nF〜)は `labStageFor(settings)` と同じ・測定点は `markerOff` を除き `markerMoves` の位置・`fixedParts` = 残す部品(`f1`〜、fixed)・`limits` = 外した種類ごとの数(`sameTypeUnlimited` なら `CUSTOM_SAME_TYPE_LIMIT` = 99)・judge `{ type: 'waveform', tolerance, fromS? }`・`circuitName` = 題(goal が空なら既定の文)。`fill` は配線すべてを `fixedWires`(`fw1`〜)、外した部品の位置と向きを `slots`、`reference` は外した部品(`p1`〜)だけ。`blank` は `reference` = 外した部品 + 配線すべて(`w1`〜)。error: 題が空・外す部品が 0 個・外す部品が電池・信号源だけ(他の部品と一緒なら可)・誤差が候補にない・ヒント 4 個以上・`validateStage` の失敗・`checkCustomStage` の理由。`checkCustomStage(stage): string | null`(ファイル・URL から読むときも使う): 想定解の issues・ショート・`sim.warnings`・焼け・自分の判定に不合格、何も置かない盤(固定だけ)で合格(「部品を置かなくても目標と同じになります」)を拒否。`customStageId(index)` = `CUSTOM_STAGE_ID_BASE`(1000)+ index。信号源の置き場所の印(`slots` の acSource)は custom の面だけ許す(`validateFixtures.ts`)。
  - `fault.ts`(T104、純粋): `isFaultStage(stage)`・`isRepairable(part)`(固定・2 端子・電池と信号源以外)・`repairableIds(stage)`(故障の面の交換できる固定部品の id。メモ化)・`isRepaired(board, id)`・`repairPart(board, id)`(`repaired` に足す。交換できない・交換済みなら同じ盤面)・`checkFault(stage, fail)`(`validateStage` が使う: 部品がない・2 端子でない・電池/信号源・value の抜け・候補にない値・元と同じ値・value 以外の value・故障のない面の `reference.repaired`・交換できない部品の `reference.repaired` を拒否)。故障の面では `movableFixedPartIds`・`movableMarkerLabels` は空(電源も OUT も動かせない)。`getTarget` は `netlistContextOf(stage, { repaired: 想定解の repaired })` で直した回路を解く。
  - `types.ts`: `StageDef`、`constraintsOf(stage): BoardConstraints`(`validateBoard` に渡す形へ組み替える。`StageDef` は `board.cols/rows` を持つので直接は渡せない。自由な面は全種類の上限の記録を入れる)、`isFreeStage(stage)`・`typeLimitOf(stage, type)`(T50)、`isTimingLocked(stage)`(T70。`switchEvents` があるか。`constraintsOf` は `durationS` も渡す)。`validateStage` は `reference` の timing の形を調べ、時刻が決まっている面の `reference` が timing を持てば拒否する。
- 盤面の評価は 1 つの関数にまとめ、UI もテストもこれを使う:

```ts
// src/stages/evaluate.ts
export interface Evaluation {
  issues: string[];          // 検証エラー(範囲外・上限超え・許されない値など)。空でなければ sim/judge は null
  sim: SimResult | null;
  judge: JudgeResult | null;
  probes: Probe[];
  pointNodes: Record<string, NodeId> | null; // 格子点 "x,y" → 節点(5.4。テスター用)。issues があれば null
  playerCost: number;
}
export function evaluateBoard(stage: StageDef, board: BoardState): Evaluation; // board は固定部品込み
```

`evaluateBoard` と `getTarget` は `simulate(netlist, { duration: stage.durationS, dt: stage.dtS })` で解く。`validateStage` は `dtS` が `ALLOWED_DT_S`(`types.ts`)にない値ならエラーにする(`lab`・`custom` の面は 1e-6 以上かつ `round(durationS / dtS)` ≤ 20000 を確かめる。T91・T108)。`evaluateBoard` は内部で `withFixedParts` を通すので、固定部品が欠けた盤面でも評価できる(すでにあれば何もしない)。`playerCost` は `issues` があっても計算して返す。

- 外れたときの手がかり(T24。`src/stages/diagnose.ts`、純粋):

```ts
export interface Diagnosis { messages: string[]; close: boolean }  // messages は最大 2 件
export function diagnose(stage: StageDef, target: Target, evaluation: Evaluation, board?: BoardState): Diagnosis;
```

  `issues` あり・判定なし・合格・ショートは `{ messages: [], close: false }`。waveform はプローブごとに ①変化しない(出力の振り幅 < 目標の 10%)②平均が高い/低い(|差| > `bandHalfWidth`)③変化が速い/遅い(基準の高さを横切る時刻の差 > 観測時間の 5%。届かなければ「目標の高さまで届いていません」)を、①②③の順に集めて先頭 2 件。プローブが 2 本ならラベルを付ける。waveform の fromS があれば判定区間の点だけで考える(速い/遅いのしきい値は判定区間の長さの 5%)。ripple は ①平均が高い/低い ②リップルが上限の n 倍。oscillation(T49)は ①「発振していません」②「周波数が 12% 高い/低い」(相対誤差 > tolerance)③「振れ幅が 0.8 V 大きい/小さい」(相対誤差 > tolerance)。プローブが 2 本なら先頭に「OUT1: 」。close は 誤差 ≤ 2 × tolerance(ripple はリップル ≤ 2 × rippleMaxV も)。書式は `ui/format.ts` の `formatQuantity`。

  T69: `board`(測定した盤面。固定部品は内部で足す)を渡すと、`openTerminals` が 1 つ以上あるとき messages の先頭に「つながっていない端子が N か所あります(黄色の輪)」を入れ、ほかの手がかりは 1 件だけ残す(close は変えない)。`measureHints` は `measurement.board` を渡す。

## 7. 進行と経済(src/game)

```ts
// economy.ts(初期案。プレイテストで調整)
export const PRICES = { battery: 10, resistor: 5, switch: 20, spdt: 20, capacitor: 30, diode: 40, inductor: 40, pot: 30, varcap: 40, led: 15, zener: 40, npn: 50, pnp: 50, nmos: 50, pmos: 50, opamp: 60, gateAnd: 30, gateOr: 30, gateNot: 20, gateNand: 30, gateNor: 30, gateXor: 40 } as const; // 種類ごと(値によらない。setting も関係しない)
export const REWARD_FIRST_CLEAR = 20;
export const REWARD_PER_STAR = 5;          // 新しく取った星 1 つごと(クリアの星も含む)
export const INITIAL_INVENTORY: Readonly<Record<ItemKey, number>> = {   // T31: 品物ごと
  'battery:1.5': 1, 'battery:9': 1, 'resistor:1000': 2, 'resistor:2000': 1, 'resistor:10000': 1, 'resistor:20000': 1,
};
export const SELL_RATE = 1.0;              // 買値と同額で売り戻せる
export const PART_DEBUT_STAGE = { battery: 1, resistor: 2, switch: 5, capacitor: 6, spdt: 7, diode: 8, inductor: 16, pot: 11, varcap: 14, led: 21, zener: 22, npn: 23, pnp: 55, opamp: 26, nmos: 65, pmos: 66, gateNand: 68, gateXor: 70 } as const; // この面をクリアするとショップで買える
/** 初登場ではないが、この面(id 68)のクリアで買え、実験室に出る(T121。「新しい部品」には出さない)。`progress.ts` の `debutStageOf(type)`(export)は `PART_DEBUT_STAGE[t] ?? PART_UNLOCK_STAGE[t]` */
export const PART_UNLOCK_STAGE = { gateAnd: 68, gateOr: 68, gateNot: 68, gateNor: 68 } as const;
/** ショップの品物(T185。desk は T186)。 */
export type GoodKind = 'board' | 'wire' | 'tool' | 'desk';
export interface GoodDef { id: string; kind: GoodKind; name: string; price: number; note: string; fact?: string /* 飾りの一言(T186) */ }
export const GOODS: readonly GoodDef[]; // board-green/board-paper/board-navy 120・wire-red/wire-orange/wire-green 60・calc(回路の電卓)200・飾り(T186。値段の順)desk-mug 30・desk-plant 60・desk-tester 80・desk-iron 100・desk-breadboard 120・desk-tube 150・desk-scope 250・desk-trophy 500(合計 2030)
```

- **ショップの品物**(T185、`game/goods.ts`、純粋): `goodOf(id)`・`boughtGood(save, id)`(`goods` にあるか。授業モードを見ない。売れるかの判定)・`ownsGood(save, id)`(買ったか、`classroom`・`debugUnlockAll` なら GOODS のすべてで true)・`goodSellPrice(good)`(`price × SELL_RATE`)・`buyGood`(1 回だけ。買い済み・コイン不足は Error。授業モードでも払って買える)・`sellGood`(買った値段を戻し、使っている見た目なら `look` からも外す)・`setLook(save, 'board' | 'wire', id | undefined)`(持っていない・種類違いは Error。undefined で元に戻す)・`resetLook`・`activeLook(save)`(今当てる見た目。持っていない品物(授業モードを外した後など)は外す)・`parseGoods`/`parseLook`(parseSave から)。`LookKind = 'board' | 'wire'`。部品の `buy`/`sell` とは別。

- 交流電源は MVP では売らない(自由制作は対象外)。切替スイッチ(spdt)の価格は設計書にないため、スイッチと同じ 20 とする。
- ワールドに `opensAfter`(面の id。T103)があれば、そのワールドの最初の面は「`opensAfter` のクリア」だけで遊べ(並びの 1 つ前は見ない)、2 面目以降の「1 つ前・2 つ前」はそのワールドの中だけで数える。`opensAfter` のないワールドは次の規則のままワールドをまたいで数える。
- 面は「並び(`stageOrder()`)の最初」「1 つ前の面がクリア済み」「2 つ前がクリア済みで、1 つ前が初登場の面(`PART_DEBUT_STAGE` の値の id)でない」のどれかで遊べる(T50、T73 で並び順に。次の 2 面まで先に遊べ、初登場の面は飛ばせない)。
- 素子は、その素子が初登場する面をクリアするとショップで買える(電池・抵抗は面 1・2)。
- 初登場の面に初めて入ったとき、`debut` の品物を手持ちに加える(1 回だけ)。
- 手持ちは**品物ごと**、面の上限は**種類ごと**(T31)。盤面に置ける数 = min(種類の上限 − 盤上のその種類, 手持ちのその品物 − 盤上のその品物)。`allowedValues` にない値の品物は 0。種類の上限は `typeLimitOf`(自由な面は電池 0・ほか無制限なので、手持ちだけで決まる。T50)。
- 値段は種類ごと(値によらず同じ)。売値は同額。
- 報酬: 初回クリアで REWARD_FIRST_CLEAR。さらに、その面でこれまで持っていなかった星 1 つごとに REWARD_PER_STAR。

```ts
export interface SaveData {
  version: 4;
  coins: number;
  inventory: Record<ItemKey, number>;   // 品物ごと(0 の項目はなくてよい)
  stages: Record<number, { cleared: boolean; stars: { clear: boolean; precision: boolean; cost: boolean }; lastBoard?: BoardState }>;
  debutsGranted: number[];   // debut を支給済みの面 id
  lab?: { board?: BoardState; source?: SourceParams; settings?: LabSettings };   // 実験室の盤面(T72。省ける。version は上げない)。source は T88 までのセーブを読むためだけで、T89 から書かない
  debugUnlockAll?: true;                                  // デバッグ用の全開放(T79。省ける。parseSave は true のときだけ残す)
  classroom?: true;                                       // 授業モード(T96。省ける。実験室がすぐ開き、全種類が出る)
  learned?: string[];                                     // 修了した単元の id(T141。修了した順。省ける。parseSave は形違いならこの項目だけ捨てる)。applyLearned で初回 +LESSON_REWARD(5)コイン
  custom?: CustomEntry[];                                 // 自作の問題(T108。省ける。読み込んだ順)。CustomEntry = { key; stage(id 0); addedAt; cleared?: true; best?: StageStars }
  goods?: string[];                                       // 買った品物の id(T185。買った順。省ける。parseSave は GOODS にない id と重複を捨てる)
  look?: Look;                                            // 使っている見た目(T185。Look = { board?: string; wire?: string }。parseSave は ownsGood で種類の合う id だけ残す)
}
```

- **全開放**(T79): `debugUnlockAll` があると、`canPlay` は並びにあるすべての id で true(並びにない id は false)、`canPlayLab` は true、`isPurchasable` は値段のある品物すべてで true。クリア・星・`debutsGranted`・コインは変えず、星の合計・全面クリアの判定は本当にクリアした面だけで数える。付け外しは `state.ts` の `setUnlockAll(store, on)`。
- **手持ちを使わない面**(T108): `types.ts` の `isInventoryFree(stage)` = `stage.lab || stage.custom || stage.lesson`。手持ちを見ない分岐(`trayItems`(値は候補のすべて)・`defaultPlaceKey`・`swapChoice`(free)・`ownedSwapKeys`・交換のポップアップ(最初から値の格子、`lab` の桁。ただし単元の面は `lessonSwapKeys` の使える値のチップ 1 段でショップなし、トレイは `trayGroups(types, true)` で種類ごとのボタン。T176)・選んだ部品の交換・ショップの売れる数)はこれを見る。実験室だけの分岐(`labUnlockedTypes`・`trayTypes` の開放・`LAB_LIMITS`・測定点を足す・消す・信号源の「設定」・グラフの ms 表記など)は `stage.lab` のまま。自作の問題では `placeableItemCount` = 種類の上限 − 盤上のその種類(手持ちを見ない。allowedValues は見る)、`fitBoardToInventory` は上限だけで外す。トレイの種類は `limits` が 1 以上の種類(ふつうの上限のある面と同じ)。
- **自作の問題の保存とファイル**(T108、純粋): `game/stageFile.ts` の `StageFile`(`{ format: 'circuit-puzzle/stage'; version: 1; stage }`)・`toStageFile(stage)`(id を 0 に)・`stringifyStageFile`(2 文字字下げ)・`parseStageFile(text): { file } | { error }`(JSON・format・version・stage の形・`custom: true`・`validateStage`・`checkCustomStage`)・`encodeStageShare(file)`・`decodeStageShare(text)`(T96 と同じ deflate-raw + base64url。共通の `game/shareCodec.ts` の `packShareText`・`unpackShareText`・`compactJson` を `labShare.ts` も使う)・`fnv1a32(text)`(UTF-8 のバイト列、16 進 8 桁)・`customKeyOf(stage)` = `fnv1a32(stringifyStageFile(toStageFile(stage)))`。`game/customStages.ts` の `customEntriesOf(save)`・`addCustomStage(save, stage, now): { save; key; added }`(末尾に足す。同じ key は増やさず同じ save)・`removeCustomStage(save, key)`(最後の 1 つで `custom` ごと省く)・`recordCustomResult(save, key, stars)`(星は論理和、clear なら `cleared`。コインは変えない)・`parseCustomEntries(raw)`(`parseSave` が使う。key が 16 進 8 桁でない・`custom` の印がない・`validateStage` が通らない・同じ key の 2 つ目は捨てる。読むときは想定解を解き直さない)。version は 4 のまま。
- **実験室の進行**(T72): `canPlayLab(save)` = 面 10(`LAB_UNLOCK_STAGE`)をクリア済み。盤面は `stages` ではなく `save.lab.board` に保存する(`saveLabBoard` は盤面だけを書き、古い `source` は消す。T89)。`labUnlockedTypes(save)`(T89)= 電池・信号源と、置ける種類のうち初登場の面(`PART_DEBUT_STAGE`)をクリア済み・1 個以上持っている・全開放のもの(`CATALOG` の順。トレイに出す種類)。`placeableItemCount` は `stage.lab` のとき手持ちを見ず、開放済みの種類なら `Infinity`、そうでなければ 0。`fitBoardToInventory` は実験室では何もしない。`parseSave` は `lab` の盤面・信号源を別々に検証し、不正な項目だけ捨てる(どちらも空なら `lab` ごとなし)。

- セーブの盤面の部品の種類は `catalog.ts` の `PART_TYPES` で検証する(T44。前は save.ts に独自の一覧があり、新しい種類を含む盤面でセーブ全体が初期化された)。`setting` は adjustable の部品だけが 0〜1 で持つ(T45。外れたらその盤面を含むセーブは不正)。`timing` は switch・spdt だけが `timingProblem` を満たす形で持てる(T70。外れたらその盤面を含むセーブは不正。省略できる項目なので version は上げず、古いセーブはそのまま読める)。
- 保存キー: `circuit-puzzle:save:v1`(version が上がっても変えない)。version 1〜3 のデータも読める(7.1 を参照)。読み込み失敗・破損時は初期データで始める(例外を外に出さない)。
- 書き出し: SaveData を JSON 文字列にする。読み込み: 検証して不正なら拒否。

### 7.1 進行ロジックとセーブ(T15 で実装済み)

`SaveData` と `StageStars` / `StageProgress` は `progress.ts` が export する。すべて純粋関数で、SaveData を書き換えず新しいものを返す。

```ts
// src/game/progress.ts
createInitialSave(): SaveData
isCleared(save, stageId): boolean
canPlay(save, stageId, worlds?): boolean              // 7 の解放の規則(T50。T73 で並び順。並びにない id は false)
unlockSources(stageId, worlds?): number[]             // 解放の条件の面の id(どれかをクリアすると遊べる。並びの順。最初の面は []、id 5 は [3, 4]、id 6 は [5]。opensAfter のワールドの最初の面は [opensAfter]。T103)
nextPlayableId(save, stageId, worlds?): number | null  // 結果シートの「次へ」の行き先。並びで次の面。最後の面・次がまだ遊べないときは null(「一覧へ」になる。T103)
LAB_UNLOCK_STAGE = 10                                 // 実験室を開く面の id(表示は displayNo)
ownedCount(save, key) / ownedTypeCount(save, type)     // 品物の手持ち / その種類の品物の合計(T31)
enterStage(save, stage): { save; granted }            // debut を 1 回だけ支給。granted: Record<ItemKey, number> は UI 表示用(なければ {})
applyClear(save, stageId, stars, board): { save; coinsEarned }  // 星は論理和、lastBoard も保存
saveStageBoard(save, stageId, board): SaveData        // 未クリアでも途中の盤面を保存
priceOf(type): number | undefined                     // PRICES の値段
isPurchasable(save, key): boolean                     // キーが正しく、種類の PART_DEBUT_STAGE の面がクリア済み、かつ PRICES にある
buy(save, key) / sell(save, key): SaveData            // 1 個ずつ。不可なら Error。売って 0 になった項目は消す
placeableItemCount(save, stage, board, key): number   // 7 の式。固定部品は数えない(T31)
fitBoardToInventory(save, stage, board): BoardState   // 前回の盤面を、品物ごとの手持ちと種類ごとの上限(typeLimitOf)に合わせる(超えた部品を後ろから外す。固定部品・配線は残す)

// src/game/save.ts
interface KeyValueStorage { getItem(key): string | null; setItem(key, value): void }
SAVE_KEY = 'circuit-puzzle:save:v1'
loadSave(storage): SaveData        // ない・壊れ・形違い・getItem の例外は createInitialSave()
writeSave(storage, save): void
exportSave(save): string / importSave(text): SaveData   // 不正なら Error
parseSave(raw: unknown): SaveData | null           // 返り値は常に version 4。version 4 の手持ちのキーは parseItemKey で検証する
// T74: lastBoard の固定の配線は読むときに捨て(parseBoard)、gotoStage も withoutFixedWires のあと withStageFixtures で付け直す
// T87: lastBoard の markerMoves を読み書きする(形が不正なら項目ごと捨てる。盤面は読む)。動かした固定部品は lastBoard の位置で戻る
//      (withFixedParts は同じ id を重ねない)。gotoStage は withStageFixtures のあと restoreFixtures で、動かせない固定部品・OUT を面の定義に戻す
// T56: lastBoard の長さ 0・重複の配線は拒否せず normalizeWires で掃除して読む。UI の gotoStage も fitBoardToInventory のあとに normalizeWires を通す
// 移行(T31): version 1〜3 の手持ち(種類ごと)は PRICES の値段でコインに換えて返し、手持ちは INITIAL_INVENTORY、
// debutsGranted は空にする(面に入り直すと新しい支給を受け取る)。コイン・星・クリアは残す。
// version 1・2 の lastBoard は捨てる(盤の座標が変わったため。v1 → 13×13、v2 → GND レール)。version 3 の lastBoard は残す
```

## 8. UI(src/ui)

- 画面: `stageSelect`(面の一覧と星)、`play`(盤面・グラフ・トレイ)、`shop`、`result`(play の上に重ねる)。
- スマホ縦画面が基準。上から ヘッダー(面の名前・コイン・元に戻す/やり直す/全消去)、盤面、グラフ(折りたたみ可)、部品トレイ。幅 520 px を上限に中央寄せ。
- 盤面とグラフは SVG。タップ領域は 44 px 以上。
- 色は CSS 変数で定義し、`prefers-color-scheme: dark` に対応する。グラフは色だけでなく線種で区別する(目標 = 破線、許容幅 = 帯、出力 = 実線)。
- 回路を変えるたびに `boardToNetlist → simulate → judge` を実行する。連続操作中は requestAnimationFrame で 1 フレーム 1 回にまとめる。
- 開発時だけ `window.__cp` にデバッグ用の関数を出す(`import.meta.env.DEV` で囲む): `loadReference(stageId)`、`getState()`、`unlockAll(on = true)`(T79。全開放の付け外し)、`goto(stageId)`、`measure()`(演出なしで出力して結果まで進める)、`place(type, x, y, rot = 0, value?)`(T42。`ui/devPlace.ts`。面の上限・手持ち・許される値を無視して今の盤に部品を 1 個足す。履歴に 1 件。種類・向き・盤の外・重なりで置けなければ console に理由を出して何もしない。交流電源には仮の params 5 V・10 Hz)。ブラウザでの動作確認に使う。
- UI の文言は日本語。

### 8.1 骨格(T09 で実装済み)

- `store.ts`: `createStore<T>(initial)` → `Store<T> { getState; setState(updater); subscribe(listener(state, prev)) → unsubscribe }`。updater が同じ参照を返したら通知しない。
- `state.ts`: `AppState { screen: 'stageSelect' | 'play' | 'shop'; play: PlayState | null; save: SaveData; shopFrom: number | null }`、`PlayState { stageId; history: History<BoardState>; granted; restored }`(`history.present` は固定部品込み)。`MountScreen = (root, store) => unmount` が各画面モジュールの形。遷移は `gotoStage(store, id)`(固定部品だけの盤面から始める。T144 から `learn` は引き継ぐ)・`gotoStageSelect`・`gotoShop`(面から来たときは `play` を残す。T80)。
- `app.ts`: `startApp(root): AppStore`。`screen` か `play.stageId` が変わるたびに現在の画面を unmount して新しい画面を mount する(同じ面の中の `play.history` の変化では作り直さない。盤面などの再描画は各画面が `subscribe` で行う)。
- `dom.ts`: `h(tag, attrs, ...children)`。要素を作る小さなヘルパ。
- `screens/play.ts` のクラス名: `.header` `.goal`(常に目標文。2 行まで `line-clamp`、はみ出すと「…」。タップ・Enter で全文をシート)`.board-area`(残りの高さを使う。上端中央に知らせのバナー `.board-banner`)`.graph-area`(3 段: 見出し行 `.graph-head` = 左に「▶ 出力」ボタン `.graph-run`・測定結果 `.graph-info`(1 行。折り返さない)・右端に 44 px 角の開閉ボタン `.graph-toggle`(▾/▸)/ 状態の行 `.graph-status`(常に 1 行 22 px)/ `.graph-body`。`.collapsed` で状態の行と本体を畳む)`.tray`(1 行目にコストの目安 `.tray-cost`、2 行目に部品トレイ `.tray-body`。T38 から部品を選んでいる間も出したまま。選んだ部品の操作は盤の上のツールバー `.part-toolbar`)。グラフの開閉状態は play 画面のローカル変数。グラフ本体の高さは `clamp(110px, 22dvh, 190px)`(375×812 でグラフを開いて部品を選んでも `.board-area` が 330 px 以上)。
- ヘッダーの元に戻す/やり直す/全消去ボタン(T12 でつないだ。8.4 を参照)。
- `styles/`(T27 で `styles.css` を分割): 入口は `styles/index.css`(`main.ts` が読み込む)。元のファイルを上から順に切り出したので、**`@import` の順を入れ替えない**(後勝ちの上書きがある)。`base.css`(変数・暗い配色・`#app`・ヘッダー・ボタン)→ `layout.css`(面の一覧の基本・play 画面の配置・バナー)→ `board.css`(盤の svg の中)→ `graph.css`(グラフ・オシロスコープ・ショートの警告)→ `graph-status.css`(T28。状態の行と手がかりの全文)→ `panels.css`(トレイ・操作パネル・選択の枠と配線のプレビュー)→ `sheet.css`(ダイアログ・スライダ・シート・コイン)→ `screens.css`(面の一覧の星・ショップ・結果シート・テスターのピン・想定解)→ `shop.css` → `clear.css`(T35。「一致!」・拡大のトグル・たたんだ結果シート)→ `wide.css`(T34。広い画面・マウスのホバー・操作の一覧)。主題がまたがる規則(例: `.header` の詰めは `sheet.css` と `screens.css`)もあるので、セレクタは grep で探す。新しい規則は、上書きしたい規則より後のファイルに足す。
- 色・余白・角丸・文字サイズは `:root`(`styles/base.css`)の CSS 変数(`--bg` `--surface` `--text` `--accent` `--tap` など)。暗い配色は `prefers-color-scheme: dark` で上書き。`#app` は幅 520 px 上限で中央寄せ、高さは `100dvh`。

#### 広い画面(T34 で実装済み)

- 条件は `@media (min-width: 900px) and (min-height: 560px)`。JS は `layout.ts` だけで判断する: `WIDE_QUERY`、`isWide()`、`onWideChange(listener) → unsubscribe`、`sheetDock(host)`(広い画面で host の `.screen` の中の `.sheet-dock`。なければ null)、`dockOverlay(host, overlay, box) → cleanup`(広い画面ならオーバーレイに `.docked` を付け、箱をドックの下端に `position: fixed` で幅・left・bottom・max-height を合わせる。resize と条件の変化で置き直す)。CSS は `styles/wide.css`(条件の文字列をそろえること)。
- 広い画面では `#app` の上限が 1440 px(一覧とショップは 1100 px)。play は `.screen.play` を grid にし、ヘッダーは全幅、左 `.play-main`(`.goal` と `.board-area`)、右 `.play-side.sheet-dock`(幅 `--side-width` = `clamp(360px, 32vw, 420px)`。`.graph-area` と `.tray`)。狭い画面では `.play-main` `.play-side` は `display: contents` なので 1 列のまま。
- 右の列: グラフ本体は `clamp(220px, 38vh, 360px)`、開閉ボタンは出さず常に開く(狭い画面で畳んでから広くなったら play が開く)。トレイは列の残りの高さを使い(高さはレイアウトだけで決まる)、種類のボタンは 3 列の格子(T82。`.tray-types` を `repeat(3, 1fr)`、行の高さ 44 px)で、あふれたら縦スクロール。1280×800 で `.board-area` 868×720、`.graph-area` 370 px、`.tray` 377 px。
- シートと確認ダイアログ: `openSheet` と `confirmDialog` が `dockOverlay` を呼ぶので、広い画面の play では右の列の下部に重なる(背景は薄く `rgb(0 0 0 / 0.12)`、外側のクリックで閉じるのは同じ)。呼び出し側は変えていない。
- ヘッダーは `screens/playHeader.ts` の `createPlayHeader(stage, store): PlayHeader`(戻る・題名・コイン・元に戻す・やり直す・全消去・ヒント・電卓・実験室の回路と設定)、合格したときの処理(クリアの記録と結果シート・想定解を見る)は `screens/playPass.ts` の `createClearHandler({ store, stage, screen, openOverlay })`(T104 で 400 行対策として play.ts から分けた。T106 で `createPassHandler` から改名し `{ pass; answered }` に)。ブラックボックスの面ではヘッダーに「答える」と測った回数も出す(T106)。単元の面は `.screen.lesson`(`styles/lessonPlay.css`。狭い画面だけ: ヘッダー 1 行・目標の文は全文・グラフを低く・真理値表は高さ制限なし。T179)。 `ownsGood(save, 'calc')` のときヒントの右に `button.calc-button`(`aria-label`「回路の電卓」、「🧮 電卓」。狭い画面は 🧮 だけ。研修の面・自作・実験室でも出す)を出し、押すと `openCalc`(T187)。実験室の「📁 回路」「⚙ 設定」は `aria-label`「回路」「設定」で、文字は `.header-label`。電卓のボタンがあるときの狭い画面はアイコンだけにする(`styles/calc.css`。あふれ対策)。
- テスター・範囲・消すのボタンは `screens/playBoardTools.ts`(play.ts の分割。DOM): `createBoardToolButtons(lab?, locked?): { tester, select, erase, probe? }`(盤の右下に並べるボタン。locked(故障の面。T104)は「範囲」「消す」を hidden)、`attachBoardTools(buttons, interaction, setTesterRow(on, diff)): { sync(); setTesterDiff(text) }`(3 つは同時にオンにならない。クリックを interaction につなぎ、`sync()` は `onToolChange` でボタンの `.on` / `aria-pressed` を合わせ、テスターの状態と差は `setTesterRow` で状態の行へ渡す)。
- キー操作は `screens/playKeys.ts` の `attachPlayKeys(actions) → detach`(元に戻す・やり直す・`T` テスター・`+`/`=`/`;` 拡大・`-` 縮小・`F` 回路に合わせる・`Enter` 出力)。入力欄にフォーカスがあるとき、`isBlocked()`(play は シート・ダイアログが開いている・全消去の確認中・測定の演出中)のときは効かない。`Enter` はボタン・`role=button` などにフォーカスがあるときはそちらに任せる。`SHORTCUTS`(ボタンの `title` の表記)と `shortcutHelpBody()`(「? 操作」`.board-help.wide-only` のシートの本文 `.help-list`)。
- マウスのホバー(`board/hover.ts` の `createHover(ctx)`、gesture が使う): ボタンを押していないマウスの移動で `pickTarget` し、接続点・配線は `.hover-pointer`、部品の本体は `.hover-grab`(テスター中は pointer)を svg に付け、接続点(と配線の分岐点)には輪 `.hover-point`(r = 8)を重ねる。描き直しのたびに `drawHover()` で付け直す。トレイで品物を選んでいる間と、押したとき・盤の外に出たときは消す。

### 8.2 盤面の描画とズーム(T10 で実装済み)

- `format.ts`: `formatValue(type, value)`(「9 V」「10 kΩ」「100 µF」。値のない素子は空文字)。
- `board/geometry.ts`: `CELL = 40`(1 マスの px。描画は「ワールド座標」= 拡大率 1 の px で行う)、`boardBounds(cols, rows)`(格子点の外側に 0.75 マスの余白を付けた `Rect`)、`rotatePx`、`contentBounds(board, markers, cols, rows)`(**回路の範囲**。マーカー・端子・配線の端点を囲む長方形 + 余白 `FIT_PAD_CELLS` = 1.5 マス。`rail` のマーカーは y だけを含める(T29)。最小 `FIT_MIN_CELLS` = 7 マス四方で、`boardBounds` の内側に収める。何もなければ盤全体)。T58: 値の文字・鍵(`layoutAnnotations`)とマーカーのタグ(`markerTagRect`)も範囲に含め、回路の左端が x ≤ 3 のとき、または何も置いていないとき(固定部品とマーカーだけ)は GND レール左端の接地記号と「GND」の文字(`railSymbolAt` の周り)も含める。
- `board/render.ts`: `renderBoard(svg, board, markers, view: BoardView{cols, rows}, movingIds?, switchAt?, stage?)`。svg の中身を毎回作り直す(viewBox は触らない)。T88: `stage` を渡すと置き場所の印と、動かせる固定部品(鍵の印を描かない。置き場所は `layoutAnnotations` が取ったまま)・OUT のタグの印(動かせるなら ⠿ `.marker-grip`、動かせないなら鍵 `.marker-lock`。点から遠い側の端)を描く。渡さない(想定解を見る)と固定部品はすべて鍵、タグに印なし。タグの幅 `markerTagRect` は文字 + `MARKER_ICON_W`(12 px)。盤の範囲(格子点の外側 0.6 マス)に `.board-frame`(`--board-fill` で薄く塗り、`--board-edge` の枠)を最初に描く。要素に `data-part` / `data-wire` / `data-marker` を付けてある。
- スイッチの開け閉めの記号(T71): `symbolShapes(type, params?, rot?, state?: SwitchState)`(`SwitchState = { closed?: boolean; to?: 'a' | 'b' }` は `board/switchState.ts`。省略は開・a で、トレイ・ドラッグの影はこのまま)。switch の閉は可動の線を b の端子まで倒し、spdt の b は a の記号を上下に折り返した線。`renderBoard(..., movingIds, switchAt?: SwitchAt)` の `SwitchAt = (part) => SwitchState | undefined` で部品ごとの状態を渡し、`updateSwitchSymbols(svg, board, switchAt, changed?)` で記号だけを描き直す。値の文字・鍵の位置(`layoutAnnotations`)は状態によらない。純粋な `switchStateAt(part, ctx, t)`(`board/switchState.ts`。`partSwitchEvents` から t + 1e-9 以下のイベントを適用、イベントなしは開・a、switch・spdt 以外は undefined)。画面側は `screens/switchSymbols.ts` の `createSwitchClock(ctx)`(`at` `reset(t)` `set(t, svg, drawn)`)が時刻を持つ。
- `board/labels.ts`: `layoutAnnotations(board, markers, bounds?)`(T57)。値の文字と固定部品の鍵の印を、候補を順に試して減点が最も少ないものに置く(同点は前の候補)。鍵の印は文字の反対側を先に試し、両側がふさがる(盤の左端の電池など)ときは文字のさらに外側へ 6 px ずつ遠ざけた候補も試す(自分の文字には持ち主を分けて避ける。T78)。文字の候補は 記号の両側 → 2 行に分けた両側(信号源だけ。種類と大きさの間で改行)→ 軸の向きの外側(端子の先)→ 両側を 20 px ずつ遠ざけた位置。減点は 配線・端子・マーカー・先の文字との重なり 1 つ 10、ほかの部品の `partBox` との重なり 30、盤の枠 `bounds`(`boardRect(cols, rows)` = `boardBounds` を x0/y0/x1/y1 にしたもの)からのはみ出し 100。`placeCallout` も末尾に `bounds?` を受け取る。`render.ts` と `testerMode.ts` が渡す。T29: `markerTagRect(m, markers)`(OUT などのタグの長方形。ふつうは右上、盤の枠(レールの右端 + 0.6 マス)を越えるなら左上)、`railSymbolAt(rail)`(レール左端の外側の接地記号の位置)。
- GND レールの描画(T29): `render.ts` がレールの行の左端から右端まで太い線 `.gnd-rail`(`.gnd-rail-line`)を描き、左端の外側に接地記号と「GND」(`.gnd-rail-text`)を 1 つだけ出す。レールの各点には GND 記号も●も描かない。配線中の `.conn-point` はレールの各点にも出る。
- `board/symbols.ts`: 回路図記号(rot 0 の局所座標、端子 a が原点・b が (80, 0)。spdt は common が原点)。文字は回さず、render がワールド座標で置く。LED はダイオードに外向きの細い矢印 2 本、ツェナーはカソードの線の両端を逆向きに曲げた記号(T46)。
- LED の光(T46。`board/ledGlow.ts`): `tailMean(times, values, fraction = 0.2)`(観測時間の最後の 20% の平均)、`ledBrightness(amps)`(0 mA 以下で 0、`LED_FULL_AMPS` = 20 mA 以上で 1、その間は比例)、`ledGlows(board, evaluation, around?)`(T83 で around = { t, half } を足した。あれば `meanAround` の平均。LED ごとの `{ id, x, y, level }`。位置は渡した盤面の記号の中央、電流は `evaluation.sim.currents[部品 id]`。評価がない・`issues` がある盤は空)、`renderLedGlows(svg, glows)`(svg の最後の子に `.led-glow-layer`(pointer-events なし)を描き直す。T137 で 2 重: 外側のにじみ `.led-glow`(`--led-glow`、半径 14+16·level、不透明度 0.35+0.55·level、ぼかし 8)と芯 `.led-core`(`--led-core`、半径 4+5·level、不透明度 0.55+0.45·level、ぼかし 2)。半径・不透明度は純粋な `glowShape(level)`。本体の三角は `.led-glow-body`(`--led-glow`、fill-opacity = level)で重ねる。`LedGlow` に `ox`・`oy`・`rot` を足した。電位の層 `potentialLayer` の topLayer は光の層があればその前に入れる)。`play.ts` は `draw` のたび(位置は今の盤、明るさは直前の評価)と評価のたびに呼ぶ。
- `board/viewState.ts`(純粋): `ViewState { scale, x, y }`(x, y は表示領域の左上のワールド座標)、`fitView` `zoomAt` `panBy` `clampView`、`autoPanDelta(pointer, size)`(ドラッグ中の指が表示領域の端から `AUTO_PAN_EDGE_PX` = 32 px 以内のとき、`AUTO_PAN_STEP_PX` = 6 px の自動パン量を `panBy` に渡す向きで返す)。拡大率は 0.5〜3 倍(ただし `fitView` だけは `FIT_MIN_SCALE` = 0.3 まで縮められ、0.5 未満のときの `zoomAt` はそれより小さくするだけ。T179)。
- `board/viewport.ts`: `createViewport(svg, bounds, fitBounds = () => bounds): Viewport { fit(); panBy(dxPx, dyPx); zoomBy(factor); getView(); destroy() }`。`bounds` は動かせる範囲(盤全体。`clampView` に渡す)、`fitBounds()` は `fit()` と「ユーザーが触るまで」の初期表示が合わせる範囲(play.ts は `contentBounds`)。svg の `viewBox` を管理し、ResizeObserver でサイズ変化に追従する。`panBy` は画面 px だけ内容を動かす(ドラッグした向きに内容がついてくる)、`zoomBy` は表示領域の中央を基準にする。2 本指のピンチ/ドラッグ、ホイール(**ctrl / ⌘ なしはパン**、ctrl / ⌘ 付きとトラックパッドのピンチは拡大縮小)、中ボタン/スペース + ドラッグ。**1 本指のドラッグは扱わない**(何もない所のパンは interaction が `panBy` で行う)。2 本指・中ボタン・スペース + ドラッグの `pointerdown` では `stopImmediatePropagation` するので、T11 以降の編集用ハンドラは `createViewport` の後に登録する。
- 色は `styles/base.css` の `--part` `--part-fixed` `--wire` `--grid-dot` `--out` `--board-fill` `--board-edge`。盤面の svg は `.board-svg`(`touch-action: none`)。`.board-area` の上に高さ `--tools-h` の帯があり、そこに `.board-tools`(縮小 −・拡大 ＋(1.25 倍ずつ)・「回路に合わせる」`.board-fit`)を置く。svg はその下(`inset: var(--tools-h) 0 0 0`)なので、ボタンは回路に重ならない。
- `state.ts` の `loadReference(store, stageId)` が想定解(固定部品込み)を盤面に読み込む。`window.__cp.loadReference` から呼ぶ。

### 8.3 部品の配置と編集(T11 で実装済み)

- `placement.ts`(純粋): T32 から品物のキー(`ItemKey`)で数える。`availableCount(stage, board, key, save?)`(その品物の残り個数。save があれば `placeableItemCount`、なければ種類の上限 − 盤面上のその種類の数。キーが不正・allowedValues にない値は 0)、`placedCount(board, type)` / `placedItemCount(board, key)`(固定部品は数えない)、`typeLimitReached(stage, board, type)`、`trayTypes(stage, save?)`(置ける種類のうち上限が 1 以上のもの。自由な面(T50)は電池を除く置ける種類のうち、手持ちが 1 個以上あるかショップで買える(`isPurchasable(save, defaultItemKey(type))`)種類。save がなければ電池を除く全部)、`trayItems(save, stage, type)`(トレイにカードを出す品物: 手持ち 1 個以上・allowedValues で許される値、値の小さい順)、`swapOptions(save, stage, board, part)`(「交換」の候補 `SwapOption { key; left }`: 同じ種類の別の値で 手持ち − 盤上のその品物 ≥ 1。値のない種類は null)、`snapPlacement(wx, wy)`(部品の中央が点に来る基準点)、`tryPlace(board, stage, key, x, y, save?)` / `tryMove` / `tryRotate`(盤面の外・上限超え・品物が尽きた・固定部品・重なりなら null。置く値はキーの品物のもの。`defaultValueFor` は T32 で消した)と、理由を返す `placeCheck` / `moveCheck` / `rotateCheck`(`EditResult = {ok: true, board} | {ok: false, reason}`)。`rotateCheck` は回した位置が外・重なりなら、基準点を `ROTATE_SHIFTS`(ずらさない → 距離 1(上・右・下・左)→ 距離 2(真上から時計回り))の順にずらして置ける最初の位置で回す、`hitPart(board, wx, wy, scale, withFixed?)`(部品の本体だけの当たり判定。端子の上は当たらない。固定部品は withFixed が true なら全部、集合なら(T88。`movableFixedPartIds`)そこに入るものだけ当たる)。
- `state.ts` の `pushBoard(store, board)`: 編集を履歴に 1 件積む。T12 以降の編集もこれを使う。
- `tray.ts`(T82 で作り直し): `mountTray(el, stage, getBoard, sink: TraySink, ctx): Tray { update(); destroy() }`。`TraySink` は `getArmed(): ItemKey | null` / `setArmed(key)` / `trayDrag(key, phase, x, y)`(盤面側の interaction が実装)。トレイには**種類のボタンだけ**を並べる(`trayTypes` の順。手持ちが変わるたびに求め直してボタンを増減)。まとまりの仲間(T120)は `trayGroups` で 1 つのボタンにまとめる(8.7)。種類のボタンを押すと、`defaultPlaceKey`(最後に使った値が置ければそれ、なければ置ける最小の値)を `setArmed` し、次に盤面をタップした位置へ置く(もう一度押すと解除)。ボタンからのドラッグは指を離した位置へ同じキーで置く。置けるものがなく手持ち不足で買える種類は `openTrayBuy`(「買う」)を開き、面の上限なら揺らすだけ。種類がない面は「この面は配線だけで解きます」を出す。
  - **置いた直後の値の選択(T82)**: `selection.ts` の `place` が `setLastUsed(key)` のあと、値のある種類で `ownedSwapKeys` が 2 つ以上なら T81 の交換ポップアップを手持ちの段で開く(`openSwapPopover` の `title`「抵抗の値を選ぶ」)。まとまりの部品(T120)は `canSwapFamily`(その面で使える仲間が 2 種類以上。実験室も同じ条件)なら種類のチップで開く(「トランジスタの種類を選ぶ」)。T120 で置く・交換(`place`・置いた直後の選択・`openSwap`・`swapSelected`)は `board/selectionSwap.ts` の `createSelectionSwap(deps): { place; openSwap }` に分けた。値を選ぶと交換して閉じる(履歴は「置く」と「交換」の 2 件)。外のタップ・Esc・✕ は既定の値のまま。「最後に使った値」は `ui/lastUsed.ts` の `Map<PartType, ItemKey>`(アプリを開いている間だけ。置く・交換で書く)。T120 でまとまりごとの「最後に置いた・替えた種類」`lastFamilyType(family)` も(`setLastUsed` が一緒に書く)。ツールバーの中身は `board/selectionToolbar.ts` に分けた。
- `board/interaction.ts`: `createBoardInteraction({svg, host, store, stage, viewport, draw, onArmedChange}): BoardInteraction`(`TraySink` + `render()` + `destroy()`)。部品の本体をタップで選択、ドラッグで移動(移動中は仮の盤面を `draw` に渡して配線も追従して見せ、離したときに 1 回だけ履歴へ積む。外に出る位置では元のまま)。2 本目の指(`host` の capture で検出)で 1 本指の操作を取り消す。Delete / Backspace(削除)、R(回転)、Esc(選択解除)のキー操作もある。**createViewport より後に作る**。
  - **ファイルの分け方(T27)**: `interaction.ts` は公開の型と `createBoardInteraction`(組み立てと `render`・`setTester`)だけ。中身は `context.ts`(共有する可変の状態 `InteractionCtx`: 選択・トレイで選んだ品物 `armed: ItemKey | null`・仮の盤面 `override`・影 `ghost`、と `present()` `render()`)、`gesture.ts`(`createGestures`: ポインタの押下・移動・離す、パン・自動パン・2 本目の指・トレイからのドラッグ。`Gesture` はここだけが持つ)、`selection.ts`(`createSelection`: 選択・ツールバー(T38)・案内・置く・回す・消す・キー操作)、`testerMode.ts`(`createTesterMode`: ピンと吹き出し・「2 点の差」)、`overlay.ts`(`drawOverlay`: 選択の枠・選択中の配線・配線のプレビュー・影、と `wirePlan`)。
  - **パン(T19)**: 接続点・部品の本体の外から 6 px 以上ドラッグすると `Gesture.kind = 'pan'` で `viewport.panBy`(トレイで部品を選択中も同じ。6 px 未満のタップは今まで通り置く・選択)。部品の移動中・配線中は、指が svg の端から 32 px 以内に入ると、1 フレーム(requestAnimationFrame)6 px ずつ `viewport.panBy` で自動パンし、パンのたびに仮の盤面・プレビュー線を更新する(`updateDrag`)。
  - **重なり・ダブルタップ(T20)**: 置く位置・移動中の影は、置けない位置で赤(`--danger`)。移動は指を離すと元の位置へ戻る。タップで置けなかった理由と回せない理由は、盤の上端のバナーに一時表示(`.warn`。T38 から回せない理由も同じ)。部品の本体のダブルタップ(300 ms 以内、同じ部品)で回す(`hit.ts` の `isDoubleTap`)。
  - **押した対象(T20)**: `hit.ts` の `pickTarget(board, markers, wx, wy, scale, {selectedId, armed, movable?})` → `{kind: 'point'|'part'|'wire'|'none'}`(T88: movable に入った固定部品も部品として当たる)。選択中の部品の本体の上は部品優先。それ以外で接続点と本体の両方に当たるときは、接続点まで 0.35 マス以内なら接続点、そうでなければ部品。
  - **接続の●**: `board/junction.ts` の `junctionDot(p)`(クラス `.junction`)。`render.ts` が `terminalJunctions` の点に描く。T22 の配線の分岐も同じ関数を使う。
  - **まとめて選ぶ・消す(T61)**: `board/multiSelect.ts`(純粋)に `MultiSelection {parts, wires}`・`selectInRect(board, rect)`(長方形に完全に入った、固定でない部品と配線)・`removeSelection` / `removeWires`・`selectionBounds`・`wiresAlong(board, from, to, scale)`(なぞった間に通った配線。`hitWire` と同じ当たり判定を画面 6 px ごと)・`pruneSelection`・`rectFromPoints`。`InteractionCtx` に `multi`(まとめて選んだもの)・`tool: 'select' | 'erase' | null`・`rect`(範囲選択の長方形)・`erasing`(消しゴムで通った配線)。`BoardInteraction` に `setTool(tool)` / `getTool()`、`InteractionOptions` に `onToolChange()`(1 回きりの範囲選択の終わり・トレイの選択・Esc でツールが内部から切れたとき。play がボタンの見た目を直す)。ジェスチャは `Gesture.kind = 'select'`(何もない所からのドラッグ。`press.select` は「範囲」オン、または PC の Shift 押下)と `'erase'`(消しゴム: 離すまでに通った配線を `.wire.erasing` で薄く見せ、離すと 1 回の履歴でまとめて消す。押しただけなら 1 本)。範囲選択は離すと `ctx.multi` を決め、「範囲」は 1 回でオフに戻る。配線のダブルタップ(`hit.ts` の `isDoubleTap`、300 ms)は `connectedWires` の結果を `ctx.multi` にする。トレイの品物を選ぶと「範囲」「消す」はオフ。重ね描きは `.wire.selected` と部品の選択枠、`.select-rect`。
- `board/toolbar.ts`(T38。`opbar.ts` を置き換えた): 選んだ部品・配線のすぐ横のツールバー。8.9 を参照。
- **電源と OUT を動かす(T88)**: 動かせる固定部品(`movableFixedPartIds(stage)`)は、プレイヤーの部品と同じくタップで選び、ドラッグで動かし(`moveCheck(…, movable)`)、R・ダブルタップ・「回転」で回す(`rotateCheck(…, movable)`)。履歴に 1 件。削除・交換・調整・範囲選択・消しゴムの対象にはならない。動かせない固定部品は今までどおり(鍵・タップで部品カード)。OUT(`movableMarkerLabels(stage)`)は**タグ**のドラッグで動かす(`Gesture.kind = 'marker'`。点のドラッグは今までどおり配線)。当たり判定は `board/markerHit.ts`(純粋)の `hitMarkerTag(markers, movable, wx, wy, scale) → label | null`(タグの長方形を上と左右へ広げ、画面で 32 px の高さまで。点のまわり max(9, 12/scale) px と点より下は含めない)。押した位置にタグがあれば `pickTarget` より先に取る(テスター中・トレイで選択中は見ない)。ドラッグ中は `board/markerDrag.ts` の `startMarkerDrag(ctx, label, startWorld)`・`updateMarkerDrag(ctx, g, world)`(格子に合わせ `markerCheck` が通れば仮の盤面 `ctx.override` で OUT と配線の端を動かし、通らなければ `ctx.markerGhost` の赤い破線の影 `.marker-ghost`)・`endMarkerDrag(ctx, g, flash)`(通れば `pushBoard` 1 件、通らなければ理由を `Selection.flash` でバナーへ)。自動パンもする。ホバーはタグの上で `hover-grab`。`gesture.ts` から、トレイからのドラッグを `board/trayDrag.ts`(`createTrayDrag`)、自動パンを `board/autoPan.ts`(`createAutoPan`)に分けた。
- **故障の面(T104)**: 盤を編集できない。`gesture.ts` の `locked`(`stage.fault`)で、接続点からの配線・部品のドラッグ・範囲選択・消しゴムを始めない(ドラッグはパン)。押して当たる固定部品は `board/repair.ts` の `pickableFixedIds(stage)`(ふつうは `movableFixedPartIds`、故障の面は `repairableIds`。gesture と hover の `pickTarget`。テスターのピンも部品の本体から立てられる)。交換できる部品のタップは `fixedTap.ts` の `tapFixedPart` が選び(部品カードは「? 説明」から)、`interaction.ts` の選択の掃除も `selectableForRepair(ctx, part)` を通す。R キー・ダブルタップの回転はしない。トレイは「この面は部品を置きません。テスターで調べて、壊れた部品を新品に交換します」の 1 行だけ(`.tray-empty.tray-fault`、折り返す)。「範囲」「消す」は `createBoardToolButtons(lab, locked)` が隠し、ヒントの「盤に置き場所を出す」は出さない。交換した部品には鍵の位置に小さな「新」の印(`render.ts` の `.repaired-badge`、`styles/fault.css`)。テスター・再生・電位の色・電流の札・ヒントはふつうに使える。
- `play.ts` の `draw` は `(board) => void` で、interaction が選択の枠・置く位置の影(`.selection` `.ghost`)を `draw` の後に svg へ重ねる。
- **調整(T45)**: `selection.ts` のツールバーに「⚙ 調整」(`data-action="adjust"`。adjustable の部品だけ)。押すと `board/adjustPopover.ts` の `openAdjustPopover(opts): { popover; slider }`(`.popover.adjust-popover`、見出し「可変抵抗 10 kΩ を調整」、幅 320)に `valueSlider.ts` の調整のスライダを出す。交換と調整のポップアップは一度に 1 つ(`togglePop`。開いている方のボタンで閉じる)。スライダの `preview` は `ctx.override = setPartSetting(present, …)` で描き直すだけ(テスターの値も仮の盤面で動く)、`commit` は override を消して `pushBoard` を 1 回。選択が変わる・値が変わると閉じ、setting が変わった(元に戻すなど)らスライダを合わせる。キーは `[` `]`(Shift で 10 段。US 配列の Shift+[ = `{` も受ける)で 1 回ごとに履歴へ 1 件。

### 8.4 配線と元に戻す(T12 で実装済み)

- `wiring.ts`(純粋): `connectionPoints(board, markers)`(接続点 = 部品の端子(固定部品も)・マーカー・配線の端点、重複なし)、`hitConnection(points, wx, wy, scale)`(配線の始点の当たり。画面上の半径 22 px 以上で、部品本体より優先)、`snapConnection(points, wx, wy)`(離した位置から 0.6 マス以内で最も近い接続点。なければ null)、`tryWire(board, stage, from, to)`(同じ点・同じ 2 点(逆向きも)・盤面の外は null)、`hitWire(board, wx, wy, scale)`(配線のタップ判定)。
- **つながった配線(T61)**: `wiring.ts` の `connectedWires(board, markers, wireId): string[]`(その配線と、配線どうしの接続でつながる配線の id。一方の端点が他方の通る格子点にあればつながる = T22 の規則。途中どうしの交差・部品の端子・GND レールの点は越えない)。
- **縦横の配線(T22)**: `branchPoints(board)`(既存の配線の途中の格子点。分岐の始点)、`leadAxis(sx, sy, wx, wy)`(押した位置から最初に 0.5 マス動いた向き `'h' | 'v'`。まだなら null)、`wireTarget(points, wx, wy, cols, rows)`(終点。0.6 マス以内の接続点を優先、なければ最も近い格子点、盤の外は null)、`planWire(from, to, axis)`(縦横なら 1 本、x も y も違えば L 字の 2 本。`'h'` の曲がり角は (終点x, 始点y)、`'v'` は (始点x, 終点y))、`planBlocked(board, plan)`、`tryWirePath(board, stage, from, to, axis)`(L 字を 1 回の操作で足す。重複する区間は足さず、足すものがない・盤の外・部品の本体を通る/終わるなら null)。`tryWire` は 1 本だけを足す低レベルの関数として残る。
- `hit.ts` の `pickTarget` は、配線に当たったとき `{kind: 'wire', id, branch}` を返す(`branch` は押した位置の近くの、その配線の途中の格子点または null)。接続点・`branch` からのドラッグで配線が始まり、何もない格子点からのドラッグはパンのまま。
- `interaction.ts`: 配線中は `Gesture.axis`(最初に 0.5 マス動いた向き。それまでは横が先として描く)で L 字のプレビューを描く。置けない(部品の本体を通る・終わる、盤の外)ときはプレビューと終点を赤(`.wire-preview.invalid` `.conn-target.invalid`)にして、離しても作らない。
- `render.ts`: `junctionPoints` の点に●、`floatingEnds` の端点は白抜きの小さな円(`.wire-end.floating`)。 T69: `openTerminals` の点に黄色の輪(`.terminal-open`、r = 7、色 `--warn`、`pointer-events: none`。部品の上・●の下)。`renderBoard` の第 5 引数 `movingIds` の部品(動かしている・調整中で仮の盤面と違う部品)の端子には描かない(`interaction.ts` が仮の盤面と確定した盤面の部品の参照の違いで求め、`opts.draw(shown, moved)` で渡す)。
- `state.ts`: `undoBoard(store)` / `redoBoard(store)` / `clearAll(store)`(固定部品以外と配線を消して履歴に 1 件積む。消すものがなければ何もしない)。
- `dialog.ts`: `confirmDialog(host, message, okLabel): Promise<boolean>`。全消去の確認に使う(`confirm()` は使わない)。
- `board/interaction.ts`: 接続点から 6 px 以上ドラッグすると配線(`Gesture.kind = 'wire'`)。プレビュー線・全接続点の印(`.conn-point`)・吸着先(`.conn-target`)を重ね描きする。タップの優先順位は 接続点 > 部品の本体 > 配線。配線をタップで選択(`.wire.selected`)、操作バーに「配線 / 削除」(回転は出ない)。Delete / Backspace でも削除。
- `board/toolbar.ts`: `show(target: ToolbarTarget | null)`(`{kind:'part', part, swaps}` か `{kind:'wire'}`)。
- `play.ts`: 元に戻す・やり直すは履歴の有無で `disabled`。Ctrl/⌘+Z、Ctrl/⌘+Shift+Z(Ctrl+Y も)。確認ダイアログの間はキー操作を盤面に渡さない。

### 8.5 グラフと「出力」の測定(T13 で実装、T23 で測定式に変更)

- `graph.ts`: `renderGraph(svg, { stage, target, issues, measured, trace, zoom?, legendReserve? }): GraphGeometry`。svg の中身を毎回作り直し、`viewBox` を svg の実寸に合わせる。横軸 0〜`durationS`、縦軸は目標・帯・出力と 0 を含む範囲。ただし出力が「目標・帯・0 を含む範囲」の外へその幅の 2 倍を超えてはみ出す側は、軸を「範囲 ± 幅 × 2」で切り、出力の線をその端に張り付けて描き、端に最大(最小)値の札 `.g-clip`(「↑ 1.2 kV」。`clipLabel(v, unit)`)を出す(T49。拡大中は切らない)。目標 = 破線(`.g-target`)、許容幅 = 半透明の帯(`.g-band`、waveform の面だけ)、出力 = 実線(`.g-out`)。プローブが複数なら `.probe-N` クラスで色・太さを変え、`StageProbe.label` を線の近くに出す。`issues`(今の盤面の検証エラー)があれば `.g-issue` に 1 行出す。
  - **出力の線の元は `measured`(「出力」で測定した `Evaluation`)**。`null` なら描かない(凡例の「あなたの出力」も出さない)。`trace`: `'solid'` = 実線、`'ghost'` = 前回の測定として薄く(`.g-out.ghost`、不透明度 0.35)、`'reserve'` = 描かず軸の範囲だけ測定結果に合わせる(演出中)。
  - 戻り値 `GraphGeometry { n; paths; xAt(t); box; win?; yRange? }`(`win`・`yRange` は T126): プローブごとの出力の点(画面座標 `[x0, y0, x1, y1, …]`)。演出が輝点を走らせるのに使う。`xAt(t)` は時刻 [s] → 画面の x、`box { x0; x1; y0; y1 }` は描画の枠(T83。時刻の線に使う)。
  - **3 本目の線(T90。実験室)**: 線の色は `--out`・`--out-2`・`--out-3`(残っている測定点の並びの順)。3 本目は一点鎖線。凡例は `graphLegend.ts`(実験室は測定点ごと)。詳しくは 8.14。
  - **実験室の帯(T124)**: `graphLab.ts` の `envelope(times, values, t0, t1, cols): { min; max; mid }`(列ごとの最小・最大。ステップが入らない列は補間。最後の列は t1 ちょうどまで(T126 で直した))・`traceSeries(sim, probes, opts)`(出力・試しの点列。実験室は枠の幅 px の列で取り `EnvSeries` = `Series` + `min`・`max`、values は `mid`)・`rangeValues`・`envelopePoints`(列ごとに (x, max) → (x, min) の折れ線)。実験室の出力・試しの線はこれで描き、縦軸の範囲は min・max の両方を入れ、`GraphGeometry.paths` は `mid`。ふつうの面・箱の面は 200 点のまま。`GraphInput.note?` は枠の左下に `.g-note` で出す(「。」で 2 行に分ける)。`niceTicks` `bandHalfWidth` `clipLabel` は `graphAxis.ts` にあり graph.ts から再 export。
  - 純粋なヘルパ `niceTicks` `bandHalfWidth` `unitOf`、8.8 の `switchMarks` `rippleSummary` `rippleParts` も export。
  - **判定区間の拡大(T35)**: `zoom: 'full' | 'judge'`(省略は full)。judge は ripple の面だけ効き、横軸 `fromS`〜`durationS`・縦軸は `judgeYRange` で絞り(0 は含めない)、目盛りは `niceTicks(lo, hi, JUDGE_TICKS = 7)`。目標は 200 点のうち判定区間の点だけ、出力は判定区間を 400 点で取り直す。`GraphGeometry.n` はそのときの出力の点数。`legendReserve`(px)は凡例の行の右端に空ける幅で、入らなければ凡例を短い表記(「上限」「出力」)にする。
  - `graphRange.ts`(純粋): `fitOutputRange(base, values): { lo; hi; overMax; underMin }`(縦軸を切る。`CLIP_SPAN` = 2。T49)、`GraphZoom`、`canZoomJudge(stage)`、`timeWindow(stage, zoom)`、`judgeYRange({ average, rippleMaxV, tolerance, ripple, values })`(目標の平均 ± max(rippleMaxV, 測定したリップル, 帯の全幅 2·tolerance·|平均|) × `JUDGE_ZOOM_SPAN` = 0.75。values がはみ出すなら 6% の余白を付けて広げる)、`clipSeries(samples, durationS, t0)` → `Series { t0; t1; values }`、`sampleWindow(times, values, t0, t1, n)`。
  - **電圧と電流を混ぜた面(T155)**: `graphAxes.ts`(純粋)の `unitOf(stage)`(種類が 1 つの面の単位。最初のプローブで決める。graph.ts が再 export)・`kindsOf(stage): ProbeKind[]`・`isMixedUnits(kinds)`・`probeAxes(kinds): AxisSide[]`('left' | 'right'。混ぜたときだけ電流が 'right')・`axisUnit(kinds, side)`(混ぜたときは左 V・右 mA、それ以外の左は最初の種類で決める)。T184 で引数を面から**測定点の種類の並び**に替えた(パズルの面・単元の面は `kindsOf(stage)` を渡せば同じ)・`autoRange({ k, targets, halves, bandFrom, base, ripple, outputs }): { lo; hi; ticks; clip }`(「全体」の縦の範囲。目標・帯・0・出力を入れ、`fitOutputRange` で切り、6% の余白、`niceTicks(…, 5)`、目盛りの端まで伸ばす)・`extendToTicks`。`renderGraph` は軸ごとに `autoRange` を呼び、プローブ p の線・目標・帯・試し・線の名前・`GraphGeometry.paths` を自分の軸の y で描く。右の軸は `graphGrid.ts` の `appendRightAxis`(枠の右の外に短い目盛り・数値・単位。`.g-axis-r.probe-N` で電流の線の色。横の目盛り線は左の軸だけ)。混ぜた面だけ右の余白 32 px(`MARGIN_RIGHT_MIXED`)、凡例の幅は枠の右端まで、右の軸の切った札は左の札の 13 px 内側。`yRange`・`yAt`・`vAt` は左の軸。種類が 1 つの面の svg は T155 の前と同じ(全 82 面で outerHTML を比べて確かめた)。
  - `screens/zoomToggle.ts`: `createZoomToggle(stage, onChange): ZoomToggle { el; get() }`。ripple の面だけ `.graph-body` の右上に `button.graph-zoom`(`aria-pressed`、タップ領域 44 px、見た目は `.graph-zoom-face` の小さな丸い札)。状態は play 画面の中だけ(面を出たら全体)。クリックはグラフ本体(演出を飛ばす)に伝えない。演出中は押せない。
- `measure.ts`(純粋): `Measurement { board; evaluation }`(測定した盤面と評価)、`measureStatus(m, present)` → `'none' | 'fresh' | 'stale'`(盤面は参照で比べる。元に戻して測定した盤面に戻れば fresh)、`canMeasure(ev)`、`measureOutcome(ev)` → `'pass' | 'fail' | 'short'`(ショートは合格にしない)、`measureHints(stage, m, status)`(不合格の測定の手がかり `{ lines, close, dim }`、それ以外は null)、`headParts(stage, m, status)`(見出し行の項目 `HeadPart { text; ok; short? }`。測定前は「▶ 出力 で測定」、stale は先頭に「前回:」、ripple の面は 平均・リップル の 2 項目(`short` = 目標・上限を省いた「平均 4.05 V✓」)、oscillation の面は 周波数・振れ幅 の 2 項目(「周波数 2.03 Hz(目標 2.00)✓」、short は「周波数 2.03 Hz✓」)、ショートは「ショート」。**測定点(プローブ)が 2 つ以上の面は測定点ごとの項目(T59)**: oscillation は「OUT1 2.27 Hz・18.0 V✓」(`short` は「OUT1✓」。発振なしは「OUT1 発振なし✗」)、waveform は「OUT1 誤差 1.2%✓」(`short` は「OUT1 1.2%✓」。ok は `perProbe[k] <= tolerance`)。外れた測定点が ✗/`.ng` になる)、`sweepProgress`。
- **前の測定との比べ(T68)**: `measure.ts` の `closeness(stage, result)`(近さ。waveform・oscillation は `error / tolerance`、ripple は max(`error / tolerance`, `ripple / rippleMaxV`)、ショートは Infinity。1 以下で合格の範囲)、`trendKind(prev, now)`(0.9 倍未満 `better`、1.1 倍超 `worse`、それ以外 `same`)、`measureTrend(stage, prev, now): Trend | null`(`Trend { kind; from; to }`。今回が不合格で前回があるときだけ)。`headParts` / `measureHints` は第 4 引数 `trend` を取り、fresh で不合格のとき最初の項目に `HeadPart.trend`(`.trend.better|worse|same`。「↓ 近い」「↑ 遠い」「→」、`short` の表記は矢印だけ、`title` は「前回 誤差 12.0% → 今回 6.0%」)を付け、better なら `MeasureHints.note`(「前回より近づきました(誤差 12.0% → 6.0%)」)を全文の最後に出す。`measureController` が 1 つ前の測定から `trend` を `start` で求める(画面の中だけ。セーブしない)。
- `scope.ts`(T83 で時刻を呼ぶ側が決める形に): `createScope(svg, geometry): Scope { draw(f); clear() }`。グラフの svg の上に層 `.g-scope` を重ね、`draw(f)`(f = 0〜1)まで輝点(`.g-spot` + ぼかしの光 `.g-spot-halo`)と通ったところの出力の線(`.g-out`)を描く。直近 `HOT_FRACTION` = 15% は太く明るい線(`.g-out-hot`、ぼかし付き)。プローブごとに同時に描く。`clear` で層を片づける。純粋なヘルパ `sliceSweep` `spotAt`。
- **再生(T83)**:
  - `playback.ts`(純粋): `PLAY_SPEEDS = [0.5, 1, 2]`(`PlaySpeed`、既定 `DEFAULT_PLAY_SPEED` = 1)、`PLAY_MIN_S` = 2、`playLengthS(durationS, speed)` = max(durationS, 2) / speed(画面の上の長さ)、`advance(t, dtMs, durationS, speed)`(durationS で止まる)、`stepSize(durationS, big?)` = durationS / 200(big は / 20)、`seekClamp`、`nextSpeed`(×0.5 → ×1 → ×2 → ×0.5)、`speedLabel`、`formatPlayTime(t, durationS)`(「2.31 s」。1 秒未満の面は「0.025 s」)。段階 `PlayPhase = 'first' | 'playing' | 'paused' | 'ended'`、知らせ `PlaybackView { phase; t }`。
  - `playbackClock.ts`: `createPlaybackClock({ durationS, onTime(t), onEnd() }): { play(); pause(); toggle(); seek(t); setSpeed(s); time(); playing(); destroy() }`。requestAnimationFrame で `advance` を回し(1 フレーム最大 100 ms)、最後に着いたら止めて `onEnd`。`seek` は `onTime` だけ呼ぶ。`play` は最後にいれば 0 から。
  - `graphCursor.ts`: `createGraphCursor(svg): { show(geometry, t, durationS); hide() }`。層 `.g-cursor-layer` に時刻の縦線 `.g-cursor`・プローブごとの線の上の点 `.g-cursor-dot`(`.probe-N`)・上端の札(`.g-cursor-label` と背景 `.g-cursor-label-bg`。右端に近ければ線の左)を出す。`renderGraph` で外れたら `show` が付け直す(位置だけ変える)。拡大中に枠の外の時刻は隠す。純粋なヘルパ `pathYAt(xy, x)`。
  - `screens/playbackController.ts`: `createPlaybackController({ durationS, graphSvg, corner?, tools?, tester?, reduced, onTime(view), onFirstEnd(), onClose() }): { begin(geometry | null); skipFirst(); inFirst(); view(); redrawn(geometry); deactivate(); destroy() }`。`begin(geometry)` は `first` で 0 から再生し、時計の時刻で `scope.draw(t / durationS)`(null なら `ended` = 最後の時刻から)。first が最後に着く・`skipFirst` で `ended` にして `onFirstEnd`。以後、時刻の線を `redrawn` と時刻のたびに動かす。⏯: `ended` → 0 から `playing`、`playing` → `paused`、`paused` → `playing`。シークバーは `paused` にしてその時刻へ。✕ は `deactivate` して `onClose`。`view()` は再生の行を出している間だけ `{ phase, t }`(閉じたら null)。速さは画面の中だけ保つ(1 回目の再生もその速さ)。
  - `screens/transport.ts`: `createTransport({ durationS, reduced, onToggle, onSeek, onSpeed, onClose }): { el; sync(t, phase); setSpeed(s); adoptTester(button) }`。`div.board-tools.transport`(`role=group`)に ⏯ `.transport-toggle`(44 px。「▶」/「❚❚」、reduced では出さない)・シークバー `input[type=range].transport-seek`(残りの幅。0〜durationS、step は `stepSize`)・速さ `.transport-speed`(「×1」)・テスター(道具の行から移す)・✕ `.transport-close`(「編集に戻る」)。出している間は `.board-corner.playback`(左右いっぱい、最大 560 px)で道具の行を `hidden` にする。盤の大きさは変わらない(隅は盤に重ねる)。 T84: 行の幅が `TRANSPORT_ROOMY_PX`(480)以上のときだけ ⏮(`.transport-start`。0 へ)と時刻の文字(`.transport-time`「2.31 / 5.00 s」)を出す(ResizeObserver)。
  - **再生の操作の仕上げ(T84)**: `playback.ts` の `xToTime(x, xAt, durationS)`(グラフの x → 時刻。枠の外は 0〜durationS に丸める)。`playbackKeys.ts`(純粋)の `playbackKeyAction(e): PlaybackKey | null`(Space = toggle、←/→ = step(Shift で big)、Home/End = edge、Esc = close。Ctrl/⌘/Alt つきは null)。`screens/graphScrub.ts` の `attachGraphScrub({ body, svg, canScrub, timeAtX, seekTo }): detach`: 1 回目の再生のあと(`first`・合格の演出の最中でない)にグラフ本体を押す・なぞると、その x の時刻へ移って `paused`(マウスは押した所へすぐ、タッチはタップか横 `SCRUB_START_PX` = 6 px のなぞりで。`touch-action: pan-y` で縦はスクロールのまま。1 回目の再生の間のタップは今までどおり飛ばす)。`PlaybackController` に `timeAtX(x)`・`seekTo(t)`・`key(k)` を足し、`MeasureController.playbackKey(k)` が公開(`first`・演出中は何もしない)。`playKeys.ts` の `PlayKeyActions` に `playbackActive()`・`playback(key)`・`hasSelection()`(`BoardInteraction.hasSelection()`)を足した。再生の行が出ていて入力欄にフォーカスがなく、ボタンにフォーカスがある間の Space は除く。Esc は選択・道具・トレイの選択があればそれを先に外し(再生は閉じない)、ポップアップ・シートが開いていればそちらが先に閉じる。`screens/playbackHint.ts` の `announcePlayback(view, banner)`: 再生の行が最初に `first` を終えたとき、アプリを開いている間に 1 度だけバナーに「▶ で再生、グラフをなぞると時刻を動かせます」を 5 秒出す。
- `screens/measureController.ts`: `createMeasureController({ stage, runButton, infoEl, onHints, graphSvg, graphBody, boardSvg, lockEls, getPresent, evaluate, ensureGraphOpen, onPass, getZoom, zoomButton?, liveButton?, getLive?, getLiveInset?, getShown?, onSwitchTime?, onPlayback?, corner?, tools?, tester? }): MeasureController { start(animate?); skip(); busy(); hasRun(); measuredBoard(); refresh(ev?); stopFlow(); playback(); boardTime(board); reattach(); destroy() }`。再生(T83)は `playbackController` に任せ、`playback()` で `PlaybackView | null`、`onPlayback(view | null)` で段階と時刻の変化を知らせる(後続の電位の色・電流の札の入口)。`boardTime(b)` は盤を描き直すときのスイッチの時刻(再生中は再生の時刻、測定した盤面なら最後、違えば 0)、`reattach()` は盤を描き直したあとに流れの層を付け直す。見出し行の項目は 1 行に収める(入りきらなければ `short` の表記 → `.graph-error.tight`(11 px)→ 省略記号の順。各項目の `title` に全文)。
  - 「▶ 出力」ボタン(`.graph-run`、見出し行の左。グラフを畳んでいても見える)。検証エラー(`issues`)があるか評価が来る前は押せない。押すと確定した盤面(`history.present`)を測定する。測定後に盤が変わる(stale)と、ボタンに小さな印(`.run-dot`)を付け、前回の線を薄く残し、見出し行を「前回: 誤差 4.2%」にする。もう一度押すと置き換わる。
  - 見せ方は `getZoom()` で毎回読む(変わったら `refresh()`)。測定前・演出中も同じ見せ方で描くので、掃引は拡大中なら拡大した座標で走る。
  - **電位の色(T85)**: `ui/board/potentialLayer.ts` の `createPotentialLayer(svg): PotentialLayer { show(board, evaluation, netlist, range); setTime(t); reattach(); stop(); destroy() }`。`board` は固定部品込みの盤面。配線の層 `.pot-wires`(`line.pot-wire` と接続した端点の丸。`.flow-layer` があればその前、なければ最初の `.part` の前)と、端子・接続点・マーカーの点の丸と 2 端子の部品の本体(`g.part` の記号を写した `.pot-body`。`linearGradient`(userSpaceOnUse、端子 a → b を局所座標の 0〜80 px)を stroke(と `.fill`)に当てる。抵抗・可変抵抗・インダクタ・電流計・ダイオード・LED・ツェナーはなめらか、コンデンサ・可変コンデンサ・電池・信号源・スイッチは 50% で切り替え)の層 `.pot-top`(svg の末尾)。どちらも `pointer-events: none`。色は `potentialColor(f)` = `color-mix(in oklch, var(--pot-high) f%, var(--pot-low))`、不定は `POTENTIAL_NONE` = `var(--pot-none)`(`base.css`)。スイッチは演出中に記号が描き直されるので `setTime` が写し直す。`ui/board/potentialLegend.ts` の `createPotentialLegend(host): { show(range); hide(); destroy() }` が盤の左上に `.pot-legend`(青 → 赤の帯・両端の `formatQuantity(lo/hi, 'V')`・灰色の四角と「不定」)を出す。`screens/potentialController.ts` の `createPotentialController(stage, boardSvg): { begin(measurement); setTime(t); reattach(); stop(); destroy() }` が両方をまとめ、`measureController` が `startFlow` で `begin`、`onTime` で `setTime`、✕・古くなったとき `stop`、`reattach()` で電流の層より先に付け直す。`issues`・ショートのときは何も出さない。
  - **電流の札(T86)**: `ui/format.ts` の `formatCurrent(amps)`(絶対値を有効数字 3 桁。「1.20 A」「4.50 mA」「120 µA」「< 1 µA」)。`ui/board/currentLabels.ts` の `createCurrentLabels(svg, bounds): CurrentLabels { show(source, board, markers); setView(view); reattach(); stop(); destroy() }`。`setView` は `paused` の間だけ、時刻 t の `wireFlows` から `currentPaths` を作り、|amps| ≥ `minFlow(iMax)` の道ごとに、最も長い区間の中ほどに「向きの矢印 + 数値」の札(`.cur-layer` > `.cur-label`。白い縁取りの文字)を出す。置き場所は `labels.ts` の `placeCalloutScored`(`placeCallout` と同じ候補で、重ならない位置があったか `free` も返す。値の文字・鍵の印・他の札・盤の枠を避ける)で、数値の大きい順。道の中で長い区間から最大 3 本まで探し、どこも重なるなら札を出さない。ほかの段階・閉じたときは消す。同じ時刻(同じステップ)なら作り直さない。`screens/potentialController.ts` が電位の層・凡例と一緒に持ち、`begin(m, source)`・`setView(view)`(旧 `setTime`)で measureController につなぐ。
  - 演出(1 回目の再生 `first`。T83 から ×1 で max(観測時間, 2 秒)): グラフを開き、`lockEls`(ヘッダー・盤・トレイ)を `inert` にして編集を止め、盤の svg に `.powered`(盤の道具を隠すだけ)を付けて掃引する。同時に電流の流れ(T66)を見せる: `start` で `flowSource` を作って `flowLayer` に渡す。時刻が変わるたびに `flow.setTime(t)`・`onSwitchTime(t)`・`onPlayback(view)`。一時停止の間も流れは止めない(T119)。「出力」の直後から、測定した盤面と今の盤面が同じ(`measureStatus` が `'fresh'`)の間は、盤の道具の行の代わりに再生の行(`transport.ts`)を出す。fresh でなくなる(盤の編集・元に戻す)と再生を止めて道具の行に戻し、流れも止める(元に戻して fresh に戻っても、再生の行は次の「出力」まで出さない)。✕ で閉じたあとは最後の時刻の流れを流し続ける。`stopFlow()` は道具の行のテスターをオンにしたとき play.ts が呼ぶ(再生の行のテスターは止めない)。`flowLayer` は `renderBoard` が svg を作り直すと外れるので、play.ts の `draw` が `reattach()` を呼ぶ。グラフをタップすると 1 回目を飛ばして結果へ進む。`prefers-reduced-motion` では演出なしで線を描いてすぐ結果へ(再生の行は ⏯ なしで出す)。
  - スイッチの記号の時刻(T71・T83): `measureController` の `onSwitchTime(t)` が、再生の行を出している間は再生の時刻、閉じたあとも測定した盤面のまま(`fresh`)の間は観測時間の最後、それ以外(測定前・盤が変わった)は 0 を play.ts に知らせる。play.ts は `screens/boardTime.ts` の `createBoardTime(stage, svg, getDrawn): { at; reset(t); setSwitchTime(t); setPlayback(view); glow(ev?) }`(中で `createSwitchClock`)で状態が変わったスイッチの記号だけ描き直す。盤を描き直す `draw` は `measure.boardTime(b)` の時刻で描く。`prefers-reduced-motion` でも最後の状態になる。
  - LED の光の時刻(T83): `boardTime.setPlayback(view)` で、再生の行を出している間は時刻 t の前後 durationS × `LED_AROUND_FRACTION`(0.05)の平均の電流(`ledGlows(board, ev, { t, half })`。`ledGlow.ts` の `meanAround(times, values, t, half)` は窓を観測時間の端で切り、窓に点がなければ最も近い点)、閉じたあと・測定前は最後の 20% の平均。
  - 合格(T35): 掃引のあと帯を 0.6 秒緑に光らせ(`.graph-svg.glow`、`GLOW_MS`)、グラフ本体の中央に「一致!」のスタンプ(`.g-stamp`、`role=status`。大きく出て 0.3 秒で落ち着く)を出し、掃引の終わりから `PASS_HOLD_MS` = 1200 ms 待って `onPass` を呼ぶ。待つ間にグラフをタップするとすぐ進む(掃引中のタップは今まで通りスタンプなしで結果へ)。`prefers-reduced-motion` では掃引なしで線を描き、動かないスタンプを出して `PASS_HOLD_REDUCED_MS` = 600 ms で進む(不合格はすぐ)。`start(false)`(開発用)はスタンプなし。待つ間も `busy()` は true。不合格の手がかり(`measureHints`)は `onHints` で渡し、play が状態の行に出す。close なら誤差を `--accent` 色(`.near`)にする。ショートは手がかりなし。
- `screens/graphStatus.ts`(T28): `createGraphStatus({ row, overlayHost, area }): GraphStatus { setHints(hints | null); setTester(on, diff | null); destroy() }`。状態の行 `.graph-status` の中身を 手がかり > テスターの「2 点の差」/ 案内文(`.tester`、ピン 2 本未満は `.dim`)> 空 の優先順で決める。中身がなくても高さは 22 px のまま。手がかりは 1 行目だけを出し(close なら先頭に「おしい!」`.hint-close`、2 行以上なら末尾に「…」、「前回」なら `.dim`)、行(`role=button`)のタップ・Enter で全文 `.graph-status-full` をグラフ本体の上に `position: absolute` で重ねる。もう一度タップ・全文のタップ・グラフの外の pointerdown で閉じる。
- **試し表示(T67)**: `renderGraph` の `live?: Evaluation | null`(いまの盤面の評価)があれば、プローブごとに点線 `.g-live`(`stroke-dasharray: 2 3`、不透明度 0.6、`--out`・2 本目は `--out-2`)を出力の線の上に重ね、凡例に「いまの回路」(狭ければ「試し」)を足す。縦軸の範囲と切り方(`fitOutputRange`・`judgeYRange`)は live の値も含める。`issues`・ショート・シミュレーションなしの評価は描かない。`legendLeft?` は凡例の左端(試しの札の右から始める)。`measureController` は `getLive()`(オン)・グラフが開いている・`measurement` が `getShown()`(盤に出している盤面。調整や移動の途中の仮の盤面を含む)と別の盤面(または未測定)のときだけ `live` を渡し、演出中(`reserve`)は渡さない。見出し行・状態の行・誤差・手がかりは出力の結果だけ。`screens/liveToggle.ts`: `createLiveToggle(onChange): { el; legendInset(); get() }`。`.graph-body` の上の行の `button.graph-live`(札の左端を枠の左端 `PLOT_LEFT`(`graph.ts`)にそろえ、縦軸の目盛りの数値と単位に重ねない。`legendInset()` は札の右 + 8 px で、凡例の左端)(`aria-pressed`、見た目は `.graph-live-face` の小さな丸い札、ラベル「試し」)。状態はモジュールの変数(既定オン。面を移っても保つ)。演出中は押せない。`graphSummary.ts`: 400 行に収めるため `rippleSummary`・`rippleParts`・`formatRippleSummary` を `graph.ts` から移した(`graph.ts` が再 export)。
- `screens/evalScheduler.ts`(T67): `createEvalScheduler({ stage, isPreview, onEvaluated, quiet?, ... }): { schedule(board); evaluateNow(board); peek(board); last(); destroy() }`。盤面が変わるたびの `evaluateBoard` を受け持つ(requestAnimationFrame で 1 フレーム 1 回にまとめ、最新の盤面だけ残す。同じ盤面の参照は再評価しない)。仮の盤面(`isPreview` = 確定した盤面と別。調整のスライダ・部品を動かしている途中の `override`)は、直前の評価が `SLOW_EVAL_MS`(50 ms)を超えていれば `THROTTLE_MS`(150 ms)間隔に間引く。確定した盤面はすぐ評価する。
- `play.ts`: 評価は検証エラー・ショートの警告・試しの線・LED の光のために回す(上の `evalScheduler`)。評価が変わる・確定した盤面が変わる・グラフの大きさが変わるたびに `measure.refresh()`。ショート警告(`.short-warning`、`judge.short` で表示)は今の盤面の評価に従う。開発時は評価時間を console に出す。
- 色: `--out-2`(2 本目のプローブ)`--ok` `--danger`。

- **論理の面の真理値表(T113)**: `ui/logicTable.ts` の `buildLogicTable(stage, cells | null, dim)`(列は入力名・測定点の名前、cells なしは期待の 0/1、あれば「4.30 V ✓ / ✗ / ?」。`.logic-table`)。`createLogicPanel(stage)`(logic の面だけ。グラフの見出し行の下の、たためる「真理値表 ▾」)は `MeasureController` の `onHints(hints, measurement, status)` の第 2・3 引数で更新する(測る前・測定中は期待だけ、stale は薄く)。見出し行は「一致 N/M ✓/✗」、結果シートは同じ表と「真理値表 N/M 一致」、星の説明は `starItems(stars, answer, logic)`。グラフは waveform と同じ(目標の線あり、帯なし)。
- **ブラックボックスの面(T106)**: `measuresOnly(stage)` の面は、グラフに目標・帯を描かず(`graph.ts` の `lab`)、見出し行は `labHeadParts`(測定点ごとの最小〜最大)、手がかり・前回との比べは出さない。judge が合格にしないので演出・結果シートも出ない。盤の流れ(`flowSource` が box- の配線の区間を除く)・電位の色(`potentialController` が `withoutBlackBox` の盤面を層に渡す)・電流の札(流れの区間から作る)は箱の中を出さない。
- **焼けた部品(T102・T135)**: `measureOutcome` は `evaluation.burned` が空でなければ(ふつうの面で)合格にしない(目標と同じでも。judge は変えない)。`measureHints` は手がかりの先頭に `burnText` を置き「おしい!」を出さない。見出し行の誤差の ✓ も付けない。見せ方は `ui/board/burnMarks.ts` の `createBurnMarks(svg)`(`set(burned, hot)`・`setTime(t)`・`reattach()`・`clear()`)と純粋な `marksAt(burned, hot, t)`: 盤の時刻 t(再生中は `view.t`、閉じたあとは観測時間の終わり)に `atS ≤ t` の部品の `g.part` と電位の層の `.pot-body[data-part]` に `.burned`(`burn.css` で黒く + 煙 `.burn-smoke`)、`Evaluation.hot` の部品に `.hot`(橙色のにじみ `--hot` + 波線 `.burn-heat`)を付ける。集まりが変わったときだけ付け直し、シークバーで戻すと外れる。LED の光は `ledGlows` が `burned` の `atS` と時刻で除く(漏れ電流 `LED_MIN_AMPS` = 1 µA 未満も光らせない)。`measureController` は測定のとき `set`+`setTime`、`onTime`・`onClose` で `setTime`、盤が測定から変わったら(演出の最中でも)すぐ `clear`。実験室でも出る(合否はない)。試し(T67)の線では出さない。見出し行の描画は `screens/measureHead.ts` の `renderHead`。

### 8.5b 電流の流れの表示(T66 で実装済み)

- `ui/board/flowModel.ts`(純粋): `flowSource(stage, board, evaluation): FlowSource | null`(T83 で 60 時刻の前計算 `flowFrames` をやめた。`FlowSource { segments; iMax; at(t) }`: 固定部品込みの盤面と `stageMarkers` で、`at(t)` は `sampleIndex(sim, t)` のステップの `wireFlows` をその場で求め、同じステップは使い回す。`iMax` は `terminalCurrentMax`(部品の端子の電流の |最大|。全ステップから最大 `FLOW_SCALE_SAMPLES` = 2000 個を等間隔に見る))、`maxFlow` `minFlow(I_max)`(= max(1 µA, I_max × 1e-3))、`flowSpeed(amps, iMax)`(= 20 + 100 × clamp(log10(|I|/I_min)/log10(I_max/I_min), 0, 1) px/s。I_min 未満は 0)。
- `ui/board/flowLayer.ts`: `createFlowLayer(svg): FlowLayer { show(source); setTime(t); reattach(); stop(); destroy() }`(T119 で `freeze` をやめた。一時停止の間も `setTime` の時刻の電流で動く)。区間ごとに `line.flow-seg`(破線 `8 7`、色 `--flow`(白。`base.css`)、止まっている区間は `.idle` で薄く)を、最初の `.part` の前(配線の上・部品の下)の層 `.flow-layer` に置く。requestAnimationFrame で `stroke-dashoffset` を動かす(from → to が正の向き)。`prefers-reduced-motion` では動かさず、流れている区間の中ほどに `polygon.flow-arrow` を置く(向きは `setTime` で更新)。

- **端子の線の流れ(T158)**: `src/board/partLeads.ts`(純粋)の `PART_LEADS`(種類・端子名ごとの、端子の点 → 本体の入口の折れ線。rot 0 の局所 px)と `partLeadFlows(part, sim, n): SegmentFlow[]`(`wireId` は `lead:<部品 id>:<端子名>`、`amps` は端子の電流 = 端子 → 本体が正。座標はマス単位)。`flowSource` の `segments`・`at(t)` は配線の区間の後ろにこれを足す(箱の中の部品は除く)。`FlowSource.wiresAt(t)` は `lead:` を除いたもの(`isLeadFlow`)で、電流の札(`currentLabels`・`learnCircuit`)はこちらを使う。`createFlowLayer` は端子の線を別の `g.flow-layer.flow-leads` にして、部品の記号と電位の層(`.pot-top`)の上に入れる(`potentialLayer` の `insertTop` は `.flow-leads` の手前に入れる)。端子の線に矢印(reduced-motion)は出さない。

### 8.6 値の変更とクリア(T14 で実装、T23 で「出力」式に変更)

- **交換(T32、T38 でツールバーへ、T39 でポップアップに)**: 置いた部品の値は、ツールバーの「⇄ 交換」(値のある部品と、種類を選べるまとまりの部品(T120)。いつも押せる)で開く値の格子のポップアップ `board/swapPopover.ts` の `openSwapPopover(opts): Popover`(`.popover.swap-popover`、見出し「抵抗 1 kΩ を交換」)で替える。**2 つの段(T81)**: 開いたときは手持ちの段 `board/swapOwned.ts` の `createSwapOwned(opts): HTMLElement`(`.swap-owned`。純粋な `swapModel.ts` の `ownedSwapKeys(save, stage, board, part): ItemKey[]` = 今の値か `spare` の品物を値の順に、`valueGrid` と同じ見た目のチップで折り返す。今の値だけなら「ほかの値は持っていません」。下端に幅いっぱいの「🛒 ショップ(ほかの値)」`.swap-to-shop`)。それを押すと中身を `valueGrid`(部品の種類、最初の桁は今の値の桁、今の値を `selected`。全部の値・値段・買って交換)に替え、見出しの左に「‹ 手持ち」`.swap-back` を出して `reposition()`。「‹ 手持ち」で手持ちの段に戻る。チップは純粋な `swapModel.ts` の `swapChoice(save, stage, board, part, key): SwapChoice` と `swapChipInfo(choice)` で決める: `current`「いま」/ `spare`「×N」(手持ち − 盤上のその品物 ≥ 1。押すと交換)/ `buy`「5 コイン」(押すと `buy` してから交換)/ `blocked`(押せない。「使えません」= allowedValues にない・「買えません」= 未解放・「5 コイン」= コイン不足、詳しくは title)。交換は `selection.ts` の `swapSelected` → `setPartValue`(履歴に 1 件。買って交換も 1 件。位置・回転・配線はそのまま)。交換したら閉じる。もう一度「交換」で閉じる(ボタンは `aria-expanded`)。選択が変わる・部品の値や種類が変わる(キーで元に戻す)と閉じる(`OpenPop.type`)。値のない部品には出さない(まとまりの部品を除く)。
- **種類の交換(T120)**: まとまりのある部品では、ポップアップの中身を `swapOwned.ts` の `createSwapFamily({ types, chipInfo, onPick })`(`.swap-owned.swap-family`。ショップの段はない)にする。並べる種類は `swapModel.ts` の `familySwapTypes(save, stage, part)`(今の種類と、トレイに出る仲間 = `placement.ts` の `trayTypeShown(stage, t, save)`。`PART_FAMILIES` の順)、文字は `FAMILY_MEMBER_LABELS`。チップの状態は `swapChoice` に仲間の種類のキーを渡して決める(同じまとまりの種類を受け付ける。替える先の種類が面の上限に達していれば `blocked`「上限」)。押すと `swapSelected` → `setPartType`(買うなら先に 1 個。履歴は 1 件。`setLastUsed`)。ツールバーの「⇄ 交換」は `canSwapFamily(save, stage, part)`(`familySwapTypes` が 2 種類以上)のときも出す(`SelectionToolbarHandlers.canSwapType`)。
- `valueSlider.ts`(T45 で「候補の添字のスライダ」から**調整のスライダ**に作り替えた): 純粋な `settingToPosition(s)` / `positionToSetting(pos)`(0〜`SETTING_STEPS` = 1000 の整数と setting の往復)・`stepSetting(s, n)`(n 段動かして 0〜1 に収める)・`settingSliderLabel(type)` と、DOM の `createSettingSlider({ preview, commit }): SettingSlider { el; show(part|null); destroy() }`(`.adjust`: 今の効き方 `.adjust-value`、[−] `<input type=range class="adjust-range">` [＋]、補足 `.adjust-detail`)。可変コンデンサも setting がそのまま対数の目盛りなので同じ 1000 段。指を離す(change・blur)・−/＋ の click で `commit`、−/＋ の長押し(400 ms 後 60 ms ごと)は `preview` で動かして離したときに 1 回 `commit`。CSS は `styles/popover.css`。
- `board/interaction.ts`: 調整のスライダの `preview` は仮の盤面(`override`)で描き直すだけ、`commit` で `pushBoard` を 1 回にする(selection.ts が実装)。`isLocked?()` が true の間は Delete・R のキー操作を受け付けない(測定の演出中)。
- `screens/hintSheet.ts`(T36): `hintBody(hints, shown, onReveal(n), onGhost?): HTMLElement`(「ヒント k / n」`.hint-count`、`ol.hint-list` に開いた段 `.hint-step`(見出し「1. 方針」「2. 並べ方」「3. 値の目安」と本文)、「次のヒントを見る」`.hint-next`。前の段は残し、最後まで出したらボタンを消して「閉じる」にフォーカス)と純粋な `clampShown(total, shown)`。本文は `max-height: 55vh` でスクロール。
- **置き場所のヒント(T64)**: `onGhost` を渡すと、最後の段まで開いたとき「次のヒントを見る」が「盤に置き場所を出す」(`.hint-ghost-on`)に替わる。`board/ghostHint.ts` の `renderGhostHint(svg, reference)` が想定解(固定部品なし)の部品を破線の枠 `.ghost-frame` と薄い記号 `.ghost-part`、配線を破線 `.ghost-wire` で、層 `.ghost-hint-layer`(格子の直後 = 配線・部品より下、`pointer-events: none`、opacity 0.35、色 `--ghost`)に描く(値・鍵は描かない)。`clearGhostHint(svg)` で消す。`screens/ghostController.ts` の `createGhost(stage, svg): { el, show, hide, redraw }` が出し入れを持ち(`el` は盤の右上の「置き場所を隠す ✕」`.ghost-hint-off`)、`play.ts` の `draw` のたびに `redraw()` で層を足し直す。状態は画面の中だけ(面を出ると消える)。星・報酬・判定には関係しない。
- `popover.ts`(T39、DOM): `openPopover(host, anchor: () => AnchorRect | null, body, opts?): Popover { el; reposition(); close() }`。`opts` は `{ title?; className?; width?(既定 340); prefer?() → 'above' | 'below'; onPlace?(side); ignoreOutside?(target) → boolean; onClose? }`。host(`.board-area`)の中に絶対配置(z-index 4)。見出し `.popover-head`(`.popover-title` と ✕ `.popover-close`)と中身 `.popover-body`(スクロール)。外側の pointerdown(`ignoreOutside` を除く)・Esc(window の capture で受けて止める。盤面の Esc で選択は外れない)・✕ で閉じる。パン・ピンチは pointerdown で閉じ、ホイールのズームは `viewport.onChange` → `reposition`。位置は純粋な `popoverPlace.ts` の `placePopover(anchor, size, area, prefer) → { x; y; w; maxH; side: 'above' | 'below' | 'fill' }`(prefer の側→反対側の順に入る方、どちらにも入らなければ表示領域の上端から下端まで `fill` で中身をスクロール)。交換では prefer = ツールバーの反対側で、ツールバーと同じ側か `fill` に出たらツールバーを `.concealed` で隠す。測定の演出中(`.powered`)は CSS で隠す。CSS は `styles/popover.css`。
- `sheet.ts`: `openSheet(host, { title, body, actions, className?, onDismiss?, interceptDismiss? }): Sheet { el; close() }`。`interceptDismiss(how: 'outside' | 'escape')` が true を返すと外側のタップ・Esc で閉じない(T35)。下端のシート(`.sheet-overlay` `.sheet`)。外側のタップ・Esc で閉じる。ヒントと結果で使う。広い画面の play では右の列の下部に出る(T34。8.1「広い画面」)。
- `screens/result.ts`: `showResult(host, { stage, result, isLast, coinsEarned, onNext, onShop })`、`starItems(stars)`、`resultMetrics`、`resultBarText(stars, coinsEarned)`(「クリア! ★★☆ +35 コイン」。コインが 0 なら星まで)。シートのクラスは `.sheet.result`。
  - **たたむ(T35)**: シートの右上の「波形を見る ▾」(`.result-peek`)で、オーバーレイに `.peek` を付けて箱を隠し、下端の 1 行のバー `button.result-bar`(高さ 56 px。`.result-bar-text` と「結果 ▴」)を出す(背景は透明。盤とグラフが見える)。バーを押すと戻る。たたんでいる間もオーバーレイが残るので盤は編集できず、外側のタップでは閉じない(Esc は戻す)。広い画面(`.docked`)ではボタンもバーも出さない。 **自動でたたむ(T84)**: 出してから `AUTO_COLLAPSE_MS`(4 秒。`screens/idleWatch.ts` の `watchIdle(box, ms, onIdle)`)たつか、外側(盤・グラフ・再生の行)をタップするとたたむ(外側のタップで閉じなくなった)。シートの上にポインタがある・シートを開いたあとにフォーカスが移った間は数えない。自動でたたむときはフォーカスを外す(Space が主ボタンに効かないように)。たたんだ間(`.peek`)はオーバーレイが `pointer-events: none` で盤・グラフ・再生の行を触れ、`openSheet` の `passKeys` でキーも後ろに通る(Esc はたたんだバーを開く。広い画面では右の列のシートが見えたままで、Esc で閉じる)。`SheetOptions.passKeys?()` を足した。CSS は `styles/clear.css`(`shop.css` と `wide.css` の間)。星は横 1 列(★/☆ と「獲得/まだ」の文字でも区別)で 0.25 秒間隔に 1 つずつ点き(reduced-motion では一度に)、ボタンは 1 行(続ける・ショップへ・次の面へ)。375×812 で画面の高さの 36% 以下。次の面がなければ「次の面へ」が「一覧へ」になる。
- **答える(T106)**: `playHeader.ts` が answer の面に「答える」(`.answer-button`、`data-action="answer"`)と「測った回数 N / M」(`.measure-count`、2 段。超えたら `.over`)を出す。`screens/answerSheet.ts` の `createAnswerFlow({ box, screen, answerButton, countEl, openOverlay, onCorrect })` → `{ measured(); destroy() }`: シート `.sheet.answer` に `choices` を `button.answer-choice[data-choice=i]` で並べ、正解ならシートを閉じて `.answer-stamp`「正解!」を `CORRECT_HOLD_MS` = 1200 ms(reduced 600 ms)出してから `onCorrect({ stars, tries, measures, budget })`。不正解はシートに `.shake`、`.answer-feedback`「ちがいます(N 回目)」、選んだ答えを押せなくする(`.wrong`)。答えた回数・測った回数は play の中だけ(盤面を出たら 0、セーブしない)。測った回数は measureController の `onChange`(測定のたび)で数える。コストの目安の行は出さない。`playPass.ts` は `createClearHandler(deps)` → `{ pass(m); answered(board, answer) }`(`createPassHandler` から改名。answered は `{ passed: true, error: 0, perProbe: [], short: false, stars }` の結果で `applyClear` と結果シート)。`result.ts` の `AnswerStats { tries; measures; budget }`、`ResultOptions.answer?`、`resultMetrics(stage, result, answer?)`(「答えた回数 2 回・測った回数 3 回」)、`starItems(stars, answer?)`(正解・1 回目で正解・測った回数 M 回以内)。
- **クリア**: 「出力」で測定した結果が合格のとき(`measureController` の `onPass`)に `applyClear` して結果シートを出す(合格するたびに出る。2 回目以降は `coinsEarned` が 0)。確定した盤面が目標を満たしただけではクリアにならない。前回の盤面を復元して入っても、`loadReference` で想定解を読み込んでも、出力を押すまでクリアにならない。
- `play.ts`: ヘッダーの「ヒント」で `stage.hints` のシート(`.sheet.hints`。T36)。何段目まで開いたかは play のローカル変数 `hintsShown`(初期 1)で覚え、開き直したらそこまで出す。面を出たら 1 に戻る。セーブには入れず、星・報酬にも影響しない。画面を離れるときシートを閉じる。開発用に `window.__cp.measure()`(演出なしで測定して結果まで進める。`devHooks.ts` 経由)。

### 8.7 ショップと手持ちの連携(T16 で実装、T33 で値を選ぶ画面に、T37 で −/＋ に変更)

- `state.ts`: `AppState.save` が進行データ、`shopFrom` がショップに来る前の面(一覧から来たなら null)。`createAppStore(save?)`、`gotoShop(store, from?)`(`from` が今の `play.stageId` なら `play` を残して `screen: 'shop'`。それ以外は `play: null`)、`leaveShop(store)`(`play` が残っていて `play.stageId === shopFrom` なら `screen: 'play'` に戻すだけ=盤面・履歴は同じ参照、`granted` は `{}`。なければ `gotoStage` か一覧へ。T80)、`updateSave(store, fn)`、`saveBoardNow(store, stageId, board)`、開発用の `addCoins` `resetSave`、デバッグ用の `setUnlockAll`(T79)。`gotoStage` は `enterStage` で支給し、`lastBoard` があれば `fitBoardToInventory` を通して復元する(`PlayState.granted` = 支給の内訳、`restored` = 復元したか)。
- `app.ts`: `startApp(root, storage)`。起動時に `loadSave`、`save` が変わるたびに `writeSave`(例外は握りつぶして続行)。`browserStorage()` は localStorage が使えなければ null。
- `play.ts`: ヘッダーにコイン(`coins.ts` の `createCoinChip(coins, onClick?)`。onClick があれば `button.coin-chip`(高さ 44 px、右に「›」、`aria-label`「ショップを開く(N コイン)」)で、押すと `gotoShop(store, stage.id)`。結果シートの `onShop` も同じ。T80)。ショップは面から来ると戻るボタンの `aria-label` が「面 N に戻る」(実験室は「実験室に戻る」)で、`sellableCount` で盤上の品物を売れなくし、手持ちのチップに「盤上 N」を添える。測定結果のグラフはショップを往復すると消える(play 画面は作り直し)。面に入ると支給のトースト(`granted.ts` の `grantedMessage`、3 秒。T32 から品物で「抵抗 1.8 kΩ を 2 個、もらった」、同じ種類・同じ個数はまとめて「コンデンサ 10 µF・100 µF・1 mF を 1 個ずつ、もらった」)。盤面が変わって 500 ms 後に `saveBoardNow`(画面を離れる・`pagehide` では即座。T46 から `screens/boardSaver.ts` の `createBoardSaver(store, stageId)`)。クリアの瞬間に `applyClear`(結果シートに `+N コイン`)。復元した盤面が最初からクリア圏内でも結果シートは出さない。
- `tray.ts` / `trayButton.ts` / `trayScroll.ts` / `traySymbol.ts`(T82 で種類だけに): `mountTray(el, stage, getBoard, sink, { getSave, trade(key, n), popoverHost, openCard })`。`.tray-body` の中の `.tray-scroller > .tray-types`(grid)に、種類のボタン `button.tray-type[data-type]`(上段に理由 `.tray-reason`(左)と盤上の数 `.tray-type-count`「1/2」(右。自由な面は「2 個」)、記号、名前。置けないと `data-reason`・薄くする。`aria-pressed` = 選んでいる種類)と、最後に「? 説明」`.tray-help`。`trayModel.ts` の `defaultPlaceKey(save, stage, board, type, lastUsed?)`(純粋)が置く品物を決める。`trayButton.ts` の `createTrayButton` がタップ(キーボードも)・ドラッグ(8 px 超)・長押し 500 ms と右クリック(その種類の部品カード)を受ける。「? 説明」を押すと「説明する種類を選んでください」(`.tray-help-msg`)を出し、次に押した種類のカードを開く。「買う」のポップアップ(`trayBuy.ts`)は置けない種類を押したときだけ開き、押した種類のボタンに付く。375×812 は 44 px のボタンを 2 段(縦 `grid-template-rows`、幅 84 px)で、あふれたら横スクロール(‹ › `.tray-scroll` と縦ホイールの横スクロール、続きがある側を `mask-image` でぼかす)。`.tray` は 123 px のまま。`symbolIcon` は `traySymbol.ts`(`tray.ts` からも export)。
- `trayModel.ts`(T40、純粋): `initialTrayType(save, stage, board)`(手持ちから置ける品物がある最初の種類、なければ先頭、種類がなければ null)・`trayTypeReason(save, stage, board, type)`(`AvailabilityReason`)・`tabCountText(stage, board, type)`(「2/4」。自由な面は「2 個」)・`sellableCount(save, board, key)`(手持ち − 盤上のその品物)・`initialBuyKey(stage, type)`(既定の値がその面で使えればそれ、なければ使える最初の値)。
  - **まとまり(T120)**: `TrayGroup { id; family; members }`、`trayGroups(types)`(まとまりの仲間を 1 つのボタンに。並びは最初に出てくる仲間の位置、members は `PART_FAMILIES` の順)、`familyMembersInStage(save, stage, family)`、`defaultFamilyMember(save, stage, board, family, lastUsed?)`(最後に使った種類が置ければそれ、なければ並びで最初に置ける種類、どれもなければ null)、`groupReason`(仲間のどれかが置ければ ok、なければ最初の仲間の理由)、`groupCountText`(盤上の数の合計 / 上限の合計。自由な面は「N 個」)。`trayButton.ts` の `createTrayButton(group, handlers)` は名前が `PART_FAMILY_LABELS`、記号と `data-type` はそのとき置く仲間(置けなければ最初の仲間。`update(count, reason, pressed, shown)`)、まとまりは `data-family`。押したとき置けなければ最初の仲間で今までと同じ(手持ち不足なら「買う」、上限なら揺らす)。長押し・右クリックのカードは置く仲間のもの。
- `trayBuy.ts`(T40、DOM): `openTrayBuy({ host, anchor, stage, type, save, board, trade, ignoreOutside?, onClose }): { update(); close() }`。`popover.ts` のポップアップ(`.tray-buy-popover`、「抵抗を買う」、上に優先して出す)に `valueGrid`(チップは「×N」、使えない値は `.dim` と「この面では使えません」。押せる)と、選んだチップの下に `shopStepper` の −/＋(ポップアップの中ではどの画面幅でも 2 段)。押すたびに `trade` ですぐ売り買い(play は `updateSave` で `buy`/`sell` を n 回)。**売れるのは盤に置いていない分だけ**(`StepperView.sellable?`。置いた分があれば「盤上の N 個は売れません」)。host は play の画面(`.screen.play`)。トレイの `update()` のたびに中身と位置を直す。タブを替える・「＋ 買う」が隠れると閉じる。
- `costLine.ts`(T32): `createCostLine(stage): { el; update(board) }`。`.tray` の 1 行目 `.tray-cost` に「いまのコスト 25 / 想定解 15 コイン」(`boardCost` と `getTarget(stage).referenceCost`。想定解以下なら `.ok`)。トレイと操作パネルのどちらのときも出す。純粋な `costText(cost, reference)` も export。`showsCost(stage)`(T179)は単元の面・実験室・ブラックボックスで false(コストの行を作らない)。単元の面ではヘッダーの所持コイン(`PlayHeader.coins`)も null。
- `screens/customList.ts`(T110): `customList(store, host): HTMLElement[]`。一覧の実験室のカードの下の「自作の問題」の欄(`customSectionVisible(save)` のときだけ。`.custom-section`)。カード(`data-action=custom-play`)は `ui/customPlay.ts` の `playCustomStage(store, key)`(並びの番号で `customStageId` をふり、`setDynamicStage` → `gotoStage`。盤面は保存しない)。「⋯」(`custom-more`)で URL をコピー(`#stage=`。コピーできなければ選んだ URL を出す)・ファイルに書き出す(`<題>.stage.json`)・消す(確認つき)。欄の見出しに「ファイルから読む」(`parseStageFile` → `addCustomStage`。失敗は `setNotice`)。サムネイルと星の表示は `screens/stageCardParts.ts`(`thumbOf`・`starsView`)。
- `screens/stageSelect.ts`: 面のカードのグリッド(T30 で一覧から変更。8.11 を参照)・コイン・ショップ・設定(⚙)。書き出し(コピー)と読み込み(確認ダイアログ、失敗はエラー文)は T30 から設定のシート `screens/dataSheet.ts` の `openDataSheet(host, store): Sheet`(`.sheet.data-sheet`)。T79 でデバッグの欄(`screens/debugSection.ts` の `debugSection(host, store, hooks)`、見出し「デバッグ」・全開放(`aria-pressed`)・コイン +1000・セーブデータ消去(確認つき))を追加。出す条件は純粋な `debugEnabled(search, dev)`(`dev` か、クエリに `debug`)。
- `screens/shop.ts`(T33、T37 で −/＋ に変更): ヘッダーと `.shop-body`(スクロール)の 2 段(T37 で下の帯 `.shop-band` はなくした)。本体は説明 `.shop-intro`、種類のタブ `.shop-types`(`button.shop-type[data-type]`、狭い画面は 3 列 × 2 段・640 px 以上は 6 列。未解放は `.locked` と 🔒、パネルに「面 N をクリアすると解放」)、値のパネル `.shop-panel`(値の格子 `valueGrid`。チップは「1 kΩ ×2」)、手持ちの欄 `.shop-owned`(種類ごとの行に `button.shop-owned-chip[data-key]`。押すとその種類・桁のタブを開いてその品物を選び、差し込みの行までスクロールする)。チップを押すと選ばれ、その行の下に `screens/shopStepper.ts` の `.shop-step`「[−5] [−1] 手持ち N [＋1] [＋5]」と「抵抗 10 kΩ ・ 5 コイン」(狭い画面は 2 段、640 px 以上は 1 段)を差し込む。押すたびにすぐ売り買い(確認なし)。＋N は N 個分のコイン、−N は N 個以上の手持ちで押せる(未解放は全部無効)。±1 は長押し 400 ms で 120 ms ごとに繰り返し、押せなくなったら止まる。値のない種類はチップ 1 つ(種類名)で、種類のタブを開いた時点で選ばれて −/＋ が出る。面から来た(`shopFrom`)ときは、その面で使えない品物のチップを薄くし(`.dim`、title「この面では使えません」)、−/＋ の情報の行にも出す(買える)。最初の種類は `initialShopType`、その種類で使える最初の値を選んでおく。格子は種類か解放の状態が変わったときだけ作り直し、売り買いでは `update()` で中身だけ変える(長押し中のボタンを保つ)。
- **道具・飾りの棚**(T185): 種類のタブの最後に `button.shop-type.shop-type-goods`「🎨 道具・飾り」。選ぶとパネルに `screens/shopGoods.ts` の `createGoodsShelf(store): { el; render() }`(`.goods-shelf`。見出し「見た目」(横に `.good-reset`「元の見た目に戻す」)・「道具」・「飾り」(品物がなければ「準備中」)。カード `article.good-card[data-good]` に見本 `svg.good-swatch[data-look]`(見た目だけ)・名前・説明・主ボタン `.good-main`・札 `.good-tag`・`.good-sell`「売る(+N)」)。カードの状態は純粋な `ui/shopGoodsModel.ts` の `goodCardState(save, good): { action: 'buy' | 'use' | 'using' | 'owned'; disabled; label; note; sell; tag }`(足りなければ note「コインが足りません」、授業モード・全開放で買っていなければ tag「授業モード」/「全開放」で売れない)。手持ちの欄には品物を出さない。
- **作業机の飾り**(T186): 純粋な `ui/deskModel.ts` の `DESK_GOODS`(`kind: 'desk'` の品物、GOODS の順)と `deskItems(save): { items: GoodDef[]; countText }`(`ownsGood` の飾りを GOODS の順に。授業モード・全開放は 8 つ。countText「飾り 3 / 8」)。絵は `ui/deskIcons.ts` の `deskIcon(id): SVGSVGElement`(`svg.desk-icon[data-desk]`、viewBox 40×40。知らない id は Error。色は `styles/desk.css` の `.di-*` が CSS の変数と飾りの色で当てる)。ホームの「パズル」のタブだけ、`homeTabs` とお知らせの帯の間に `screens/desk.ts` の `createDesk(store, host): { el; render(save); close(); destroy() }`(`section.desk`、高さ 60 px の帯(色は背景 `--bg` と同じで、区切りは `--border` の線だけ)。飾りは `button.desk-item`(`aria-label` は名前)を `.desk-items` の中の `.desk-shelf.left`(前半)・`.desk-shelf.right`(後半)に分けて入れる。帯では棚は `display: contents` で 1 列に並び、狭いと縮み、それでも入らなければ `.desk-items` の中だけ横に流す。右端に `.desk-count`。一覧の両脇が空く PC 幅(`layout.ts` の `DESK_SIDE_QUERY` = `(min-width: 1320px) and (min-height: 560px)`、`isDeskSide()`・`onDeskSideChange(listener) → unsubscribe`。CSS は `styles/desk.css` の同じ @media)では `.desk` が `position: fixed` の全画面の格子(`pointer-events: none`)になり、左右の棚を #app の外の両脇に縦に置く。数は左の棚の上。`destroy()` は画面を離れるとき。1 つもなければ `button.desk-empty` の案内で、押すと `gotoShop`)。飾りを押すと `openPopover`(host は `.screen.stage-select`。両脇の棚のときは `.desk` そのもの。幅の条件が変わると閉じる。`.desk-popover`、題は名前・本文は `fact`)。同じ飾りをもう一度押すと閉じる。並ぶ飾りが変わったときだけ描き直す。ショップの棚の飾りのカードは見本に `deskIcon`(`.good-desk-icon`)。
- **回路の電卓**(T187): 純粋な `ui/calcModel.ts`。入出力は SI の基本単位: `divider(vin, r1, r2)`(R1 が上)・`combine(r1, r2): { series; parallel }`・`timeConstant(r, c): { tau; t63; settle }`(settle = 5τ)・`lcPeriod(l, c): { period; freq }`・`ledResistor(v, vf, i): { r; power } | null`(`v ≤ vf`・0 以下は null)・`formatSi(x, unit)`(有効数字 3 桁で p〜M の接頭辞。「667 Ω」「62.8 ms」「6.00 V」。数でなければ「—」)。画面の定義 `CALC_TABS: CalcTab[]`(`{ id: 'divider' | 'combine' | 'tau' | 'lc' | 'led'; title; fields: CalcField[]; formula; compute }`。`CalcField` は `{ key; label; unit: 'V' | 'Ω' | 'F' | 'H' | 'A'; num; scale; positive }` で初めの値はチケットの例)・`UNIT_SCALES`(単位ごとの接頭辞の選択)・`fieldValue`・`calcResult(tab, inputs): CalcRow[] | string`(読めない入力・足りない電圧は理由の文)。シートは `screens/calcSheet.ts` の `openCalc(host, memory): Sheet`(`.sheet.calc`。上に `.calc-tab` 5 つ、入力は `input.calc-num` と `select.calc-unit`(選択肢が 1 つなら `span.calc-unit`)、`input`/`change` のたびに `.calc-result` を出し直し、下に `.calc-formula`)。`createCalcMemory()` の `CalcMemory`(最後のタブと入力)は play 画面のローカルで、画面を離れると忘れる(セーブしない)。
- **見た目を当てる**(T185): `ui/looks.ts` の `applyLooks(el, save)` が `activeLook` から `<html>` に `data-board-look`・`data-wire-look` を付け外しする(`app.ts` が起動時と save が変わったときに呼ぶ)。`styles/looks.css` が `.board-svg` の中だけの `--board-fill`・`--board-edge`・`--grid-dot`・`--wire` を上書きする(明るい・暗い配色。面のカードのサムネイル `.static-board` にも当たる。グラフ・パネルの `--wire` は変えない)。電位の色は style 属性なので後から効く。ショップの見本 `.good-swatch[data-look]` にも同じ値を当てる。
- `valueGrid.ts`(T37、DOM): `createValueGrid(opts): ValueGrid { el; update(); select(key | null); destroy() }`。`opts` は `{ type; selected?; chipInfo(key) => { sub; dim?; disabled?; current?; emphasis?; title? }; onPick(key); detail?(key) => HTMLElement | null }`。桁のタブ `.vg-decades` / `button.vg-decade`(`decadeTabs(type)`、2 つ以上のときだけ)と値のチップ `.vg-chips` / `button.vg-chip[data-key]`(値 `.vg-chip-value`・下の文字 `.vg-chip-sub`。`.dim` `.current` `.emphasis`、選んだものは `aria-pressed`)。値のない種類はチップ 1 つ(種類名)。押すと `onPick` だけ呼ぶ(選ぶのは呼び出し側が `select`)。選んだチップの行の最後のチップの後ろに `.vg-detail`(`grid-column: 1 / -1`)を差し込み、`detail(key)` の要素を入れる。列数は差し込みを一時的に隠してチップの `offsetTop` から数え、幅が変わったら(ResizeObserver)直す。差し込みの位置が変わらなければ要素を動かさない。CSS は `styles/valueGrid.css`。
- `valueGridModel.ts`(T37、純粋): `countColumns(tops)`(先頭と同じ行のチップの数)、`detailInsertIndex(selected, columns, count)`(差し込みの前に来るチップの数、範囲外は -1)、`stepperState(purchasable, coins, price, owned): { buy1; buy5; sell1; sell5 }`。
- `shopModel.ts`(T33、純粋): `SHOP_TYPES`、`decadeTabs(type): { label; values }[]`(抵抗は E24 の 24 個ずつ 5 桁 + 1 MΩ、コンデンサは E6 の 6 個ずつ 4 桁 + 1000 µF、インダクタは 6 個ずつ 1 mH台・10 mH台・100 mH台・1 H台 + 10 H(T44)、電池は 1 つ、値のない種類は空)、`decadeIndexOf(type, value)`、`ownedGroups(save)`(種類ごと・値の小さい順)、`ownedChipText`、`usableInStage(stage, type, value)`(種類の上限(`typeLimitOf`)が 0 なら false、値は allowedValues にあるか)、`initialShopType(save, stage | null)`(使える品物の手持ちの合計が上限に届かない最初の種類、なければ先頭。自由な面は上限が無制限なので抵抗)。
- 盤の右下の警告(T44): `measure.ts` の `boardWarningText(ev)` が「ショートしています」(優先)か「火花が飛びそうです(1.2 kV)」(`sim.spark`、kV で有効数字 2 桁)か null を返し、play は `.short-warning` の文を入れ替えて出す。火花は判定に使わない。インダクタの記号は半円 4 つのコイル。
- ステージカードの「新登場」は、支給の品物のうち `PART_DEBUT_STAGE` がその面の種類だけ(面 3 の 1.8 kΩ は出さない)。
- `screens/result.ts`: `ResultOptions` に `coinsEarned` と `onShop`(「ショップへ」ボタン)を追加。T55 で `finale?: string | null`(シートの先頭に `.result-finale` で出す)と純粋な `finaleText(isLast, clearedBefore, clearedAfter, stageCount)`(T79 で変更。このクリアで全面がそろった回だけ「全 39 面クリア! おめでとうございます」(N は面の数)、最後の面で残りがあれば「最後の面をクリア! まだクリアしていない面が N 面あります」、ほかは null)。`isLast` は play が `nextStageId(stage.id) === null`(並びの最後の面)で決める(最後の面で「一覧へ」)。「次の面へ」の行き先は `nextStageId`。
- 開発用: `window.__cp.addCoins(n)` と `window.__cp.resetSave()`。

### 8.8 面 6〜10 のプレイ対応(T17 で実装済み)

- `graph.ts`(実体は `graphMarks.ts`): `switchMarks(stage, board?)`(時刻が決まっている面は `switchEvents` の時刻と「スイッチ ON/OFF」「切替」のラベル。時刻を決められる面(T70)は board のスイッチ・切替スイッチの timing から作り、t = 0 の最初の状態は線にしない。ラベルは部品が 1 つなら「スイッチ 閉」「切替 → 下」、2 つ以上なら盤の部品の並び順で「S1 閉」「S2 → 上」。`GraphInput.board` に表示中の盤面を渡す)を縦の点線(`.g-switch`)で描く。判定に fromS がある面(ripple・oscillation・fromS 付きの waveform。T49)は fromS より前を薄く塗る(`.g-skip`、「判定しない区間」。判定区間の拡大中は描かない。8.5。スイッチの時刻が区間内にあれば文字は上端)。fromS 付きの waveform は帯(`.g-band`)を fromS 以降の点だけに描く(半幅は判定区間の目標の分母から)。oscillation は帯を描かず、目標の破線は全体を描く。ripple の面は fromS 以降に「目標の平均 ± tolerance×|平均|」の帯(`.g-band`)と「平均 ± rippleMaxV/2」の点線(`.g-ripple-limit`)を描く。縦軸の範囲にもこれらを含める。純粋なヘルパ `rippleSummary(stage, target, evaluation)`(ripple でない面・判定なしは null)と `rippleParts(summary)`(「平均 … ✓/✗」「リップル … ✓/✗」の 2 項目)も export。
- `play.ts`: ripple の面は `.graph-error` に誤差の代わりに `rippleParts` の 2 項目(`.graph-metric.ok/.ng`)を出す。
- `screens/result.ts`: `resultMetrics(stage, result)`。ripple の面は「平均(目標・誤差)」と「リップル(上限)」の 2 行、oscillation の面は「周波数 2.03 Hz(目標 2.00)」「振れ幅 18.0 V(目標 18.0)」の 2 行、それ以外は「誤差 N%」。測定点が 2 つ以上の oscillation・waveform の面は測定点ごとに 1 行(「OUT1 周波数 2.27 Hz(目標 2.27)・振れ幅 18.0 V(目標 18.0)」「OUT2 誤差 3.4%」。T59)。
- `oscillationParts.ts`(T49、純粋): `oscillationSummaries(stage, target, result): OscillationSummary[]`(プローブごと。`label` と `error` を持つ。oscillation でない面・判定なしは空)、`oscillationSummary(...)`(その中で誤差の最も大きい 1 つ。なければ null)、`oscillationProbePart(o)`(見出し行のプローブごとの項目)、`oscillationProbeLine(o)`(結果シートの 1 行)、`oscillationParts(summary)`(2 項目 `{ text; short; ok }`。発振していなければ「周波数 発振なし(目標 …)」)、`sig3`。一覧のサムネイルは変えない(目標の 200 点)。

### 8.9 選んだ部品のツールバーと画面の配分(T21 で実装、T38 でツールバーに変更)

- **タイミング(T70)**: ツールバーに「⏱ タイミング」(`data-action="timing"`。switch・spdt だけ)。押すと `board/timingPopover.ts` の `openPartTimingPopover`(`.popover.timing-popover`、見出し「スイッチのタイミング」、幅 340)。中身は上段が観測時間ぶんの帯 `.timing-strip`(状態ごとの区間 `.timing-seg.state-0/1` に「開/閉」「上/下」、0.5 秒(観測時間が 4 秒を超えれば 1 秒)ごとの目盛り)、「最初」の切り替え(`.timing-start`)、切り替えの行 `.timing-flip`(「1.0 秒 → 閉 [−][＋][✕]」。0.1 秒ずつ動き前後の時刻・0・観測時間を越えない)、「＋ 切り替えを足す」(最後 + 0.5 秒、越えるなら越えない最大の位置、置けなければ押せない。最大 4 個)。1 回の変更で履歴 1 件。−/＋ の長押しは調整のスライダと同じ(動かしている間は `ctx.override`、離したら 1 件)。時刻が決まっている面(`isTimingLocked`)・固定部品では同じ帯を読み取り専用で出し「この面では時刻が決まっています」を添える(帯は面の `switchEvents` から `timingOfEvents` で作る)。純粋な計算は `board/timingModel.ts`(`segmentsOf` `stepFlip` `canStepFlip` `addFlip` `removeFlip` `setStart` `timingOfEvents`)。選択まわりは `selection.ts` から `selectionPop.ts`(`OpenPop`)・`selectionKeys.ts`(キー操作)を分けた。固定のスイッチは選択できない(選べる固定部品は動かせる電源だけ。T88)ので、固定のスイッチのタイミングはツールバーからは開けない。

- `.board-area` の中に重ねるのは、`svg`(`.board-area` いっぱい)と右下の隅 `.board-corner`(ショートの警告 `.short-warning` の下に `.board-tools` = −・＋・「全体」(回路に合わせる)・「テスター」)と上端中央の `.board-banner`(T28)と、選んだ部品・配線のツールバー `.part-toolbar`(T38)だけ。
- 表示の初期位置と「全体」は右下の帯を避ける(T28): `viewState.fitView(bounds, size, insets?)`(`FitInsets { top?; right?; bottom?; left? }` の px を除いた範囲の中央に収める。余白は縦横それぞれ表示領域の半分まで)、`createViewport(svg, bounds, fitBounds?, { fitInsets?() })`(合わせるたびに呼ぶ)。play は `bottom` = `.board-area` の下端から `.board-corner` の上端まで(ショートの警告が出ていればそれも含む)。T38 から `Viewport.onChange(listener) → unsubscribe`(パン・ズーム・表示領域の大きさが変わるたび。ツールバーを置き直すのに使う)。
- `board/toolbar.ts`(T38、T39 でチップの一覧をなくした): `createPartToolbar(actions: ToolbarAction[]): PartToolbar { el; show(target | null); place(anchor | null, area, avoid); conceal(on); setExpanded(id, on); side() → 'above' | 'below' | null; destroy() }`。`ToolbarAction { id; icon; label; visible(target); disabledReason?(target) → 理由 | null; onClick(target) }` を並べた順にボタン `.tool-btn`(44 px 角、アイコン `.tool-icon` + 小さな文字 `.tool-label`、`data-action`)を作る。今は `rotate`(↻ 回転。部品だけ。故障の面では出さない)・`repair`(🔧 新品に交換。故障の面の固定部品だけ。交換済みなら文字が「交換済み」で押せない。T104。`SelectionToolbarHandlers.repair?`・`isRepaired?` は `board/repair.ts` の `repairHandlers(ctx)` が故障の面でだけ入れる。押すと `repairPart` の盤面を `pushBoard` で 1 件)・`swap`(⇄ 交換。値のある部品だけ)・`adjust`(⚙ 調整。adjustable の部品だけ。T45)・`delete`(✕ 削除)・`source`(∿ 設定。実験室の信号源だけ。`InteractionOptions.onSourceSettings(partId)`。T89)・`info`(? 説明。固定部品だけ。`InteractionOptions.onPartCard(type)`)。動かせる固定部品(T88)は「回転」「? 説明」だけで、交換・調整・タイミング・削除は出さない(`selectionToolbar.ts`。`SelectionToolbarHandlers` に `info`・`source?`(実験室の信号源は「設定」も))。`ToolbarTarget = {kind:'part', part} | {kind:'wire'}`。
- **まとめて選んだもののツールバー(T61)**: `ToolbarTarget` に `{kind: 'multi', count, wiresOnly}` を足し、「✕ 削除(N 個)」(配線だけなら「N 本」)だけを出す(`ToolbarAction.text?(target)` で文字を変える)。基準は選んだものを囲む長方形(`selectionBounds`)。配線を選んだ直後の 330 ms は `.settling`(`pointer-events: none`)にして、ダブルタップの 2 回目が配線の真ん中のツールバーに当たらないようにする。Delete / Backspace でも消える(履歴 1 件)。
- **「範囲」「消す」ボタン(T61)**: `.board-tools` に `.board-select`・`.board-erase`(`aria-pressed`。オンは `.on`)。テスターと合わせて同時にオンになるのは 1 つだけ(play.ts の `setTester` / `toggleTool`)。375×812 では −・＋・全体・テスター・範囲・消す の 6 個が 1 行に収まる(「編集 ▾」にはまとめていない)。`SHORTCUTS` に足したキーはない(Shift+ドラッグとダブルクリックは「? 操作」の一覧に載せた)。
- 位置(`board/toolbarPlace.ts`、純粋): `placeToolbar(anchor, size, area, avoid) → { x; y; side: 'above' | 'below' } | null`。基準(部品は `geometry.partBox(part)` = 選択の枠 `selectionFrame(type)` を回したもの、配線は `wireAnchor(wire)` = 線分の中点)の上に中央をそろえ、上に入らなければ下。左右は内側へずらし、避ける長方形(`.board-corner`・表示中の `.board-banner`)に重なれば横へずらす。基準が表示領域の外なら null(`.offscreen` で隠す)。T58: 上・下とも避けられないときは部品の左右に出す。`partAvoidRects(part, markers, view, origin) → Rect[]`(画面 px)が、選んだ部品の枠から 2 マス以内のマーカーのタグと、部品の端子の点(半径 `TERMINAL_AVOID_R` = 12 px)を返し、`selection.ts` が `toolbarAvoid` に足して渡す。`worldRectToScreen(rect, view, origin)` でワールド座標 → `.board-area` の px。
- 置き直すのは、描き直し(履歴の変化・回転・移動)・`viewport.onChange`・バナーの出し入れのたび。部品の移動中・パン中(`gesture.moving()`)は `.concealed`、`.board-svg.panning` / `.powered`(測定の演出中)の間は CSS で `visibility: hidden`。テスター中は選択がないので出ない。
- `board/interaction.ts`: `InteractionOptions` に `toolbarAvoid?()`(重ねない要素。play は `[banner.el, corner]`)・`onHint(message | null, warn)`(「盤面をタップして置く」と置けなかった理由・回せない理由。1.6 秒で元に戻る。play は `.board-banner` に出す)。T38 で `panelHost`・`onEditingChange` はなくした。Esc は選択を外す(`clearSelection`)。
- **トレイは出したまま**(T38): 部品・配線を選んでいる間もトレイを出す。トレイの品物を押すと(`setArmed(key)`)、またはトレイからドラッグを始めると、部品・配線の選択を外して置く状態にする。`.tray-body` は `min-height: calc(2 * var(--tap) + var(--space-1))` で、375×812 で `.tray` は 123 px(どの面も同じ。プレイ中に変わらない)。
- 知らせ(支給の知らせ、3 秒)> 盤面の案内(`onHint`)> 盤面の警告(T116。`setAlert(message | null)`、赤。play がゲートの輪の `gateRingWarning` を評価のたびに渡す)> はじめの案内(`setCoach`)は `screens/boardBanner.ts` の `createBoardBanner(): BoardBanner { el; toast(text, ms); setHint(message | null, warn); setAlert(message | null); setCoach(message | null); destroy() }` が `.board-banner` に出す(半透明、`pointer-events: none`、warn で赤 `.warn`)。`.goal` は置き換えない(T28)。

### 8.10 テスター(T25 で実装、T41 でミニ波形を追加、T123 で刺したままに)

- `tester.ts`(純粋): `testerReading(evaluation, point)` → `{ final, min, max } | null`(GND に対する電圧。`evaluation.pointNodes` から節点を引き、`sim.voltages` の全ステップから求める。節点がない点・`issues` がある盤・評価なしは null)、`formatReading(r)`(変化の小さい点 = max − min ≤ 0.02 V または ≤ 2% × max(|max|, |min|) は「3.00 V」、それ以外は「最後 3.00 V(0.00〜4.32 V)」、null は「—」)、`formatDifference(a, b)`(「2 点の差 1.50 V」。最後の時刻の差の絶対値。どちらかが null なら「2 点の差 —」)、`testerSeries(evaluation, point, n = 60)` → `Float64Array | null`(その点の電圧を観測時間で n 点に間引いた列。最初と最後のステップを含む等間隔で、ステップが n 以下ならそのまま。`testerReading` と同じ条件で null)、`togglePin(pins, p)`(同じ点なら外す。立てて `MAX_PINS` = 2 を超えたら古いほうを消す)、`testerPoints(board, markers)`(ピンを立てられる点 = 接続点 + 配線の線分上のすべての格子点)。
- **刺したまま(T123)**: `tester.ts` の `testerState(on, pins)` → `TesterState` = `'off' | 'placing' | 'pinned'`(placing = ピンを立てる = テスターのボタンがオン、pinned = ボタンはオフでピンが残っている)。状態は `TesterPins { on; pins }`(初期値 `NO_PINS`)で持ち、`setPlacing(s, on)`(切ってもピンは残す)・`tapPin(s, p)`(placing のときだけ `togglePin`)・`clearPins(s)` で変える(純粋)。pinned の間は編集がふだんどおり(置く・選ぶ・動かす・配線・消す・交換・調整)。ピンと吹き出しは `pointer-events: none` で盤に描いたまま、描き直すたび(履歴の現在・移動中や調整中の仮の盤面)に `InteractionOptions.evaluate` で読み直し、吹き出しの位置も選び直す。ピンが消えるのは「ピンを外す」・placing で同じ点を押す・面を出る(実験室の盤の大きさの変更は面を開き直すので消える)だけ。セーブには入れない。
- **ブラックボックス(T106)**: `testerMode` の `pinAt` は箱の端子(つないでいなくても)にピンを立てられ、箱の中の点には立てない。`hiddenAt(world)`(`blackBoxMark.ts` の `boxHiddenAt`)が true の点をテスター中に押すと `BOX_HIDDEN`「中は見えません」を上端のバナーに出す(gesture.ts → `selection.flash`)。箱の見せ方は `ui/board/blackBoxMark.ts`: `renderBlackBox(box)`(`.blackbox` 灰色の角の丸い長方形と「?」。格子点から 0.35 マス外まで、配線・部品より下)・`renderBoxTerminals(box)`(`.blackbox-term` ● と番号、配線より上)・`boxFrame`・`withBoxContents(board, box)`・`outsideBox`。`renderBoard` の 8 番目の引数 `box`(既定 `stage?.blackBox`。想定解を見るは `stage.blackBox` を渡す)があれば、box- の部品・配線は描かず、浮いた端点・つながっていない端子・接続点は箱の中身を足した盤面で決めて箱の中のものは出さない。配線は箱の端子に吸い付く(`wirePlan` の点に端子を足す)。
- `board/labels.ts` の `placeCallout(board, markers, pin, width, taken, visible?, height = CALLOUT_H)`: 吹き出しの位置。右・左・上・下・斜め・ピンから離した位置の候補から、配線・端子・部品・マーカー・値の文字・先の吹き出し・表示範囲の外に最も重ならないものを選ぶ(離れたときはピンから引き出し線 `.tester-leader` を引く)。
- ミニ波形(T41。`board/testerMode.ts`): `isSteady` でない点の吹き出しは、文字の行(高さ 22)の下に幅 96・高さ 28 の折れ線 `.tester-spark`(`.tester-spark-line`、縦は その点の min〜max、0 V が範囲に入れば薄い基準線 `.tester-spark-zero`)を描き、吹き出しの高さは 56、幅は max(文字の幅, 116)。折れ線は `thumb.ts` の `thumbPath` / `thumbY` で作る。吹き出しの文字と同じくワールド座標で描くので、盤の拡大率に合わせて文字といっしょに拡大縮小する(文字との釣り合いは変わらない)。変化しない点・読めない点は文字だけ(高さ 22)。2 本目の吹き出しも同じ。
- 止めた時刻(T86): `tester.ts` の `voltageAt(evaluation, point, t)`(`sampleIndex` のステップの電圧)・`formatAtTime(v, t)`(「2.31 V (2.31 s)」)。再生の行が出ていて `paused` の間(`InteractionCtx.pausedAt` = その時刻)、吹き出しはその時刻の電圧と時刻を出し、変化する点のミニ波形には時刻の縦線 `.tester-spark-now` を引き、「2 点の差」もその時刻の値で出す。それ以外は今までどおり。吹き出しは `.cur-label`(電流の札)も避ける。`BoardInteraction.setPlayback(view)` を play.ts の `onPlayback` から呼ぶ(時刻が変わったらテスターがオンのとき描き直す)。
- `board/interaction.ts`: `setTester(on)`(ピンを立てる状態の入り切り。切ってもピンは残る)/ `isTester()`(placing か)/ `testerPins()`(ピンの数)/ `clearTesterPins()`(ピンと吹き出しを描くのは T27 から `board/testerMode.ts`。`TesterMode` に `state()`・`pinCount()`・`clear()`)。`InteractionOptions` に `evaluate(board)`(play.ts が、まだ評価していない盤面ならその場で評価して返す。同じ参照は再評価しない。ピンがあるときだけ呼ぶ)と `onTesterDiff(text | null)` を追加。ピンを立てる状態では、格子点のタップでピンを立てる(`.tester-pin`。赤い輪と吹き出し `.tester-callout`、2 本目の吹き出しは破線)。部品の本体のタップは、その部品の押した位置に近いほうの端子にピンを立てる(`TesterMode.pinOnPart`。T28)。ピンを立てる状態では選択しない(入れたときに選択を外す)。配線を引く・部品を動かすドラッグはせず、どこからのドラッグもパン。ピンを立てる状態でトレイの品物を押す・トレイからドラッグする(`setArmed`・`trayDrag`)と、ピンを残してオフにし `onToolChange()` を呼ぶ。ピンの数が変わったときも `onToolChange()`(ボタンの見た目を直す)。一時停止の時刻が変わったら、ピンがあれば描き直す。
- `play.ts`: `.board-tools` に「テスター」ボタン(`.board-tester`、`aria-pressed`、ピンを立てる間は `.on` で赤く強調。ピンを刺したままオフの間は `.has-pins` で右肩にピンの数 `data-pins` の印)と「ピンを外す」(`.tester-clear`、`aria-label`「テスターのピンを全部外す」、ピンがあるときだけ)。2 つは `screens/playBoardTools.ts` の `BoardToolButtons.testerGroup`(`.tester-group`)に入れ、「ピンを外す」は 375 px の行に入らないのでテスターの真上に浮かせる(出ている間は `.board-corner` の上に余白を取る)。再生の行を出している間は `testerGroup` ごと再生の行に移す(T83。`measureController`・`playbackController` の `tester` は `HTMLElement`。そこでオンにしても電流の流れは止めない。道具の行でオンにすると今までどおり止める = `attachBoardTools` の第 4 引数 `onTesterOn`)。「範囲」「消す」「＋ 測定点」を押すとピンを立てる状態は切れる(ピンは残る)。読みは今までどおり観測時間全体から。「2 点の差」と案内文はグラフの状態の行 `.graph-status` に出す(8.5 の `graphStatus`。手がかりがあればそちらが優先。ピンを立てる間は案内か差、刺したままの間は 2 本あるときの差だけ)。375×812 で `.graph-area` 246 px・`.board-area` 359〜377 px(目標文が 2 行か 1 行か)で、プレイ中は変わらない。クリアの判定には使わない。

### 8.11 上限の見せ方と想定解(T26 で実装済み)

- `placement.ts`: `availabilityReason(save, stage, board, key)` → `'ok' | 'stageLimit' | 'inventory'`(型 `AvailabilityReason`。T32 から品物のキー)。置けるなら ok、その種類を置いた数が面の上限に達していれば stageLimit、そうでなくその品物が足りなければ inventory。自由な面(T50)では電池だけが stageLimit になり、ほかは手持ちが尽きると inventory。
- `tray.ts`: T82 から、種類のボタンの右肩に「2/3」(盤上の数/上限)を出し、置けない種類には `REASON_LABEL`(「この面の上限」「手持ち不足」)を 1 語添えて薄くする(`.tray-reason`、`data-reason`)。置けない種類を押すと、手持ち不足なら「買う」、面の上限なら `.shake` で揺らす。
- `screens/shop.ts`: 画面の上に「買った素子はすべての面で使えます。練習の面では、置ける数に上限があります。」(`.shop-intro`。T50 で文言を変更)。手持ちの数は T33 からチップの「×N」と帯の「手持ち N」。
- `screens/result.ts`: `ResultOptions.onReference`(結果シートの「想定解を見る」)と、一覧用の `remainingStarsText(cleared, stars)`(「あと: 精度・コスト」。クリア済みで星が欠けている面だけ。それ以外は null)。`screens/stageSelect.ts` が星の下に `.stage-rest` で出す。
- **面の一覧(T30、T55 でワールドに分けた)**: `screens/stageSelect.ts` はスクロールする箱 `.stage-worlds` に、ワールド(`stages/worlds.ts` の `groupByWorld`)ごとの `section.stage-world` を並べる。見出し `h2.stage-world-head` は 番号・題・「面 1〜15」のような表示の番号の範囲(`displayNo` の最初〜最後。ワールド 1 なら 1〜15)・右端に `worldStarsText(worldStars(save, stages))` の「★ 12 / 15」(`.stage-world-stars`、全部取ると `.complete`)。その下の `.stage-grid`(幅 520 px 以下は 2 列、それより広いと `repeat(auto-fill, minmax(200px, 1fr))`。一覧の間だけ `#app:has(> .stage-select)` で幅の上限を 1100 px に広げる)に `button.stage-card` を並べる。1 枚に 番号・題名・目標波形のサムネイル `.stage-thumb`・星と「あと: …」・新登場の素子(`stage.debut` の種類を `symbolIcon` + 名前、`.stage-debut`)。クリア済みは `.cleared`(縁と番号が `--ok`)、鍵のかかった面は `.locked`(`disabled`。題名とサムネイルを薄く、鍵の印と `lockText(id)` の「面 N をクリアすると解放」(N は `displayNo`)(条件が 2 つなら「面 N か面 M をクリアすると解放」。T50。`unlockSources` から作る)`.stage-lock` を重ねる)。サムネイルは面ごとに 1 回作って複製する。
- `thumb.ts`: `stageThumb(stage): SVGSVGElement`(`.thumb`、viewBox 150×100 で伸縮)。`getTarget(stage).samples` を折れ線 `.thumb-line.probe-N`(2 本目は `--out-2` の破線)で描き、0 V の基準線 `.thumb-zero` だけを薄く出す。ripple の面は fromS 以降を `.thumb-judge` で薄く塗る。純粋なヘルパ `thumbRange(series)`(0 と全点を含む範囲)・`thumbY`・`thumbPath(series, range)`(`M x,y L …`)も export。
- `screens/reference.ts`: `showReference(host, { stage, board, onBack })`。`createReferenceSvg(stage)` が想定解(固定部品込み)を `renderBoard` で読み取り専用の svg に描き、viewBox は `contentBounds`。`costComparison` / `costVerdict` は「想定解 65 コイン / あなた 65 コイン」と一言。`play.ts` は結果シートから開き、「結果にもどる」で結果シートを開き直す。

### 8.12 部品カードと次の面の予告(T62 で実装済み)

- `partCards.ts`(純粋): `PART_CARDS: Record<PartType, PartCard>`(`{ lead, points[], demo? }`。`DemoSpec = { netlist, durationS, dt?, probe, caption }`)。波形は `demoSeries(demo, n)` が `simulate` でその場で解く(コンデンサ・インダクタ・ダイオード・ツェナーの 4 種と、T100 の PNP の上側のスイッチ、T101 の FET(N)の下側・FET(P)の上側のスイッチ、T116 の NAND・XOR(A 0.5 Hz・B 1 Hz の方形波を入れた出力。共通の一文「中は面 N・M で作った回路」は id 64・67 の表示の番号を `displayNo` で出す))。`debutCardType(granted, stageId)` は支給に `PART_DEBUT_STAGE` がこの面の種類があれば最初の 1 つ、`nextPreview(stageId)` は `{ id, no, title, newPart }`(次の面は `nextStageId`。`no` は表示の番号。最後の面は null)。
- `screens/partCard.ts`: `openPartCard(host, type): Sheet`(`.sheet.part-card`。見出しは記号 + 部品名、lead・箇条書き・デモの波形 `.card-demo`、その下に T122 のデータ)。
- **簡易データシート(T122)**: `partSpecs.ts`(純粋): `PART_SPECS: Partial<Record<PartType, PartSpec>>`(`{ rows: SpecRow[], curve?: SpecCurve, real? }`。値の文字は `sim/stamps.ts` と `BURN_LIMITS` の定数から作る。`ohmsText(ohms)`)。置ける種類と信号源・電流計のすべてにある。`screens/specView.ts`: `specView(spec): HTMLElement[]`(見出し「データ」・`.card-spec` の表・あれば `.card-curve`(`curveView(curve)`、300×120 の svg)・`.card-real`)。グラフの点はモデルの式の折れ点。
- 開く場所: 初登場の面に入ったとき(`play.ts`)、トレイの「? 説明」(`.tray-help`。`TrayContext.openCard(type)`)、動かせない固定部品の本体のタップ(`InteractionOptions.onFixedPartTap`。`board/fixedTap.ts` の `tapFixedPart`。固定部品は `hitPart(…, withFixed = true)` でだけ当たる)、動かせる固定部品のツールバーの「? 説明」(`InteractionOptions.onPartCard`。T88)。
- `ResultOptions.next`(`NextPreview | null`)があると、結果シートの「実は…」の下に 1 行「次は: 面 N『題名』」と、新しい部品があれば記号つきの「新しい部品: 名前」(`.result-next`)。1 行に収めて 375×812 で高さ 35% 以下。

### 8.14 実験室(T72 で実装済み)

- **問題を作る画面(T109)**: 回路のシートの「📝 問題にする」(`button[data-action=lab-make]`)で `ui/customDraftStore.ts` の `startDraft(settings, board)` を呼び、実験室を入り直す。`currentDraft()` が非 null の実験室では play.ts が `screens/customMaker.ts` の `mountCustomMaker` を重ねる(`.play.making`)。盤の上に `.maker-capture`(盤の操作を止め、タップした部品を `toggleRemoved` で外す・残すに切り替える。外す部品は `.maker-out` で薄く + ×)、盤の上端のバナー「プレイヤーに置かせる部品を押して選ぶ」、グラフとトレイは隠す。下(広い画面は右の列)の `.maker-overlay` のパネルに題・目標の文・作り方・同じ種類・合格の幅・判定の始まり・ヒント 3 行と「やめる / 試しに遊ぶ / 保存」。純粋ロジックは `stages/customDraft.ts`(`CustomDraft`・`newDraft`・`defaultRemoved`・`toggleRemoved`・`defaultGoal`・`probeLabels`・`stageFromDraft`・`CUSTOM_TITLE_MAX` 20・`CUSTOM_PREVIEW_ID` 999)。「試しに遊ぶ」は面を id 999 で `setDynamicStage` して遊ぶ(`saveBoardNow` は 999 を保存しない。クリアしても記録・コインなしで、結果シートのボタンは「問題を作る画面へ」。ヘッダーの「←」も `reenterLab` で作る状態の実験室へ)。「保存」は `addCustomStage`。下書きは画面の外(モジュール変数)にあり、セーブしない。
- **音で聞く(T99)**: グラフの見出し行(CSV の左)の「🔊」(`button[data-action=lab-sound]`、`aria-label="測定点 1 を音で聞く"`。`screens/labSoundButton.ts` の `createSoundButton(getMeasurement, toast)`: `{ el, sync(), stop() }`。測定したあとだけ出る)。押すと `ui/soundBuffer.ts` の純粋関数 `toSoundSamples(times, values, sampleRate, minSeconds = 1): Float32Array`(平均を引き最大の絶対値 0.8・実時間に線形補間で並べ直し・minSeconds までくり返し・最初と最後の 5 ms はランプ)の結果を `AudioContext` で音量 0.3 で鳴らし、鳴っている間は「■」で止められる。最初に押したとき 1 回だけバナーで説明を出す。測定点 1 だけ(選択はなし)。「CSV」と合わせて `screens/labHeadButtons.ts` の `createLabHeadButtons(getMeasurement, getName, toast, viewOptions): { el, sync(), syncView(), destroy() }` が play.ts に渡す(行数対策。T126 で「表示」ボタンも持つ)。
- **XY 表示(T98)**: 測定点が 2 つ以上のとき、見出し行の「グラフの種類」のボタン(T130 で XY のトグルから替わった。下の「スペクトル」)で「XY」を選ぶ。選んだとき `measureController` が `renderGraph` の代わりに `graphXy.ts` の `renderXyGraph(svg, input)`(同じ `GraphInput`)を呼び、横 = 1 つ目・縦 = 2 つ目の測定点の折れ線(`.g-out probe-0`)を描く(軸の名前は測定点の名前と単位。試しの線は同じ色の `.g-live` 点線。両方の範囲を合わせる)。点は時間で 1000 点に等間隔にとり、範囲と間引きは純粋な `ui/xyPath.ts` の `xyPath(x, y, maxPoints = 1000): { points, xRange, yRange }`(余白 5%・幅 0 は ±0.5)。返す `GraphGeometry` は `kind: 'xy'`・`paths[0]` = 時刻順の点の列(最初の再生の輝点もこの上を走る)。`graphCursor` は `kind === 'xy'` のとき時刻の線と札を出さず、`spotAt` で時刻 t の丸だけを出す。グラフをなぞる操作は無効(`timeAtX` が null)。
- **見本(T97)**: `stages/labSamples.ts` の `LAB_SAMPLES: { title, note, file: LabFile }[]`(10 個。15×13。測定点は `markerMoves`・`markerOff` で置く)。回路のシートの末尾「見本から開く」(`button[data-action=lab-sample]`)を押すと、T95 と同じ `importLabFile`(今の盤面を自動退避)で開いて入り直す。
- **回路のシート(T94)**: 「📁 回路」→ `openLabFiles`。詳しくは 10「名前を付けて保存」。**ファイル(T95)**: 同じシートの「ファイルに書き出す」(`<名前>.circuit.json`。`ui/download.ts` の `downloadText`・`safeFileName`)と「ファイルから読む」(`input[type=file]`)。読むと `game/labFile.ts` の `parseLabFile` で検証し、エラーは `.lab-error` に「読み込めません: 理由」と出して何も変えない。成功なら `importLabFile` で今の盤面を「(自動退避) 日時」で slots に退避し、ファイルの回路を(名前が重なれば「 (2)」を付けて)開いて入り直す。**CSV(T95)**: グラフの見出し行の「CSV」(`.graph-csv`、`screens/labCsvButton.ts` の `createCsvButton`。実験室だけ・測定したあとだけ。`MeasureController.last()` の最後の測定)→ `<名前>-wave.csv`(`ui/waveCsv.ts` の `waveCsv`)。

- **設定のシート(T92)**: ヘッダーの「⚙ 設定」(`data-action="lab-settings"`)→ `screens/labSettingsSheet.ts` の `openLabSettings(host, store)`(観測時間・盤の大きさのチップ。`choiceRow` は labMode.ts から export)。選ぶと `applyLabSettings(store, settings)`: 盤面を保存 → `saveLabSettings` → `gotoStageSelect` → `gotoStage(LAB_STAGE_ID)`(同じ画面のままでは作り直されないので、いったん一覧を挟んで play を作り直す。履歴は初期化、再生の行・試しの線は消える)。

- **盤の大きさ(T93)**: 設定のシートの「盤の大きさ」(小 15×13・中 21×15・大 27×19)。押すと `labSettingsSheet.ts` の `applyLabResize(store, current, to): string | null` が `stages/labResize.ts` の `resizeLabBoard(board, from, to): { board } | { error }`(純粋。下端をそろえて部品・配線・`markerMoves` を dy = to.rows − from.rows だけずらす。盤の外・レールの行に出る部品・配線・動かした OUT、動かしていない OUT の新しい位置(x = cols − 3)にある部品は error。最後に `validateBoard`)を呼ぶ。成功なら盤面と設定を保存して `gotoStage` で入り直す(履歴は初期化されるので、元に戻すで古い大きさの盤面には戻らない。T92 と同じ)。失敗なら理由をシートの `.lab-error` に出して何も変えない。動かしていない OUT は新しい大きさの位置に置き直され、旧位置にあった配線の端はつながらなくなる。

- 入口: 面の一覧の先頭(ワールドの見出しの上)の `section.stage-lab` > `button.stage-lab-card`「🔬 実験室」。`canPlayLab` でなければ `.locked` で `disabled`、「面 10 をクリアすると開く」。押すと `gotoStage(store, LAB_STAGE_ID)`。
- `state.ts`: `gotoStage` は実験室のとき `save.lab.board` を `migrateLabBoard(board, save.lab.source)` と `fitLabBoard` に通して復元し(手持ちには合わせない)、保存がなければ `labInitialBoard()` で始める。`saveBoardNow` は `stageId === LAB_STAGE_ID` なら `saveLabBoard`。`replaceBoard(store, board)` は履歴に積まず今の盤面を差し替える。`setLabSource` はなくした(T89)。
- `play.ts` は `stage.lab` で分ける: ヘッダーは「実験室」・「ヒント」(ほかの面と同じ)・コストの目安なし。信号源は盤の部品で、選ぶとツールバーに「設定」(`data-action="source"`。`InteractionOptions.onSourceSettings(partId)`)。`screens/sourceSheet.ts` の `openSourceSheet(host, store, partId)` が `screens/labMode.ts` の `openLabSource(host, current, onPick)`(波の形・大きさ・速さのシート。選ぶたびに `onPick`、`.lab-chip` の `aria-pressed`)をその部品の params で開き、選ぶたびに `setPartParams`。開いている間の変更は履歴 1 件にまとめる(最初の変更で `pushBoard`、あとは `replaceBoard`)。実験室のトレイ(T89): 種類は `labUnlockedTypes`(`trayTypes`)、値は候補のすべて(`trayItems`)・買うは出さない・置く値は最後に使った値か種類の既定の値(`defaultPlaceKey`)。置いたあと値のある部品は最初からすべての値の格子(`swapPopover` は `stage.lab` なら手持ちの段を出さない。電池は 1.5・3・5・9 V)。交換のチップは `SwapChoice` の `free`(値段なし、押すとそのまま交換)。ショップは実験室から来たとき盤の品物を売れなくしない(`sellableOf`)。`screens/playHistory.ts`(`attachHistoryButtons`)は元に戻す・やり直す・全消去(400 行対策で play.ts から分けた)。
- **単元の面の凡例(T177)**: `stage.lesson` で測定点が 2 つ以上のグラフは、凡例を `graphLessonLegend.ts` で描く(線の名前の札 `g-label` は出さない)。線種の見本(`styleSamples`: 目標・許容幅・出力・試し。色のない線 `.g-sample-*`)と、測定点の項目(`g.g-legend-item` ボタン。実験室と同じ `.off`・`aria-pressed`)を、入りきらなければ次の行へ折り返す。並べ方は DOM に触れない `layoutLegend`・`lessonLegendLayout`(全部の行の左端は試しのトグルの右にそろえる)、行数は `legendTop(rows)` で枠の上の余白に反映する。出し隠しの状態は play.ts の `viewScope`(実験室は `labScope`、単元の面は `createLabScope` を流用。盤を開いている間だけ・セーブしない)を `labView`・`onToggleProbe` で渡す。`graph.ts` の `hide(p)` は、隠した測定点の目標・帯・出力・試し・`paths`・縦軸の範囲を除く(右の軸の測定点を全部隠すと右の軸も出さない)。表示だけで判定には効かない。標準の凡例の組み立ては `graphLegend.ts` の `standardLegendItems`(graph.ts から切り出し)。
- **実験室の電流のグラフ(T184)**: `ui/graphProbes.ts`(純粋)の `graphProbes({ stage, measured, live, view, toggles }): { out; live; mixed; unit(side) }`。`out`・`live` は線の並び(出力・試し)ごとの `ProbeSet { desc: { kind; label }[]; hidden(p); side(p); current(p) }`。パズルの面・単元の面は `stage.probes` から、実験室・ブラックボックス(`measuresOnly`)は測った評価の `probes`/`probeLabels` から(実験室は電圧 → 電流計)。`renderGraph` はこれで軸(電流は右の mA)と出し隠しを決める。右の軸は右の測定点を 1 つでも出しているときだけ、色は出している右の 1 本目。右の余白(32 px)と凡例の右端(枠の右端)は、実験室ではいつも取る(電流を出し隠ししても電流計を足しても枠の幅・凡例の折り返しが変わらない)。単元の面は今までどおり混ぜた面ならいつも。右の軸を出すときは `graphAxes.ts` の `alignZeroAxes(left, right, leftFixed)` で 0 mA を 0 V の高さにそろえる(範囲は広げるだけ。0 の高さの候補 = 左の 0・右の 0・真ん中のうち、広げる割合の合計が小さいもの。左を固定(`V/div`・判定区間の拡大)しているときは右だけを合わせ、左の 0 が枠の外なら合わせない。目盛りは付け直し、範囲に入った「切った」札は外す)。実験室の `V/div`・水平カーソル・`labBaseRange` は左の V の軸だけ。`LabGraphView.hiddenCurrents: readonly string[]`(隠している電流計の名前。既定は空 = 電流計を置いたら最初から出す)・`isProbeHidden(view, p, current?)`(current があれば名前で、なければ番号の `hidden`)・`toggleCurrent(view, name)`。`LabScope.toggle(p, current?)`・`GraphInput.onToggleProbe(p, current?)`・`MeasureControllerOptions.onToggleProbe(p, current?)`(実験室の電流だけ名前を渡す)。`measureController` の `labViewKey` に `hiddenCurrents` を入れた。凡例は `graphLegend.ts` の `placeLegend(items, x0, width, left, reserve, wrap?): { cells; rows; compact }`(実験室は wrap: 短い表記でも 1 行に入らなければ折り返し、`legendTop(rows)` で枠の上を広げる)・`appendLegend(…, toggle?, layout?)`・`textWidth`(`graphLessonLegend.ts` から移して再 export)。`probeLegendItem` の幅は 1 字 8 px か日本語の字の幅の大きい方。5 本目の色 `probe-4` / `--out-5`(赤紫の破線)。
- **グラフの表示の状態(T125・T126)**: `ui/labView.ts` の `LabGraphView { hidden; hiddenCurrents; time; volt; cursors; mode; freqAxis; vAxis }`・`DEFAULT_LAB_VIEW`・`toggleHidden(view, p)`・`isHidden`・`visibleItems(items, view)`(純粋)。持ち主は `screens/labScope.ts` の `createLabScope(onChange, durationS): { get, set, toggle, follow(t) }`(play.ts が実験室のときだけ作り、`MeasureControllerOptions.labView`・`onToggleProbe` に渡す。型は `screens/measureTypes.ts` に移した。`set` は同じ view なら何もしない)。観測時間を変えると画面ごと作り直すので、表示の状態はすべて初期値に戻る(盤の編集では保つ)。`GraphInput.labView`・`onToggleProbe` が来ると、hidden の測定点は線(出力・試し)・縦軸の範囲・ラベル・時刻の丸を出さない(`paths[p]` は空)。凡例の項目は `g.g-legend-item[role=button][aria-pressed]`(押す範囲 24 px 以上。`graphLegend.ts` の `LegendToggle`)で、押す・Enter・Space で切り替え、`pointerdown` は止めて graphScrub を始めない。隠した項目は `.off`(薄く・取り消し線)。XY には凡例なし。 **水平カーソル(T127)**: `LabGraphView.cursors`(0〜2 本、電圧 [V])。`labView.ts` の `cycleCursors(view, range)`(0→1→2→0 本。A = lo+0.75 幅、B = lo+0.25 幅)・`moveCursor(view, i, v)`・`cursorReadout(cursors)`(「A 2.50 V B −1.20 V ΔV 3.70 V」)・`voltToY`/`yToVolt`(縦の写像)。`GraphGeometry.yAt(v)`・`vAt(y)` が最後に描いた縦軸の写像(XY は目安だけ)。層は `graphHCursor.ts` の `createGraphHCursor(svg, { onMove }): { show(geometry, values); hide() }`(`g.g-hcursor-layer` の中に `.g-hcursor` の破線・`.g-hcursor-handle`(22×18、`role=slider`・`tabindex=0`、↑↓ で範囲の 1/100)・`.g-hcursor-hit`(44×44 の透明な rect。pointerdown を止めてなぞる操作を始めない)・左上に `.g-hcursor-readout`。範囲の外の電圧は線を描かず取っ手を端に寄せて ▲▼)。ドラッグ中は要素を作り直さず位置だけ動かす(`LabScope.moveCursor`→`MeasureControllerOptions.onMoveCursor`。描き直しの key に入れるのは本数だけ)。measureController の `draw` が描くたびに付け直す。XY の間は出さない(状態は残る)。ボタンは見出し行の `.graph-hcursor-btn`(`labHeadButtons.ts`、`aria-label`「水平カーソル(n 本)」)。CSS は `styles/labCursor.css`。
  - **拡大(T126)**: 純粋な `labView.ts` の `TIME_DIVS`(1-2-5、10 µs〜5 s)・`VOLT_DIVS`(1 mV〜5 V)・`TIME_GRID` 10・`VOLT_GRID` 8・`selectableTimeDivs(durationS)`(10 × div < 観測時間)・`timeWindow(view, durationS): { t0; t1 }`(center ± 5·div を 0〜観測時間に収める。graphRange の同名関数とは別物で、graph.ts は `labTimeWindow` として import)・`zoomTime(view, dir, durationS, at)`(中心は at)・`panTime(view, dir, durationS)`(幅の半分)・`followTime(view, t, durationS)`(窓の外なら t を中心に)・`zoomVolt(view, dir, autoSpan)`・`voltRange(view, values, auto)`・`formatDiv(div, 's' | 'V')`(0.1 V 未満は mV)。描画: 拡大中は `traceSeries` を窓 t0〜t1 で取り(列の数は枠の幅)、目盛りは `graphGrid.ts` の `appendGrid`(graph.ts から分けた。拡大中は 10 目盛りの縦の破線の格子と両端・中央の時刻 `zoomTimeLabel`、V/div 固定のときは 8 目盛りの横の破線の格子で文字は 1 本おき、範囲の外の値は `.g-clip` の札)。演出の予約(`trace: 'reserve'`)は全体のまま。`GraphGeometry.win`(横軸の範囲)・`yRange`(縦軸の範囲。電圧の拡大を自動から始めるときの autoSpan)を返し、`MeasureController.geometry()` が直前のものを返す。`playbackController.timeAtX` は `win` に収める(なぞる操作は窓の中だけ)。時刻の線は窓の外なら出さない(graphCursor の `inside`)。再生の時刻が窓の外に出たら(`playing`・`paused` のときだけ。1 回目の終わりの `ended` では動かさない)play.ts の `onPlayback` が `labScope.follow(t)` でページ送りする。操作は `screens/labViewControls.ts` の `createLabViewControls(opts): { el, sync(), destroy() }`: 見出し行の「表示」`button.graph-view-btn[data-action=lab-view][aria-expanded]` → `openPopover`(host は `.screen.play`(`position: relative`)、アンカーはグラフの区画。グラフと再生の行の中の pointerdown では閉じない)に「時間」[−] 表記 [＋] [◀][▶](XY の間は押せない。[＋] の中心は再生の時刻、なければ窓の中心)・「電圧」[−] 表記 [＋]・「全体に戻す」。グラフ本体の `wheel`(`passive: false`、deltaY を 60 ためて 1 段、ポインタの時刻を中心に。XY・ctrl+ホイールは無視)。
- グラフ(`graph.ts`): `stage.lab` では目標・帯・判定区間・「目標」の凡例を描かず、縦軸の基準は `labBaseRange(board)`(信号源の振れと 9 V)。出力・試しの線は列ごとの最小・最大の帯(T124。8.5)。注意 `labCoarseNote` は measureController が `GraphInput.note` に渡す。見出し行は `labParts.ts` の `labHeadParts`(測定点ごとに「OUT1 −4.24〜4.59 V」。ショートは「ショート」)。**測定点の足す・消す(T90)**: 測定点は最大 3 つ(OUT1〜OUT3)・最小 1 つ。名前は `Evaluation.probeLabels`(消した測定点を除く)、線の色・線種は残っている測定点の並びの順(`probe-0`〜`probe-2`。3 本目は `--out-3`(base.css。明るい #6741d9・暗い #b197fc)の一点鎖線 `9 3 2 3`。`g-out`・`g-live`・`g-out-hot`・`g-spot`・`g-spot-halo`・`g-cursor-dot`・`g-label`)。凡例は実験室では測定点ごとに 1 項目(`graphLegend.ts` の `probeLegendItem`・`appendLegend`。`graph.ts` から切り出した)。操作は `board/probeEdit.ts` の `createProbeEdit(ctx, flash)`(`InteractionCtx.probeArmed`・`selectedMarker`): 盤の道具の行(`.board-tools.lab-tools` の最上段)の「＋ 測定点」(`.board-probe`、`aria-pressed`・足せないときは `disabled`。`interaction.setProbeArmed`・`isProbeArmed`・`canAddProbe`)を押すと「置く」状態(バナー「盤面をタップして置く」)になり、盤のタップで `markerAddCheck`(履歴 1 件。置けなければ理由を flash)。測定点のタグのタップで選び(`.marker-sel` の輪)、そばのツールバー(`createPartToolbar` の別の 1 つ。`ToolbarTarget` の `kind: 'marker'`)に「削除」だけ(最後の 1 つは `disabled` で「測定点は 1 つ以上必要です」)。Delete・Backspace でも消せる、Esc で外す。タグのドラッグで動かす(T88。実験室の OUT は 3 つとも動かせる)。`measureTrend`・`measureHints` は実験室では null、`measureController` は実験室では合格にしない(`onPass` なし・結果シート・星・コインなし)。

### 8.13 はじめの案内(T63 で実装済み)

- `coach.ts`(純粋): `coachStep(stage, board, markers, ran = false): 'place' | 'wire' | 'run' | null`(`stage.coach` のない面・出力済みは null。電池が盤になければ place、`boardToNetlist` の節点で + が OUT・− が GND につながっていなければ wire、つながれば run)、`coachWire(stage, board, markers): { from, to } | null`(+ が OUT へ、つながったら − が GND レールへの線。電池の向きに関わらず + の端子から)、`coachPlan(board, wire)`(部品の本体を通らない向きの `planWire`)。
- `screens/coachController.ts`: `createCoach(opts, enabled): { update(state?) }`。`enabled` は面 1 をクリアしていないとき。バナーの `setCoach`(知らせ・盤面の案内より弱い)、`.graph-run.coach`(run のとき光る)、盤の svg 末尾の `.coach-layer`(wire のとき点線・矢印・`.coach-finger`(SMIL の `animateMotion` で 1.4 秒くり返し。reduced-motion では動かさず始点に置く)。部品を選んでいる間・配線中・測定の演出中は外す。同じ線の層は使い回す)。
- `InteractionOptions.onRendered({ armed, wiring })`(描き終えるたびに案内を更新)、`MeasureControllerOptions.onChange()`(「出力」を押したとき)、`MeasureController.hasRun()`(この画面で一度でも出力したか。再入場すると忘れる)。

### 8.15 学ぶ(T142〜T145 で実装済み)

- 状態(`state.ts`): `ScreenId` に `'learn'`。`AppState.learn: LearnState | null`(`{ lessonId: string | null; card; done: number[] }`。`lessonId` が null なら一覧、`card === cards.length` ならまとめ)。`gotoLearn(store, lessonId = null)`(`play` を捨てて最初のカードから)・`setLearnCard`・`markCardDone`(重ならない)・`finishLesson(store): number`(`applyLearned` で記録して増えたコインを返す。2 回目からは 0)。`gotoStageSelect` は `learn` を null にする。
- `app.ts`: `screenKey` は `learn:<lessonId ?? 'list'>`(カードの移動では作り直さない)、`mountFor` は `mountLearn`。
- `screens/homeTabs.ts`: `homeTabs(store, 'puzzle' | 'learn')` → `nav.home-tabs`(高さ 44 px、押されている方に `aria-current="page"`)。面の一覧と学ぶの一覧のヘッダーの下に置く。
- `screens/learn.ts`: `mountLearn`(一覧 `.learn-list` > `section.learn-chapter` > `button.learn-lesson`(修了で `.learned`・`.learn-check`))。`screens/learnLesson.ts`: `mountLesson`(ヘッダー・`.learn-progress`・`.learn-body`・`.learn-nav`。まとめは `.learn-summary`。「これで解ける」の面は `button.learn-stage`(解放前は `.locked` で押せない))。`screens/learnCards.ts`: `renderCard(card, { done, onDone })`(text・choice・number・tweak。build は「(このカードは準備中)」で、T144 が置き換える。figure は text・choice・number の先頭に出す)。`screens/learnModel.ts`: 純粋な小関数(`counterText`・`progressRatio`・`canAdvance`・`answerText`・`chapterCountText`)。
- T143: `ui/staticBoard.ts` の `staticBoardSvg(stage, board, label)`(操作できない図。`createReferenceSvg` もこれを使い `reference-svg` クラスを足す)。`screens/learnFigure.ts` の `figureEl(figure)`(`.learn-figure`。`fixed` は `withStageFixtures(stage, EMPTY_BOARD)`、`reference` は想定解)。`screens/learnTweak.ts` の `tweak(card, ctx)`(`.learn-tweak-options` > `.learn-tweak-option[aria-pressed]`、`.learn-readings`(`.hot`・`.burned`)・`.learn-heat` の札(選んだ部品だけでなく盤のどの部品でも熱い・焼けたを出す。T163)。選択肢ごとに盤・読み値をメモ化。2 つ試すと済み)。`screens/learnTweakModel.ts`: 純粋な `tweakDone`・`heatBadge`・`readingLine`。
- T144(「組む」と単元の面): `state.ts` の `gotoLessonStage(store, stageId)`(`setDynamicStage(getLessonStage(id))` → `gotoStage`。`gotoStage` は `learn` を引き継ぐので単元の状態が残る)・`returnToLesson(store, solved)`(`screen: 'learn'`・`play: null`、solved なら `learn.card` を `done` に足す。`learn` が null なら `gotoLearn(store)`)。`saveBoardNow` は単元の面(`isLessonStageId`)を保存しない。`screens/learnBuild.ts` の `build(card, ctx)`(問い・固定部品だけの図・`button.learn-build`「盤で組む」。済みなら `.learn-build-done` に「できた!」と `button.learn-build-again`「もう一度組む」)。`CardContext.onBuild(stageId)` を `learnLesson.ts` が `gotoLessonStage` につなぐ。
- T178(単元の盤の合格の帯): 単元の面に合格(測定・箱の「答える」)しても結果シートは出さない。`screens/lessonPassBanner.ts` の `completeLessonPass(store, show)`(今のカードを `markCardDone` で済みにして帯を出す)・`showLessonPassBanner({ stage, screen, onReference, onReturn })`(`.goal` の直後に `.lesson-pass`(`role=status`)を 1 つだけ挿す。「✓ できた!」「これは『circuitName』です」・「想定解を見る」(`showReference` の `backLabel: '盤にもどる'`)・「単元にもどる」)。帯は盤を開いている間残る。`createClearHandler`(`playPass.ts`)の `lesson` 分岐から呼ぶ。
- 遊ぶ画面の単元の面(`stage.lesson`)の違い: ヘッダーの題は「練習: <title>」、戻るは `aria-label="単元へ戻る"` で `returnToLesson(store, false)`、コインは押せない表示(ショップへ行かない)。合格の記録は `screens/playPassModel.ts` の純粋な `recordClear(save, stage, stars, measured)`(試し・単元の面は記録しない、自作は星だけ、ほかは `applyClear`)。結果シートは「次へ」が「単元にもどる」(`returnToLesson(store, true)`)、次の面の予告・締めの一言・コインの行・「ショップへ」は出さない(`ResultOptions.onShop` は省略可。省くとボタンなし)。「想定解を見る」は出す。トレイは `isInventoryFree` で `allowedValues` と上限だけ(手持ち不足・買う導線は出ない)。ヒントは面の `hints`。
- T145(パズルからのつなぎ): `stageSelect.ts` の `learnButton(chapterId, title, store)`(`chaptersForWorld(world.id)` がある見出しに `button.stage-world-learn`、`aria-label`「第 N 章 題 を学ぶ」。`gotoLearn(store)` のあと `#learn-chapter-N`(一覧の章の `section` の id)へ `scrollIntoView`)。`screens/hintLessons.ts` の `hintLessons(store, stageId, beforeLeave)`(`lessonsForStage` があり単元の面でなければ `.hint-lessons` に `button.hint-lesson`「1-3 題」(修了で ✓)。押すと `beforeLeave`(play.ts が `saveBoardNow`)→ `gotoLearn(store, id)`)。play.ts のヒントのシートが `hintBody` の下に足す。
- T153(章を畳む): `learn/progress.ts` の `currentChapterId(chapters, save)`・`worldLearnTarget(chapters, save)`。`screens/learn.ts` の章の見出しは `button.learn-chapter-toggle`(`aria-expanded`/`aria-controls`、単元の行は `div.learn-chapter-body`、`hidden` で隠す)。開いている章はモジュール変数(セーブに入れない。最初は `currentChapterId` の章だけ)。`openChapter(store, id)` で開いておけて、`learnButton` が呼ぶ。ワールドの見出しの「学ぶ」は 1 つで、送り先は `worldLearnTarget`。
- T146(書式と新しい形式): `src/learn/` に `illust.ts`(`illustNames()`・`illustSvg(name)`。`import.meta.glob` の `?raw`)・`figure.ts`(`figureBoard(stage, fig)`・`editParts`)・`richText.ts`(`parseInline`・`hasPairedEmphasis`)・`validate.ts`(検証の道具と文・図の検証)。`screens/learnText.ts` の `inline(text): Node[]`(強調は `strong.learn-em`)と `blockEl(block)`(`p`・`div.learn-formula`(`.learn-formula-caption`・`.learn-formula-text`)・`div.learn-point`・`div.learn-warn`(札 `.learn-tag`))。各カードの先頭は `h2.learn-card-title`。`figureEl` は circuit のみ描く(T148 で levels・illust)。
- T147(回路の図に数値・色・流れ・吹き出し): `src/learn/figure.ts` に `figureNeedsEvaluation(fig)`(readings・currents・potential・flow のどれか)・`figureEvaluation(stage, fig)`(`figureBoard` を `evaluateBoard`。図ごとに WeakMap でメモ化)・`figureReadings(stage, board, evaluation): FigureReading[]`(`{ label; text; anchor: { part } | { marker } }`。面の probes の最後の時刻の値。札の文字は `${label} ${text}` =「電流 9.00 mA」)。`currentText`・`voltageText` は figure.ts へ移し tweak.ts から再 export、`tweakReadings` も `figureReadings` を使う。`ui/learnCircuit.ts` の `circuitFigureEl(fig): HTMLElement`(`figure.learn-figure.learn-circuit` に SVG・置けなかった札の行 `.fig-rest`(`.fig-rest-callout`・`.fig-rest-reading`)・凡例 `.fig-legend`(potential のとき)・`figcaption.learn-figure-caption`)と `lessonBoardSvg(stage, board, label?) → { svg; content; font }`(「動かす」カードも使う。`staticBoardSvg` に `.fig-svg`、`contentBounds(…, 0.6, 4)` の小さめの範囲、`--fig-font`・`--fig-ratio`)。`learnFigure.ts` の circuit はこれを呼ぶ。数値を重ねる図で issues があれば Error。重ね: `potential` は `createPotentialLayer` を最後の時刻で、`flow` は `createFlowLayer`(svg が DOM につながってから動かし、外れたら次のフレームで `destroy`。reduced-motion は止まった矢印だけで見張らない)、`highlight` は部品の記号の写し `.fig-hl`(部品の直前、`--accent` の太い半透明の線)、札 `.fig-reading`・吹き出し `.fig-callout`(どちらも `rect.fig-box`・`text.fig-text`・引き出し線 `.fig-leader`。吹き出しは付け先に `.fig-pin`)、電流の札は `labelPaths` の道ごとに遊ぶ画面と同じ `.cur-label`(矢印・値)を自前で置く(`createCurrentLabels` は値の文字を 13 px として避けるので使わない)。純粋な置き場所は `ui/learnCircuitPlace.ts`: `placeNotes(board, markers, notes, visible, bounds, font, taken?) → { placed; rest }`(吹き出し → 札 → 電流の札の順。`placeCalloutScored` に、部品の記号 `bodyRect`・大きくした値の文字 `scaledLabelRects`・大きくした印 `scaledMarkerRect` を足して避ける。ピンをずらした候補も試し、引き出し線が配線・部品を横切る候補は後回し `leaderCrosses`)、`figureFont(view, box?)`(スマホ幅 325×300 px で 12.5 px 以上に見える 16〜22。T180 で `learnFigFont.ts` へ移し、広い図は 9.5 px に届くまで 22 を超える)、`figureViewBox`・`anchorPin`・`noteWidth`・`markerScale`。CSS は `styles/learnCircuit.css`(`index.css` の最後)。図の SVG の幅は `min(100%, 300px × --fig-ratio)`(PC は 360 px)で中央。
- T182(高さの図の素子): `LevelsFigure.parts?: (LevelPart | '')[]`(`LevelPart` = battery・resistor・diode・led・zener・box。`validate` が個数と名前を検証)。`learn/levelsParts.ts` の `placePart(type, x, y1, y2): PlacedPart | null`(縦の線の真ん中、倍率 0.7〜0.5、入らなければ null。高い側が上: 電池・ダイオード・LED は a が上 = rot 90、ツェナーは b が上 = 270)。`LevelLink.part` があれば `textX` は記号の幅のぶん外へずれ、折り返しの空きも減る。`levelsLabel` は間の素子の名前も読む。描くのは `ui/learnLevelsParts.ts` の `linkEls(link)`(素子ありは `.lv-wire` の実線 2 本 + `symbolShapes` の記号をリードを切って、なしは点線 `.lv-link`)。
- T148(高さの図と挿し絵): `ui/learnIllust.ts` の `illustFigureEl(fig)`(`figure.learn-figure.learn-illust` > `div.learn-illust-art`(幅いっぱい・最大 480 px)> `illustSvg` の SVG に `role="img"`・`aria-label`=alt、`figcaption.learn-figure-caption`)。挿し絵の色クラス `il-f-*`・`il-s-*` は `styles/learnIllust.css`(セレクタは `.learn-illust .il-…`)、`--il-water`・`--il-flow`・`--il-burnt` は `base.css`。高さの図の配置は純粋な `learn/levels.ts`: `levelsLayout(fig): LevelsLayout`(viewBox 320×220、`floorY`=184、`steps: LevelStep[]`(踏み面 `x0`〜`x1`・`y`・`label`・`value`「9 V」/「?」・`fraction`)、`links: LevelLink[]`(列の境目の点線と `arrow` 'down'/'up'/'flat'・`lines`・`textX`・`textY`・`anchor`))・`levelsLabel(fig)`(読み上げ)・`formatLevel`・`wrapEm`。steps の文字は、下がる = 点線の右、上がる = 左、同じ高さ = 段の値の上の真ん中に置き、置き場所の空き(全角 3 文字以上)を超えたときだけ折る(仕様の「全角 8 文字」は固定にしていない。段の値にぶつからないため)。描くのは `ui/learnLevels.ts` の `levelsFigureEl(fig)`(`figure.learn-figure.learn-levels` > `svg.levels-svg`。段は `potentialColor(fraction)` の太さ 6 の線)。`figcaption.learn-figure-caption` は 3 種類の図で 13 px・`--text-dim`・中央。`screens/learnFigure.ts` の `figureEl` が 3 種類すべてを出す(選択肢の図は T149)。
- T149(選択肢の図): `screens/learnCards.ts` の `hasOptionFigures(card)`(全部の選択肢に図があるか。タイルにするかの判定)。タイルのときは `div.learn-choices.learn-choice-tiles`(2 列。PC は `auto-fit minmax(240px, 1fr)`)の中に `button.learn-choice.has-figure`(`span.learn-choice-fig` に `figureEl(opt.figure)`・`span.learn-choice-label` 18 px 太字)を並べ、理由 `p.learn-why`(`role=status`)は並びの下に 1 つだけ出す(押したものの文)。図の高さはスマホ 160 px・PC 200 px まで(仕様は 160 px だが、PC は小さい文字が読めないので 200 px)。選択肢の図に `flow` は持たせない前提(動かさない)。図の大きさの上限: 回路の図は `circuitFigureEl` が文字を画面で 20 px までにする `max-width`(`MAX_SHOWN_PX`)、高さの図は描いた幅の 1.3 倍まで(`learnLevels.ts` の `MAX_ZOOM`)。回路の図の表示範囲は、接地記号の上の「GND」の文字も含める。吹き出しは、範囲の中で引き出し線が配線を横切らない場所がなければ、範囲を左右に 150 px 広げて探し直す(`learnCircuitPlace.ts` の `WIDE_EXTRA_X`)。
- T181(回路記号の図): `types.ts` の `SymbolFigure { kind: 'symbol'; items: SymbolItem[] /* 1〜4 */; caption? }`・`SymbolItem { part? | ground? | alt?(ちょうど 1 つ); label; wave?; closed?; pins? }`。検証は `learn/validateSymbol.ts`(`symbolFigure`)。描画は `ui/learnSymbol.ts`(`symbolFigureEl`。盤と同じ `symbolShapes` + 四角の抵抗・四角のゲート・接地記号)、配置の純粋な所は `ui/learnSymbolLayout.ts`(`pinLabels`・`tileBox`・`symbolScale`・`symbolFont`。端子の名前は左右か上に置き、名前どうし・本体と重ならない)。CSS は `styles/learnSymbol.css`。
- T172(第 10 章の仕組み): `types.ts` の `TableData { head; rows; inputs?; hl?; caption? }`(`LessonBlock` の `{ kind: 'table' }` と `LessonFigure` の `TableFigure`)。検証は `learn/validateTable.ts` の `tableOf`・`tableData`(ブロックと図で共通)。描画は `ui/learnTable.ts` の `tableEl(t)`(`table.learn-table`。'1' は `td.bit-1`・'0' は `td.bit-0`、inputs の列の右に `.learn-table-split`、hl の行に `tr.hl`)・`tableFigureEl`(`figure.learn-figure.learn-table-fig`)・`tableBlockEl`(本文。caption は下に小さく)。CSS は `styles/learnTable.css`。`CircuitFigure.atS?`(0〜durationS。`readings`・`currents`・`potential`・`flow` と一緒にだけ)は `figureReadings(stage, board, evaluation, atS?)` が `nearestStepIndex` のステップの値で読み、`learnCircuit.ts` は `t = fig.atS ?? tEnd` を電位の色・流れ・電流の札に渡す。`WaveFigure.probes` は面の測定点か印(`markers`)の label(両方にあれば測定点)。`wave.ts` の `lineOf` が印なら `ev.pointNodes` の節点の電圧を `kind: 'voltage'` の線にする。
- CSS: `styles/learn.css`(`index.css` の最後)。正誤は `.right`・`.wrong`(`--ok`・`--danger`)。単元の画面は `#app` を 720 px まで、カードは 640 px まで。

## 9. 開発コマンド

| コマンド | 内容 |
| --- | --- |
| `npm run dev` | 開発サーバ(http://localhost:5173) |
| `npm run build` | 本番ビルド(`dist/`)。型チェックも行う |
| `npm run preview` | `dist/` をローカルで確認する(http://localhost:4173) |
| `npm test` | Vitest を 1 回実行 |
| `npm run check` | 型チェック + テスト。**各チケットの完了条件** |

## 10. 決定事項の記録

設計書に書かれておらず、計画段階で決めたこと。

- 面 6 のスイッチは t = 0.5 s で閉じる(設計書に時刻の記載がないため。目標は t = 1.5 s で約 3.16 V)。
- 面 3 の電流は、盤面に固定した電流計で測る。
- ショートした回路はクリアにしない。
- 電流の向きの見せ方はフェーズ 3.8(T65・T66。実装済み。8.5)。音はフェーズ 4(公開)で扱い、このMVP計画には含めない。

### 遊び心地の改善(フェーズ 3.5、T19〜T26)

初期版のプレイテスト(2026-11-24)を受けて決めたこと。各チケットが実装したら、上の各節も書き換える。

- **盤の大きさ**: 全面 13×13。既存のステージデータの座標は x + 3、y + 2 ずらす。表示の初期位置と「回路に合わせる」は、盤全体ではなく回路の範囲に合わせる(T19。実装済み)。
- **セーブ**: SaveData を version 2 にする。version 1 は読み込めるが、座標が合わない `lastBoard` は捨てる。保存キーは変えない(T19)。
- **パン**: 何もない所からの 1 本指・マウスのドラッグはパン。ctrl なしのホイールもパン(T19)。
- **回転**: 部品の中心(rot 0 のオフセット (1,0))を軸に回す。外に出る・重なるときは近くへずらして回す(T20。実装済み)。
- **重なり**: 部品の本体の点(`PartDef.body`)は、他の部品の本体・端子・配線と重ねられない。端子どうしの重なりは接続として許し、●を描く(T20。実装済み)。
- **配線**: 縦横の線分で、空いた格子点にも端点を置ける。配線は線分上の**すべての格子点**で、その点の端子・マーカー・他の配線の端点とつながる。途中どうしの交差はつながらない。`Wire` の形は変えない(T22。実装済み)。
- **クリアの流れ**: 回路が目標を満たした瞬間ではなく、プレイヤーが「出力」ボタンを押して測定した結果でクリアにする。測定前のグラフに出力の線は出さない(T67 で、いまの回路の薄い点線だけ出すことにした。出力の実線・誤差・クリアは「出力」を押したときだけ)。測定後に盤を変えたら、前回の線を薄く残す(T23。実装済み)。
- **手がかり**: 外れた測定には「平均 1.5 V 高い」「変化が遅い」「リップルが上限の 1.4 倍」のような向きの分かる文を最大 2 行、誤差が許容の 2 倍以内なら「おしい!」を出す(T24。実装済み)。
- **テスター**: 盤上の点をタップして、GND に対する電圧をその場で見られる。クリアの判定には使わない(T25。実装済み。8.10)。
- **面の上限**: 今のまま残す(上限を緩める案は採らない)。代わりに、トレイで「この面の上限」と「手持ち不足」を区別して見せる(T26。実装済み。8.11)。

### 第 2 回の改善(フェーズ 3.6、T27〜T36)

2026-11-25 のプレイテストを受けて決めたこと。各チケットが実装したら、上の各節も書き換える。

- **ファイルの大きさ**: `styles.css` と `interaction.ts` を 400 行以内に分ける。振る舞いは変えない(T27)。
- **高さを変えない**: プレイ中に `.graph-area` と `.board-area` の高さが変わらないようにする。手がかり・テスターの差は 1 行の `.graph-status` に入れ、あふれた分は重ねて出す。知らせは目標文を置き換えず盤の上端のバナーに出す。表示の初期位置と「回路に合わせる」は右下のボタン群を避ける(T28。実装済み。8.1・8.5・8.9・8.10)。
- **GND レール**: 盤の最下段の行全体を GND にする(`StageDef.ground: { y }`)。markers に GND は書かない。`stageMarkers(stage)` が GND をレールの各点のマーカー(`rail: true`)に展開し、markers を受け取る関数にはこれを渡す。部品の本体はレールに置けない。OUT は盤の右寄りに置く。座標が変わるので SaveData を version 3 にして `lastBoard` を捨てる(T29。実装済み。5.2・5.4・6・7・8.2)。
- **ステージ選択**: 目標波形のサムネイル付きのカードをグリッドに並べる。鍵のかかった面も薄く見せる。書き出し・読み込みは設定のシートへ(T30)。
- **値ごとの手持ち**: 手持ちは品物のキー(`resistor:10000`、`switch` など)ごとに数える。値段は種類ごとのまま、売値は同額のまま。初期は電池 1.5 V・9 V、抵抗 1 kΩ ×2・2 kΩ・10 kΩ・20 kΩ の詰め合わせ。支給(`debut`)も品物で、面 3 は 1.8 kΩ ×2、面 6 はコンデンサ 10・100・1000 µF を 1 個ずつ。面の上限は種類ごとのまま。SaveData version 4 で、古い手持ちは値段どおりコインに換えて返し、初期の詰め合わせから始め直す(T31。実装済み。5.3・5.4・6・7・7.1)。
- **電池**: 電圧を指定する面(2〜7)は、電池を面の固定部品(支給品)にする。面 1 だけは手持ちの電池から選ぶ。電池もショップで電圧ごとに買える(T31 で実装済み。ショップの画面は T33)。
- **値の変更**: 置いた部品の値はスライダで変えず、「交換」で手持ちの別の値に差し替える。スライダ(`valueSlider.ts`)は消さず、`PartDef.adjustable` の部品(将来の可変抵抗・可変コンデンサ)にだけ出す(T32。実装済み。5.4・8.3・8.6・8.9)。
- **コストの目安**: プレイ中に「いまのコスト / 想定解」を出す(T32。実装済み。8.7)。
- **ショップ**: 種類のタブと桁のタブで値を選んで買う。手持ちの欄から選んで売れる(T33。実装済み。8.7)。
- **広い画面**: 幅 900 px 以上かつ高さ 560 px 以上では、左に盤・右の列にグラフとトレイの 2 列。シートは右の列の下部に出す。キー操作 T / F / + / − / Enter を足す(T34。実装済み。8.1)。
- **クリアの見せ場**: 合格したら「一致!」を出して約 1.2 秒待ってから結果を出す。結果シートはたたんで波形を見られる。ripple の面は判定区間を拡大して見られる(T35。実装済み。8.5・8.6・8.8)。
- **ヒント**: `hint` を `hints: string[]`(方針 → 並べ方 → 値の目安)にし、1 つずつ開く。ボタンの名前は「ヒント」(T36。実装済み。6・8.6)。

### 第 3 回の拡張(フェーズ 3.7、T37〜T55)

2026-11-25 に決めた、素子と面の拡張と操作の改善。各チケットが実装したら、上の各節も書き換える。ここに書いた数値は、Opus が試作(区分線形の小さなシミュレータ)で発振・増幅を確かめたもの。

- **値の格子とショップ**(T37): 桁のタブ + 値のチップの格子を部品 `ui/valueGrid.ts` にし、ショップ・交換・トレイからの購入で共通に使う。ショップは押したチップの行のすぐ下に「[−5] [−1] 手持ち N [＋1] [＋5]」の行を差し込み、押すたびに売り買いする(確認なし。±1 は長押しで連続)。下の固定の帯はなくす(実装済み。8.7)。
- **部品のそばのツールバー**(T38): 選んだ部品・配線のすぐ横に `.part-toolbar`(回転・交換・調整・削除。配線は削除だけ)を出す。トレイは選択中も出したまま(`.editing` の切り替えをやめる)。トレイの品物を押すと選択を外して置く状態になる(実装済み。8.9)。
- **交換のポップアップ**(T39): 「交換」で部品の近くに値の格子のポップアップ(`ui/popover.ts`)を出す。手持ちの値は「×N」、持っていない値は値段を出し、押すと 1 個買ってすぐ交換する(コイン不足は無効)(実装済み。8.6・8.9)。
- **トレイ**(T40、T82 で変更): 種類のボタンだけを並べ、置けない種類は「買う」のポップアップ(値の格子をショップと同じ −/＋ で出す)(実装済み。8.7・8.11)。
- **テスターのミニ波形**(T41): 変化する点の吹き出しに、観測時間ぶんの小さな折れ線を描く(実装済み。8.10)。
- **時間刻み**(T42。実装済み。3.1・6): `StageDef.dtS?`(1e-3・5e-4・2e-4・1e-4 のどれか。既定 1e-3)。LC の振動を後退オイラーで刻むと 1 ms では 1 周期で数割減ってしまうので、LC の面は 1e-4 にする。積分法は後退オイラーのまま(スイッチや区分線形の切り替えに強いため)。
- **状態を持つ素子**(T42。実装済み。3.3): ダイオード・LED・ツェナー・トランジスタ・オペアンプは「状態ごとに線形な素子」として 1 つの反復の仕組み(`sim/devices.ts`)で扱う。反復の上限は 40 回。前ステップの状態から始める。ダイオードの振る舞い(矛盾した素子を全部いっせいに切り替える)は変えない。
- **信号源**(T43): `acSource` の `params` を `{ amplitude, hz, wave?: 'sine' | 'square' | 'triangle', offset?, extra?: { amplitude, hz } }` に広げる(`extra` は 2 つ目の正弦波を足す)。固定部品だけで、売らない(実装済み。3.2・3.3・3.4・5.2)。
- **インダクタ**(T44。実装済み。3.3・5.3・7・8.7): 後退オイラーのコンパニオン(コンダクタンス Δt/L と、直前の電流の電流源)。値は E6 × 10ⁿ の 1 mH〜10 H。どこかの節点が 1000 V を超えたら `SimResult.spark` に記録し、盤の上に「火花が飛びそうです」と出す(ショートと同じく止めない)。
- **可変抵抗・可変コンデンサ**(T45。実装済み。5.1〜5.4・7・8.3・8.6): `PlacedPart.setting?: number`(0〜1、0.001 刻み)。可変抵抗は 3 端子(a・b・中点 w)で R_aw = max(R·s, 1 mΩ)、R_wb = max(R·(1−s), 1 mΩ)。可変コンデンサは C = 最大 × 10^(s−1)(最大の 1/10〜最大を対数で)。値(全体の抵抗・最大の容量)は品物、setting は盤の上で「調整」のスライダで動かす。
- **LED・ツェナー**(T46。実装済み。3.3・3.4・5.1〜5.4・7・8.2): ダイオードの仲間。LED は降下 2.0 V・オン抵抗 10 Ω で、流れる電流で光り方を変える。ツェナーは順方向はダイオードと同じ、逆方向は降伏電圧 Vz を超えると 2 Ω で導通する(状態は オフ・順・降伏 の 3 つ)。
- **トランジスタ**(T47。実装済み。3.3・3.4・5.1〜5.3・7): NPN の区分線形。状態は 遮断(何もない)・能動(B–E は 0.7 V + 10 Ω、コレクタ電流 = β·(V_BE − 0.7)/10 を電圧制御電流源で、β = 100)・飽和(B–E は能動と同じ、C–E は 0.2 V + 1 Ω)。切り替えは「遮断: V_BE > 0.7 → 能動」「能動: I_B < 0 → 遮断、V_CE < 0.2 → 飽和」「飽和: I_B < 0 → 遮断、I_C > β·I_B → 能動」。**1 回の反復で切り替えるトランジスタは 1 個だけ**で、遮断への切り替えがあればそれを先にする(いっせいに切り替えると、マルチバイブレータで 2 個が交互に行き来して収束しない。試作で確認済み)。初期は遮断。
- **オペアンプ**(T48。実装済み。3.3・3.4・5.1〜5.3・7): 電源は内蔵とみなし、出力は GND に対して出す。出力抵抗 1 Ω、利得 A = 1e5、飽和 ±9 V。状態は 線形(出力 = A·(V₊ − V₋) を 1 Ω 経由)・上(+9 V を 1 Ω 経由)・下(−9 V)。切り替えは「線形: 出力 > 9 → 上、< −9 → 下」「上・下: A·(V₊ − V₋) ≥ 9 → 上、≤ −9 → 下、それ以外 → 線形」。1 ステップの中で同じ飽和の状態に 2 回目に入ろうとしたら線形にする(負帰還で上下を行き来しないように)。**初期は上**(全部 0 V から始まる発振器が動き出すように)。オペアンプはいっせいに切り替える。
- **判定の拡張**(T49): waveform に省略可能な `fromS`(その時刻以降の点だけで誤差を出す)。新しい判定 `{ type: 'oscillation'; fromS; tolerance }`(プローブごとに判定区間の周波数と振れ幅を目標と比べる。位相は問わない)。グラフの縦軸は目標の範囲から大きく外れた値を切り、はみ出しを印で示す(実装済み。4・6・8.5・8.8)。
- **自由な面**(T50): `StageDef.limits` を省いた面は、電池を除くすべての置ける種類を何個でも置ける(電池は 0。電源は固定部品で支給する)。`limits` がある面は今までどおり(書いていない種類は 0)。トレイの見出しの「上限」は自由な面では出さない(実装済み。5.2・6・7・8.3・8.7・8.11)。
- **解放**(T50): 面 n は「n = 1」「面 n−1 をクリア済み」「面 n−2 をクリア済みで、面 n−1 が新しい種類の初登場(`PART_DEBUT_STAGE`)の面でない」のどれかで遊べる(実装済み。7・7.1・8.11)。
- **値段と初登場の面**(T44〜T48): 可変抵抗 30(面 11)、可変コンデンサ 40(面 14)、インダクタ 40(面 16)、LED 15(面 21)、ツェナー 40(面 22)、トランジスタ 50(面 23)、オペアンプ 60(面 26)。
- **面 11〜30**(T51〜T54): 一覧は spec.md の「面 11〜30」。盤は 13×13 を基本に、入りきらない面だけ広げる。面 11〜15 は実装済み(T51。練習の面 11・14 だけ `limits`、方形波源は固定部品 `v1` (6,10) rot 90。面 12・13・15 の OUT は x = 11 にして、信号源の文字が右に出るように x = 7〜10 の下側を空けている)。面 16〜20 は実装済み(T52。練習の面 16 だけ `limits`。面 17 は電池・スイッチ・インダクタ・電流計・100 Ω を端子の共有で一列に固定し `dtS` 5e-4(切ったときの電圧が 1000 V を超えて `spark` が出る)。面 18 は「電池 + → 固定の 10 Ω → 切替スイッチの a」を端子の共有で固定(10 Ω がないと t = 0 の充電でショート)。固定の配線の仕組みはない)。面 21〜25 は実装済み(T53。練習の面 21〜23 だけ `limits`。面 23・24 は電池を (2,8) rot 90、信号源を (6,10) rot 90 に固定。面 24 の負荷 10 kΩ は OUT (11,8) から下へ固定し、GND へはプレイヤーが配線する(面 10 と同じ)。面 25 は電池を (0,8) rot 90 に固定し、13×13 のまま)。面 26〜30 は実装済み(T54。練習の面 26 だけ `limits`。信号源は面 26 が (6,10)、面 27 が (1,10)・(6,10)(信号源の文字が重ならないように離す)、面 28 が (2,10)、面 29 が (3,10)、いずれも rot 90 で − がレール。面 30 は固定部品なしの 15×13 で、OUT1 (12,3)・OUT2 (12,8)。想定解には配線の交差(つながらない)が 1 か所ある)。
- **30 面の仕上げ**(T55。実装済み。6・8.7・8.11): 一覧をワールド 5 つに分け、見出しに星の数。面 30 の結果シートは「一覧へ」と全面クリアの一言。e2e(`src/e2e/playthrough.test.ts`)は面の通し・報酬と買い物の合計・面 n−1 を飛ばして面 n に入る場合を確かめる(T78 で 39 面と練習なしの進行に広げた)。

### 第 4 回の改善(フェーズ 3.8、T56〜T78)

2026-11-27 のプレイテストを受けて決めたこと。各チケットが実装したら、上の各節も書き換える。練習の面・タイミングの面・電流の計算の数値は、Opus が実際のシミュレータを使った試作で確かめたもの。

- **配線の掃除**(T56。実装済み): 部品を動かす・回したあとに、長さ 0 の配線と同じ 2 点を結ぶ配線を自動で消す。保存済みの盤面も読み込むときに掃除する(詰んだ盤面がセーブに残っていても入れる)。
- **文字と鍵の置き場所**(T57。実装済み): 盤の枠をはみ出す候補を強く減点し、他の部品の記号との重なりを配線より重く数える。候補に 2 行の書き方と軸の向きの外側を足す。
- **初期表示とツールバー**(T58。実装済み): 表示の範囲に値の文字・マーカーのタグ・(左寄りの回路なら)GND の記号を含める。ツールバーはマーカーのタグと選んだ部品の端子を避ける。
- **測定点が 2 つの面**(T59。実装済み): 見出し行と結果シートに測定点ごとの結果を出す。
- **トレイ**(T60。実装済み): 手持ちが変わるたびに種類のタブを作り直す。あふれたら ‹ ›・ホイール・「▾」の一覧で届くようにする(375×812 の高さ 123 px は変えない)。
- **まとめて消す**(T61。実装済み): 範囲選択・配線のダブルタップでつながった配線を選ぶ・消しゴム。どれも履歴に 1 件。
- **部品カード**(T62。実装済み): 部品ごとの説明カード(小さな波形はシミュレータで出す)。初登場の面で自動で開き、トレイの「? 説明」からいつでも開ける。結果シートに次の面の予告。
- **はじめの案内**(T63。実装済み): 面 1 だけ、置く → 線を引く → 出力 を順に見せる(`StageDef.coach`)。
- **置き場所のヒント**(T64。実装済み): 文章のヒントの最後に、想定解を盤に薄く重ねる段を足す(値は出さない。星に影響しない)。
- **電流の向き**(T65・T66。実装済み): シミュレータがすべての素子の電流を記録する(オペアンプは `<id>:out`)。配線を区間に分け、区間を 1 Ω とみなした網で区間ごとの電流を求める。「出力」の演出では、破線を電流の向き・大きさで流す(電源が入った印の `.powered` はやめる)。
- **試し表示**(T67。実装済み): T23 の「測定前のグラフに出力の線は出さない」を改め、いまの回路の線を薄い点線で出す(既定オン。トグルで消せる)。判定・誤差・クリアは今までどおり「出力」だけ。
- **近づいたか**(T68。実装済み): 前回の測定と比べた矢印(↓ 近い・↑ 遠い・→)。
- **つながっていない端子**(T69。実装済み): 黄色の輪と、外れたときの手がかりの先頭の文。
- **スイッチのタイミング**(T70・T71。実装済み): 部品ごとに `timing: { start: 0 | 1; flips: number[] }`(0.1 秒刻み・最大 4 回)。`switchEvents` を持つ面は時刻が決まっている面(今までどおり)、持たない面は時刻を決められる面。記号は再生の時刻の状態で描く。
- **実験室**(T72。実装済み): 面 10 クリアで開く、判定のない自由な面(id 900、`allStages()` に入れない。盤面は `SaveData.lab`。version は上げない)。
- **面の並び**(T73。実装済み): 面の id はセーブのキーとして変えない。並び順と表示の番号は `worlds.ts` の `WorldDef.stages` から決める。解放の規則(1 つ前・2 つ前)も並び順で見る。goal・hints に「面 N」と書かない。
- **練習の面 31〜33**(T75。実装済み): 面 31 分圧(10 kΩ だけ置く)・32 電流(1 kΩ だけ置く)・33 全波整流(ダイオード 2 個を足す)。`practice: true`、固定の配線・置き場所の印つき。このときのワールド 1 の並びは `[1, 31, 2, 32, 3, 4, 5, 6, 7, 8, 9, 33, 10]`(T77 で面 38・39 が入り、いまは下の並び)。報酬・買い物は 33 面の通しで、星全部 報酬 1155・買い物 390、クリアの星だけ 報酬 825・買い物 390(面 10 で買うダイオードは 3 → 2 個)。
- **練習の面 34〜37**(T76。実装済み): 面 34 LC の揺れ(コンデンサだけ置く。10 µF)・35 増幅(コレクタの抵抗だけ。2 kΩ)・36 マルチバイブレータ(コンデンサ 2 個。ベースの抵抗は 22 kΩ で固定、`debut` で 10 µF を 1 個支給)・37 発振器(部品はすべて固定、配線 2 本だけ引く。`limits: {}`、`reference.parts` は空、`slots` なし。コンデンサ 10 µF)。固定部品の id は `f1`〜、元の面の想定解から置く部品を除いたもの。並びはワールド 3 `[16,17,34,18,19,20]`・4 `[21,22,23,35,24,36,25]`・5 `[26,27,28,29,37,30]`。全 37 面の通しは、星全部 報酬 1295・買い物 360、クリアの星だけ 報酬 925・買い物 360(面 36 の支給で面 25 の 10 µF を買わなくなった)。テストは `stages34to37.test.ts`。
- **タイミングの面 38・39**(T77。実装済み): 時刻を決められる面(`switchEvents` なし、13×13、OUT は (10,6)、`practice` なし)。面 38「スイッチ 2 つで階段」は 9 V・3 秒・`limits {switch 2, resistor 3}`・`debut {switch 1, resistor:20000 1}`(スイッチ → 20 kΩ の道 2 本が OUT に集まり、OUT から 10 kΩ で GND。timing は 1 秒・2 秒で閉じる)。面 39「充電と放電をくり返す」は 5 V・4 秒・`limits {spdt 1, resistor 1, capacitor 1}`(面 7 と同じ回路、切替スイッチの timing は `{ start: 0, flips: [1, 2, 3] }`)。想定解の部品に `timing` を書く。ワールド 1 の並びは `[1,31,2,32,3,4,5,38,6,7,39,8,9,33,10]`。面 5・7 が初登場の面なので、面 38 は面 5 だけで、面 39 は面 7 だけで遊べ、面 6 は面 5 か 38、面 8 は面 7 か 39 で解放される。全 39 面の通しは、星全部 報酬 1365・買い物 355・残り 1010、クリアの星だけ 報酬 975・買い物 355・残り 620(面 38 が 20 kΩ を支給するので面 27 の 20 kΩ を買わなくなった)。テストは `stages38to39.test.ts`。
- **固定の配線と置き場所の印**(T74。実装済み): `StageDef.fixedWires`・`Wire.fixed`・`StageDef.slots`。練習の面の穴埋めに使う。
- **39 面の仕上げ**(T78。実装済み。6・7・8.11): e2e は 39 面を 3 通りで確かめる(星全部・クリアの星だけ・練習の面 31〜37 をすべて飛ばす)。星全部 報酬 1365・買い物 355・残り 1010、クリアの星だけ 報酬 975・買い物 355・残り 620、練習なし(クリアの星だけ)報酬 800・買い物 425・残り 375(星全部は 報酬 1120・残り 695。面 33 のダイオード 40 と面 36 の 10 µF 30 を買う分)。spec.md に練習の面・タイミングの面・並びを足した。
- **練習の面とタイミングの面**(T75〜T77): 練習の面(`practice: true`)は id 31〜37、タイミングの面は id 38・39。並びは次のとおりで、全 39 面になる。
  - ワールド 1: 1, 31, 2, 32, 3, 4, 5, 38, 6, 7, 39, 8, 9, 33, 10
  - ワールド 2: 11〜15
  - ワールド 3: 16, 17, 34, 18, 19, 20
  - ワールド 4: 21, 22, 23, 35, 24, 36, 25
  - ワールド 5: 26, 27, 28, 29, 37, 30
  - (ワールド 6〜8 は T105〜T117 で足した。下の「第 6 回の拡張」を参照。全 68 面)
  - 練習の面の値は、次の本番の面と少し変えてある(面 34 は 10 µF、面 35 は 2 kΩ、面 36 は 22 kΩ、面 37 は 10 µF)。本番が答えの写しにならないように。

### 第 5 回の改善(フェーズ 3.9、T79〜T90)

2026-11-28 にユーザーの要望と Opus のプレイテストを受けて決めたこと。各チケットが実装したら、上の各節も書き換え、ここに「実装済み」と書く。

- **デバッグ**(T79、実装済み): `SaveData.debugUnlockAll?: true`(version は 4 のまま)で、全面・実験室・ショップの全種類を開く。クリア・星・コインには触れない。設定のシートのデバッグの欄は、開発時か URL に `?debug` があるときだけ出す(全開放・コイン +1000・セーブデータ消去)。全面クリアの文は、全面がそろったその 1 回だけ出す。
- **ショップの行き来**(T80、実装済み): play のヘッダーのコインを押すとショップ。面から来たときは `play` を残し、戻ると同じ盤面・同じ履歴に戻る。盤に置いている品物は売れない。
- **交換**(T81、実装済み): 最初は手持ちの値だけを並べ、「ショップ(ほかの値)」で全部の値の格子(買って交換)に切り替える。
- **トレイ**(T82、実装済み): 種類のボタンだけを並べる(375×812 の高さ 123 px は変えない。広い画面は 3 列)。置くときの値は「その種類で最後に使った値 → 置ける最小の値」。置いた直後に手持ちの値の選択を開く(置ける値が 1 つなら開かない)。
- **再生**(T83・T84 実装済み): 「出力」のあと、測定が新しい間は盤の道具の行を再生の行(⏯・シークバー・速さ ×0.5/×1/×2・テスター・✕)に替える。×1 の長さは max(観測時間, 2 秒)。段階は `first`(今の演出。編集を止める)・`playing`・`paused`・`ended`。合否と結果シートは今までどおり `first` の終わり。盤の編集・✕ で道具の行に戻る。電流の流れ・スイッチの記号・LED の光は時刻 t に合わせる(T119 から `paused` でも破線は止めず、その時刻の向きと速さで動く)。グラフをなぞって時刻を動かせ、PC はキーで操作できる。結果シートは 4 秒か操作でたたむ。
- **電位の色**(T85、実装済み): 再生の行が出ている間、配線・端子・2 端子の部品の本体を時刻 t の電位で塗る(`--pot-high` 赤 → `--pot-low` 青を oklch で混ぜる)。範囲は 1 回の測定の全節点・全時刻の最小〜最大に 0 を含めたもの。GND からたどれない節点(開いたスイッチの先・オペアンプの入力だけ・どこにもつながらない配線)は灰色 `--pot-none`。コンデンサ・電池・スイッチは真ん中で色を切り替え、抵抗などはなめらかなグラデーション。
- **電流の札**(T86、実装済み。8.5b・8.10): `paused` の間だけ、分かれ道のないひと続きの配線ごとに 1 つ、向きの矢印と数値(有効数字 3 桁)。レールには出さない。テスターも `paused` の間は時刻 t の電圧を読む。
- **電源と OUT を動かす**(T87・T88 実装済み): 動かせるのは、固定の電池・信号源と OUT のうち、面の定義で他の固定部品の端子・固定の配線・(電源なら)マーカーと重ならないもの(`fixtures.ts`)。固定部品は位置を `lastBoard` に、OUT は `BoardState.markerMoves` に持つ。目標の波形・想定解・置き場所のヒントは面の定義の位置のまま。OUT は**タグ**のドラッグで動かし、点のドラッグは今までどおり配線。
- **実験室**(T89・T90 実装済み): 固定部品をなくし、電池と信号源をふつうの部品としてトレイから置く。開放済みの種類(初登場の面をクリア・1 個以上持っている・全開放)は数と値の制限なし(手持ちを使わない)。信号源の設定は部品ごと(ツールバーの「設定」)。古い保存は `migrateLabBoard` で移す。測定点は OUT1〜OUT3 で、足す・消す(`BoardState.markerOff`。1 つ以上)・動かすができる。

### 第 6 回の拡張(フェーズ 3.10〜3.13、T91〜T118)

2026-11-28 に決めたこと。ユーザーの要望(授業で使える実験室・FET・増幅の面・論理の面)と、Opus の提案(問題を作る・故障を探す面・ブラックボックス・部品が焼ける・音・XY・見本の回路)を**すべて**採った。ここの数値は、Opus が `src/sim` の写しに新しい素子を足した試作で確かめたもの(各チケットの「テスト」に実測値)。各チケットが実装したら上の各節も書き換え、ここに「実装済み」と書く。

**授業で使える実験室(フェーズ 3.10)**

- **実験室の設定**(T91。実装済み): `LabSettings { durationS; cols; rows }`。観測時間は `LAB_DURATIONS` = 0.01・0.02・0.05・0.1・0.2・0.5・1・2・5・10・20 s(既定 2)、盤は `LAB_SIZES` = 15×13(既定)・21×15・27×19。**時間刻みは観測時間 ÷ 10000**(1 万ステップ。今の実験室と同じ手間)。試作の速さは 1 万ステップで 30 節点 0.13 s・60 節点 0.27 s・100 節点 0.54 s なので、Web Worker は使わない。実験室の面は `labStageFor(settings)` で作り(GND は最下段、OUT1〜3 は x = cols − 3・y = rows − 10 / rows − 5 / rows − 3)、`ALLOWED_DT_S` の制限は実験室と自作の問題には当てはめない(Δt ≥ 1e-6 かつ 2 万ステップ以下)。
- **動的な面**(T91): 中身が変わる面(実験室・自作の問題)は `src/stages/dynamic.ts` の `setDynamicStage(stage)` で登録し、`getStage(id)` が先に見る。UI はいままでどおり `getStage(play.stageId)` を使う。`getTarget` は `WeakMap<StageDef>` なので、作り直した面は目標も作り直される。
- **信号源と値**(T92。実装済み): 実験室の信号源の周波数は 0.5〜5000 Hz(`LAB_HZS` = 0.5・1・2・5・10・20・50・100・200・500・1000・2000・5000)、大きさは 0.1・0.2・0.5・1・2・5・9 V。実験室のコンデンサは 1 nF〜1000 µF(E6。ショップ・ふつうの面は今の 0.1 µF〜のまま)。時間軸は実験室で観測時間が 1 s 未満のとき ms で書く(`format.ts` の `formatTime(t, durationS, lab)`。グラフの目盛り・単位、カーソル・再生・テスターの時刻。ふつうの面は 1 s 未満でも従来の書き方)。`formatDuration`・`formatHertz` もここ。実験室のコンデンサの候補は `eseries.ts` の `LAB_CAPACITOR_VALUES`(37 個)で、`labStageFor` が `allowedValues.capacitor` に入れる(`trayItems` は実験室なら allowedValues を候補の源にし、`parseItemKey` は実験室の値も読み、`createValueGrid`・`decadeTabs` は `lab` で 1 nF 台から)。
- **盤の大きさを変える**(T93。実装済み): 下端(GND レール)をそろえて、部品・配線・`markerMoves` を dy = 新しい行数 − 古い行数 だけずらす。はみ出す物があれば変えずに理由を出す。入り直すので履歴は初期化。
- **名前を付けて保存**(T94。実装済み): `LabSave.slots?: LabSlot[]`(`{ name; savedAt; settings; board }`、新しい順、`LAB_SLOT_MAX` = 30)と `LabSave.currentName?`。今の盤面(`LabSave.board`)は自動保存のまま。純粋ロジックは `game/labSlots.ts`: `saveLabSlot(save, name, settings, board, now)`(同名は上書きで先頭へ・名前は trim して 30 文字・空は「名前なし N」・今の名前にする)、`deleteLabSlot`、`renameLabSlot(save, from, to): { save } | { error }`、`openLabSlot(save, name)`(盤面・設定・名前を差し替え)、`newLabCircuit(save)`、`labIsDirty(save, board)`(名前があればその保存と、なければ初めの盤面と比べる)。`saveLabBoard`・`saveLabSettings` は slots・currentName を残す。`parseLab` が slots を検証(壊れた項目・同名の 2 つ目は捨てる)。UI は `screens/labFilesSheet.ts` の `openLabFiles(host, store)`(ヘッダーの「📁 回路」`data-action="lab-files"`。保存・名前を付けて保存・新しい回路・一覧(開く・名前を変える・消す)。開く・新しい回路は入り直し(`gotoStageSelect` → `gotoStage`)で履歴を初期化。変更を捨てる・消すは `confirmDialog`)。
- **回路ファイル**(T95。実装済み): `game/labFile.ts` の `LabFile`・`toLabFile`・`stringifyLabFile`(2 文字字下げ)・`parseLabFile(text): { file } | { error }`・`uniqueLabName`・`importLabFile(save, file, current, now)`。`{ format: 'circuit-puzzle/lab', version: 1, name, settings, board }` の JSON。読むときは形・座標・種類・値を検証し、壊れていれば理由を出して読まない。波形の CSV は `t [s],OUT1 [V],…`(全ステップ、有効数字 6 桁、単位は V か A)。
- **URL で共有**(T96): `#lab=<base64url(deflate-raw(JSON))>`(`CompressionStream`)。開くと、実験室が開いていなくても、その回路を実験室に読み込む(今の盤面は名前付きの保存に退避してから)。QR は作らない(依存を足さない)。
- **授業モード**(T96): `SaveData.classroom?: true`(version は 4 のまま)。設定のシートで切り替え、実験室と自作の問題がすぐ使え、実験室のトレイに全種類が出る。面の解放・星・コイン・ショップには触れない。
- **見本の回路**(T97。実装済み。8.14)・**XY 表示**(T98。実装済み。8.14)・**音で聞く**(T99。実装済み。8.14): 実験室だけ。音は Web Audio で、測定点 1 の波形を平均を引いて最大 0.8 にそろえ、実時間で鳴らす(観測時間が 1 s 未満なら 1 s になるまでくり返す)。

**新しい素子(フェーズ 3.11)**

- **PNP**(T100。実装済み。3.3・3.4・5.1〜5.3・7・8.12): NPN の向きを全部逆にしたもの。状態・切り替えの規則・定数(β 100・0.7 V + 10 Ω・飽和 0.2 V + 1 Ω)・`flip: 'one'`・遮断を先は NPN と同じ。能動は E → C に β·(v_EB − 0.7)/10。記録はコレクタ・ベースへ**流れ込む**電流 `<id>:c`・`<id>:b`(PNP では負になる)。部品は `pnp`「トランジスタ(PNP)」、端子は base (0,0)・emitter (2,−1)・collector (2,1)(エミッタが上)。値段 50、初登場 面 55。
- **FET**(T101。実装済み。3.3・3.4・3.5・5.1〜5.3・5.5・5.6・7・8.12): `nmos`「FET(N)」・`pmos`「FET(P)」。区分線形の 3 状態 `off`・`sat`・`lin`(しきい値 V_th = 2 V、gm = 1 S)。N: v_GS ≤ 2 → off、sat はドレイン → ソースに gm·(v_GS − 2)、lin はドレイン–ソースに 1/gm = 1 Ω。「v_DS > v_GS − 2 なら sat、それ以外 lin」。P は電圧と電流の向きを全部逆。ゲートに電流は流れない。**N と P は同じモデルのオブジェクトを使い**(`flip: 'one'` がまとめて 1 個になる)、off への切り替えを先にする。記録はドレインへ流れ込む電流 `<id>:d`。端子は gate (0,0)・N は drain (2,−1)・source (2,1)、P は source (2,−1)・drain (2,1)。値段どちらも 50、初登場 面 65(N)・面 66(P)。試作で CMOS の NOT・NAND・NOR が 0 V / 5 V で収束(警告なし)。
- **部品が焼ける**(T102。実装済み。4・8.5): 測定のあとで、0.1 秒の移動平均(観測時間が短ければ全体の平均)が次を超えた部品を「焼けた」とする。抵抗(可変抵抗の半分ずつも)の電力 > 1 W、LED の電流 > 50 mA、トランジスタ(NPN・PNP)のベース電流 > 50 mA かコレクタ電流 > 500 mA、FET のドレイン電流 > 1 A。シミュレーションは変えない(焼けても回路はそのまま)。ふつうの面では焼けたら合格にしない。既存の 39 面の想定解の最大は 抵抗 0.81 W(面 17)・LED 10.1 mA・ベース 1.25 mA・コレクタ 9.4 mA。

**調べる面と自作の問題(フェーズ 3.12)**

- **ワールドの分かれ道**(T103。実装済み。6・7.1。一覧は `opensAfter` のあるワールドが閉じている間、見出しに `.stage-world-opens`「面 N をクリアで開く」を出す): `WorldDef.opensAfter?: number`。このワールドの最初の面は、その面をクリアしたら遊べる(並びの 1 つ前は見ない)。ワールドの中の 2 面目からは今の規則だが、2 つ前を数えるのはワールドの中だけ。新しいワールドは 6「調べる」(opensAfter 10)・7「増幅」(opensAfter 25)・8「論理」(opensAfter 23)。
- **故障**(T104。実装済み。5.2・6・8.3・8.9): `StageDef.fault: { partId; mode: 'open' | 'short' | 'value'; value? }`(固定の 2 端子の部品)。ネットリストでは、`BoardState.repaired` にその id がなければ、open = 1 GΩ の抵抗、short = 1 mΩ の抵抗、value = 別の値の同じ部品に置き換える。故障の面は盤を編集できず(置く・線を引く・動かす・消すができない)、固定部品のツールバーの「新品に交換」で `repaired` に足す(履歴 1 件)。コストは交換した部品の値段の合計、想定解は `{ parts: [], wires: [], repaired: [故障の id] }`。だから星は「出力が合う」「精度」「故障の部品だけを交換した」になる。
- **ブラックボックス**(T106。実装済み。4・5.2・6・8.5・8.6・8.10): `StageDef.blackBox: { x; y; w; h; terminals: GridPoint[]; parts: PlacedPart[]; wires?: Wire[]; choices: { label; correct?: true }[]; measureBudget }`。箱の中の部品は見せず(灰色の箱と端子の番号)、箱の中には置けず、テスターも端子以外は「?」。判定は新しい `{ type: 'answer' }`: 「出力」は測るだけで合否を出さず、ヘッダーの「答える」で選ぶ。星は 正解・1 回目で正解・「出力」が measureBudget 回以内。
- **自作の問題**(T108〜T110。実装済み。6・7): 実験室の盤面から作る面。`{ format: 'circuit-puzzle/stage', version: 1, stage }`。プレイヤーが置く部品(既定は電池・信号源以外すべて)を選び、「白紙」(残す部品だけ固定、配線はなし)か「穴埋め」(配線も固定にして、外した部品の場所を置き場所の印に)で作る。`limits` は外した部品の種類ごとの数(「同じ種類は何個でも」も選べる)、目標は想定解(外した部品 + 白紙なら配線)のシミュレーション。手持ちを使わず値は全部選べる(`stage.custom`)。コインは付けず、クリアの印と星の記録(`best`)だけ `SaveData.custom` に持つ。id は読み込むたびに 1000 からふる。
  - **遊ぶ・共有する**(T110): 一覧の「自作の問題」から遊ぶ(`stage.custom` の面は手持ち・報酬・コイン・ショップなし。結果シートは星だけ見せ「一覧へ」。クリアで `recordCustomResult`(`playPass.ts`)。盤面は `saveBoardNow` が保存しない。ヘッダーは「面 N」なし。信号源の「設定」は実験室と自作の問題で開く)。URL は `#stage=<encoded>`(`game/stageFile.ts` の `stageShareUrl`)。起動時と `hashchange` で `ui/labShareLoader.ts` の `watchLabShare` が `game/shareHash.ts` の `shareHashOf(hash)`(`{ kind: 'lab' | 'stage', encoded }`)と `decodeShareHash` で読み、問題なら `addCustomStage`(同じ key は増えない)して開く(進み具合・授業モードに関係なし)。失敗は `AppState.notice`。欄を出す条件は `customSectionVisible(save)`。id と並びの番号は `customIndexOf`・`customKeyAt`。

**増幅と論理(フェーズ 3.13)**

- **面の id と並び**(T105 で面 40〜43、T107 で箱の面 44〜47 を実装済み。`WORLDS` のワールド 6 は [40, 44, 41, 45, 42, 46, 43, 47]。面の表示の番号は並びの位置なので 44〜47 は 41〜44 などになる): ワールド 6「調べる」[40, 44, 41, 45, 42, 46, 43, 47]、ワールド 7「増幅」[50〜58](T111・T112 で実装済み: `{ id: 7, title: '増幅', stages: [50, 51, 52, 53, 54, 55, 56, 57, 58], opensAfter: 25 }`、表示は 48〜56。面は固定の配線で電源・OUT が動かせない。面 55 が PNP の初登場(`limits: { pnp: 1, resistor: 1 }`・`debut: { pnp: 1 }`)、面 56・57・58 は ±9 V(電池 2 つ。2 つ目は rot 270 で + を GND に置き、− を −9 V の線にする)、56 は 13×13・57 は 17×13・58 は 21×15)、ワールド 8「論理」[60〜71]。
- **論理の判定**(T113。実装済み。4・8.5・8.6): `{ type: 'logic'; inputs: string[]; rows: { atS; in: (0|1)[]; out: (0|1)[] }[] }`(out は測定点の順)。時刻 atS に最も近いステップの電圧が 3.5 V 以上なら 1、1.5 V 以下なら 0、その間は「決まらない」。全部の行が合えば合格、精度の星は全部の行で想定解との差が 0.5 V 以内。入力は 0/5 V の方形波(A 0.5 Hz・B 1 Hz・C 2 Hz、t = 0 で 1)で、行は各区間の真ん中(2 入力は 0.25・0.75・1.25・1.75 s)。入力の名前の印(A・B)は `markers` に信号源の端子で足し、プローブにしない(T114。面 60〜64、ワールド 8「論理」は `opensAfter: 23`)。T115 で面 65〜67 を足して `WORLDS[7].stages = [60〜67]`(表示 57〜64、全 64 面)。面 65 は FET(N)の初登場(`judge` は waveform、`debut: { nmos: 1 }`)、面 66 は FET(P)の初登場(`debut: { pmos: 1 }`、`limits: { pmos: 1, nmos: 1 }`)、面 67 は自由な面で P・N を各 2 個買う。
- **論理ゲートの部品**(T116。実装済み。3.3・3.4・3.5・5.1〜5.3・5.5・5.6・7・8.12): `gateNand`「NAND」・`gateXor`「XOR」(オペアンプと同じ形: 入力 a (0,−1)・b (0,1)、出力 y (3,0))。シミュレータの kind は `gate`(`op` と入力の節点)。電源は内蔵 5 V、入力のしきい値 2.5 V(入力に電流は流れず、つないでいない入力は 0)、出力は 5 V か 0 V を 10 Ω 経由。状態 `low`・`high`、初期 low、**`flip: 'one'`**(NAND を 2 つ交差させたラッチが行き来しないように。試作で確認)。奇数個の反転の輪は収束しない(警告)ので、「ゲートが輪になって決まりません」と出す。値段 NAND 30・XOR 40、初登場 面 68(NAND)・面 70(XOR)。
- **論理の面 68〜71**(T117。実装済み。面 68 NAND だけで XOR(`debut: { gateNand: 4 }`)、面 69 SR ラッチ、面 70 半加算器(`debut: { gateXor: 1 }`)、面 71 全加算器(自由な面))。`WORLDS[7].stages = [60〜71]`(表示 57〜68、全 68 面・8 ワールド、15・5・6・7・6・8・9・12)。面 69 は固定のスイッチ(S̄・R̄ の入力)を部品の `timing`(`{ start: 0, flips: [0.3, 0.6] }` と `[1.3, 1.6]`、`switchEvents` は書かない)で動かし、プレイヤーは変えられない。測定点が 2 つの論理の面(Q・Q̄、S・C、S・Cout)は `out` が 2 要素。テストは `src/stages/gateStages.test.ts`。
- **新しい 3 ワールドの仕上げ**(T118。実装済み。6・7): 第 6 回の拡張の項目はすべて実装済み。全 68 面の想定解は `src/stages/allStages.test.ts` が 1 つのテストで、合格(箱の面は実験が動く)・issues なし・警告なし・焼けなし・ショートなしを確かめる。e2e(`src/e2e/playthrough.test.ts`)は全 68 面を 3 通り(星全部・クリアの星だけ・練習なし)で通し、星全部 報酬 2380・買い物 535・残り 1845、クリアの星だけ 報酬 1700・買い物 535・残り 1165、練習なしの星全部 報酬 2135・買い物 605・残り 1530。どの面も `debut` の追加は要らなかった。設計書は 3.10〜3.13 の節を足した。

### 第 7 回の改善(フェーズ 3.14、T119〜T132)

2026-12-01 にユーザーの要望(13 項目)と Opus の意見を受けて決めたこと。ユーザーは Opus の「おすすめ」を採った。「学ぶ」タブ(パズルの章ごとに対応する学習)は次回以降に設計する(ここでは作らない)。数値は Opus の試作(`src/sim` をそのまま使う小さなスクリプト)の実測。各チケットが実装したら上の各節も書き換え、ここに「実装済み」と書く。

**直すもの・部品・テスター**

- **文字と色**(T119・実装済み): Windows の Yu Gothic UI は Ω(U+03A9)を「и」のような形で描く。本文の字体の先頭に `'Segoe UI'` を置き(Windows だけにある。欧文とギリシャ文字は Segoe UI、日本語は次の字体に落ちる)、ボタン・入力欄にも字体を継がせる。ライトの配色で電流の札の矢印と引き出し線が白く背景に溶けるので、背景の上に描く印は `--flow-mark`(ライト 濃い色・ダーク 白)に分ける。
- **一時停止中の電流の流れ**(T119・実装済み): `paused` の間も破線を、その時刻の電流の向きと速さで動かし続ける(T83 の「止めると流れも止める」をやめる)。`prefers-reduced-motion` では今までどおり動かさない。
- **部品のまとまり**(T120・T121。T120 実装済み(トランジスタ)): トレイの 1 つのボタンにまとめる種類の組 `PART_FAMILIES`。`transistor` = NPN・PNP・FET(N)・FET(P)、`gate` = AND・OR・NOT・NAND・NOR・XOR。4 つのトランジスタは同じ形(端子の位置が同じ)、6 つのゲートは本体が同じ形なので、置いたあとに種類だけ替えても位置・向き・配線は変わらない。置いた直後と「⇄ 交換」で、その面で使える仲間の種類をチップで選ぶ(手持ち・買う・使えないの見せ方は値の交換と同じ `SwapChoice`)。仲間が 1 種類しか使えない面では今までと同じ。セーブ・回路ファイル・共有の URL の部品の種類はそのまま(UI だけまとめる)。
- **AND・OR・NOT・NOR**(T121。実装済み。`PartFamily` に `'gate'`、表の本体は同じで NOT だけ端子 2 つ。カード `partCards.ts`): ゲートの op を足す。NOT は入力 1 本(端子 a が (0,0))。値段 AND 30・OR 30・NOT 20・NOR 30。初登場の面は持たず(`PART_DEBUT_STAGE` に入れない)、面 id 68 のクリアで NAND と同時に買える・実験室に出る(`PART_UNLOCK_STAGE`)。面 68〜71 の `limits` には入っていないので、「NAND で作る」面は易しくならない。
- **簡易データシート**(T122。実装済み): 部品の説明カードに「データ」の表(定格・特性値。値は `src/sim/stamps.ts` と `src/stages/burn.ts` の定数から作る)と、半導体・オペアンプ・ゲートには特性のグラフ、「実物では」の 1 行を足す。
- **刺したままのテスター**(T123・実装済み): ピンを立てる状態(テスターのオン)を抜けても、ピンと吹き出しは盤に残り、部品の交換や配線の変更のたびに読みが変わる。外すのは「ピンを外す」ボタンか、ピンを立てる状態で同じ点を押す。

**実験室の計測器**

- **計算の刻み**(T124。実装済み): 実験室の時間刻みは盤の信号源で決める。`dt = max(durationS / LAB_MAX_STEPS, min(durationS / 10000, 1 / (40 · hzMax)))`、`LAB_MAX_STEPS` = 100000(hzMax は信号源の hz と extra.hz の最大。信号源がなければ durationS / 10000 = 今まで)。1 周期の点が 10 未満になる(durationS · hzMax > 10000 のとき)と、グラフに「細かく計算しきれていません」の注意を出す。自作の問題・ふつうの面の刻みは変えない。
- **細かい波の帯**(T124。実装済み): 実験室のグラフは、横 1 px ごとの列にその範囲のステップの最小と最大を取り、縦の線でつないで描く(デジタルオシロスコープのピーク検出と同じ)。1 秒の幅で 500 Hz を見ると、うなりではなく振幅の帯に見える。
- **グラフの表示の状態**(T125 実装済み: hidden・凡例。T126 実装済み(time・volt)。T127 実装済み)(T125〜T127): `LabGraphView { hidden; time; volt; cursors }`(実験室を開いている間だけ覚える。セーブしない)。凡例を押すとそのチャンネルを隠す。時間は 10 目盛り × `s/div`(1-2-5 の並び)を中心の時刻のまわりに、電圧は 8 目盛り × `V/div` を見えているデータの中ほどに。水平カーソルは 0〜2 本(電圧で持つ)。
- **自動測定**(T128。実装済み): 純粋な `ui/autoMeasure.ts` の `measureWave(times, values, t0, t1): WaveStats | null`(区間のステップが 2 未満なら null。`WaveStats { max; min; pp; mean; rms; hz }`。mean・rms は台形の平均で rms は 0 V 基準。hz は平均を p-p の 10% のヒステリシスで上向きに横切る時刻(線形補間)が 3 回以上のとき `(回数 − 1) / 最初から最後の時間`、p-p < 1 mV なら null)・`formatStats(stats, 'V' | 'A'): { label; value }[]`(6 行。周波数は「—」「50.0 Hz」「1.20 kHz」)。見出し行の「測定」(`button.graph-measure-btn[data-action=lab-measure]`、`aria-expanded`。`screens/labMeasureButton.ts` の `createLabMeasureButton(getMeasurement, viewOptions)`: `{ el, sync, destroy }`)で「自動測定(見えている区間)」のポップアップ(`.lab-measure-pop`)に、`hidden` でない測定点ごとの列の表 `.lab-measure-table`(区間は `timeWindow(view, durationS)`。測定がなければ「出力を押すと測ります」)。`labHeadButtons.ts` の `sync`・`syncView` で表を作り直す。XY・スペクトルの間も波形の見えている区間で計算する。
- **細かく計算し直す**(T129。実装済み): 純粋な `stages/labRefine.ts` の `refineLabWindow(stage, board, t0, t1): RefinedWindow | { error }`(`RefinedWindow { times; series(probes の並び); dt }`)・`labRefineDt(t0, t1) = max(t1 / LAB_REFINE_MAX_STEPS, (t1 − t0) / 4000)`・`LAB_REFINE_MAX_STEPS` = 400000(0 から t1 まで `simulate(…, { recordFromS: t0 })`)。UI は `screens/labRefine.ts` の `createLabRefine(opts): LabRefine { current, canRefine, running, run, key, note }`(play.ts が実験室だけ作り、`MeasureControllerOptions.labRefine` と `LabViewControlsOptions.refine` に渡す。結果は盤面(測定した盤面と今の盤が同じ)・窓・観測時間が合うときだけ有効で、変わると描かれない)。拡大中で、窓の中の元のステップ数が描画枠の幅の半分より少ないとき、「表示」ポップアップに `button.lab-view-refine[data-action=lab-refine]`「この区間を細かく計算」(押すと「計算中…」、次のフレームで同期計算)。有効な結果は `GraphInput.refined`(`graphLab.ts` の `RefinedTrace`)→ `traceSeries` が出力の線だけをこれの `envelope` で描き、左下に「細かく計算した区間(刻み 5 µs)」。粗い計算の注意には「表示 → この区間を細かく計算」を添える。再生の時刻の線・電位の色・テスター・CSV・音は元の結果のまま。
- **スペクトル・グラフの種類**(T130。実装済み): 純粋な `ui/spectrum.ts` の `fft(re, im)`(その場)・`spectrum(times, values, t0, t1, n = 8192): { df; amp }`(見えている区間を n 点に線形補間で取り直し、平均を引き、ハン窓、`amp[k] = 2|X_k| / Σw`、`amp[0]` = |平均|。df = 1 / 区間の長さなので、1 秒の区間なら 1 Hz ごとの成分がぴったり出る。試作: 正弦 5 V 50 Hz → 5.000 V、方形波 5 V 10 Hz → 10 Hz 6.366・30 Hz 2.122・50 Hz 1.273 V、三角波 3 V 100 Hz → 2.432・0.270 V)・`nyquist(dtSim, df, n)`・`dbv(a)`(1e-6 で下を切る)・`spectrumPeak(sp, f)`。`LabGraphView` に `mode: GraphMode`(`'wave' | 'xy' | 'spectrum'`、T131 で `'bode'` を足した)・`freqAxis: 'lin' | 'log'`・`vAxis: 'v' | 'db'`(既定は波形・対数・dB)。`effectiveMode(view, probeCount)` は測定点が 2 つ未満の XY を波形にする。見出し行の `button.graph-mode-btn`(`screens/graphModeButton.ts` の `createGraphModeButton(viewOptions)`: `{ el, get(), setCount, sync, destroy }`。`labHeadButtons` が作り `.mode` で返す。押すと「グラフの種類」のポップアップで波形・XY・スペクトルを選ぶ。XY は測定点 2 つ未満で disabled)が `MeasureControllerOptions.mode`。`measureController` は種類で `renderGraph` / `renderXyGraph` / `graphSpectrum.ts` の `renderSpectrumGraph(svg, input)` を選ぶ。スペクトルは `timeWindow` の区間・隠していない測定点ごとに、k = 1〜(上端 / df) の折れ線(`.g-out probe-N`)。上端は信号源があれば min(nyquist, 最大周波数 × 20 を 1-2-5 で切り上げ)、なければ nyquist。横軸は線形(0〜上端)か対数(df〜上端、10 の累乗の目盛り)、縦軸は V(0〜最大 × 1.1)か dBV(最大を 10 dB で切り上げて 80 dB 下まで)。タップ・なぞるとその周波数の縦線 `.g-spec-line` と読み `.g-spec-readout`(「50.0 Hz 5.00 V(14.0 dBV)」。見えている最初の測定点の `spectrumPeak`)。`GraphGeometry.xy` は `kind?: 'wave' | 'xy' | 'spectrum'` に替わり、スペクトルでは時刻の線・なぞる操作・水平カーソルを出さない(`timeAtX` は null)。「表示」ポップアップは、スペクトルのときだけ「周波数」(線形 / 対数)・「縦軸」(V / dB)の行を出し、時間の行はそのまま使える(電圧の行は使えない)。XY のあいだは時間・電圧とも使えない。実験室の見出し行はボタンが入りきらないとき `.graph-lab-buttons` が次の段へ回る(`.graph-head` は `flex-wrap`)。
- **周波数特性**(T131。実装済み): 信号源 1 つを正弦波にして周波数を変えながら計算し、各周波数で 15 周期待ってから 5 周期を 1 周期 200 点で取り、その周波数の成分(1 本だけの DFT。`sim/sweep.ts` の `responseAt`・`sweepFrequencies`。3.4)の大きさと位相を求める。利得 dB = 20·log10(出力の振幅 / 信号源の設定の振幅)。1 デケードに 10 点。試作(信号源の内部抵抗 0.1 Ω を含む): RC 低域(1 kΩ・1 µF)159 Hz で −3.07 dB・−44.5°、1590 Hz で −20.05 dB・−83.4°、反転増幅 20.00 dB。**盤から**: `stages/labSweep.ts` の `sweepNetlist(stage, board, sourceId, hz): { netlist; probes }`(信号源の `params` を `{ ...params, wave: 'sine', hz, extra: undefined }` にして `evaluateBoard` と同じ手順。offset は残す)・`sweepSources(board)`(acSource の部品を並びの順に。名前は「信号源 N」)・`sweepBlocker(stage, board, sourceId)`(測れない理由。なければ null)・`sweepPoint`・`SWEEP_RANGES`(1 Hz〜1 kHz / 10 Hz〜10 kHz(既定 = 番号 1)/ 100 Hz〜100 kHz)・`SweepResult { freqs; probes: { db; phaseDeg }[]; labels }`・`addSweepPoint`。**測る流れ**: `screens/labSweep.ts` の `createLabSweep({ stage, getPresent, getView, onChange }): { input(): BodeInput; sources(); run(); key(); destroy() }`(play.ts が実験室だけ作り、`MeasureControllerOptions.labSweep` と `LabViewControlsOptions.sweep` に渡す)。「測る」で 1 点ずつ `setTimeout(0)` で計算し、結果は盤面(present の参照)・入力の信号源・範囲が同じ間だけ覚える(変わると `status: 'idle'` に戻る)。`LabGraphView` に `sweepInput`(信号源の並びの番号)・`sweepRange`・`bodeAxis: 'lin' | 'log'`・`bodePhase`(既定 0・1・対数・出す)、`GraphMode` に `'bode'`、`GRAPH_MODE_SHORT`(見出し行のボタンの短い表記。FFT・Bode)、`effectiveMode(view, probeCount, sourceCount)`(信号源 0 個の bode は波形)。`GraphModeButton.setSources(n)`。**描画**: `ui/graphBode.ts` の `renderBodeGraph(svg, input)`(`GraphInput.bode?: BodeInput { status; done; total; result; blocker; range; onRun }`、`kind: 'bode'`)。上 2/3 が利得 dB(`gainRange` で 10 dB か 20 dB ごと)、下 1/3 が位相(−180〜180°、90° ごと。「位相」が「出さない」なら利得だけ)。真ん中に「測る」(`g.g-bode-run`)・「測っています 12/31」。見えている測定点ごとに線と点(`.g-bode-dot`)、凡例は押すと隠す。タップ・なぞると縦線と読み `bodeReadout`(「158 Hz −3.06 dB −44.4°」)。「表示」ポップアップ(`screens/labBodeControls.ts` の `createBodeControls`)に周波数特性のときだけ「入力」「範囲」「軸」「位相」の行(入力が正弦波でなければ「正弦波にして測ります」)。時間・電圧の行は使えない。`graphCursor`・水平カーソル・ホイールは bode では働かない。

- **T132 実装済み**(仕上げ): 上の項目はすべて実装済み。spec.md に 3.14 の節を足した。次回以降に回したもの: 「学ぶ」タブ(パズルの章ごとに対応する学習)。
- **T133 実装済み(手直し。T132 のあとに見つかった 4 点)**: スペクトル・周波数特性の間は「試し」の札を隠す(試しの線を描かず、縦軸の上端の目盛りと重なるため)。凡例を押して描き直しても焦点を同じ測定点の項目に戻す(`data-probe`)。周波数特性の間は「測定」を `disabled`。実験室の信号源のシートに「足す波」(大きさ・速さ。`extra`)の行を足し、初めて選んだときの速さは `defaultExtraHz(hz)`(`LAB_HZS` のうち hz × 10 以上で最小、なければ 5000)。`withExtraAmplitude(params, amplitude | null)`(null で `extra` を持たない形)・`withExtraHz` も `lab.ts`。

### 第 8 回の改善(フェーズ 3.15、T134〜T140)

2026-12-01 に、ユーザーの要望(3 項目)と Opus の意見を受けて決めた。ユーザーは Opus の「おすすめの範囲」を採った。「学ぶ」タブは次回以降。数値は Opus の試作の実測(`src/sim` の写しに雑音を足した小さなスクリプト)。各チケットで実装したら、上の各節も書き換え、ここに「実装済み」と書く。

- **焼けた時刻と熱い部品**(T134。実装済み): `Burn.atS` は、窓の移動平均が限度を初めて超えた時刻。始まる前は 0 とみなすので、抵抗なしの LED は 0.007 秒で焼ける。`Hot` は限度の 70%(`BURN_HOT_RATIO`)以上・100% 以下の部品。`partHeat` が `{ burned; hot }` を返し、`Evaluation.hot` に入る。合否と、焼けたかどうかの判定は変えない。焼けたあとの計算も、焼けていない扱いのまま。
- **焼ける見せ方を再生の時刻に合わせる**(T135。実装済み): 次の 3 つを、盤の時刻(再生中は `view.t`、ほかは観測時間の終わり)が `atS` に届いたときに付ける。
  - 部品の `.burned`(電位の層の `.pot-body` にも)
  - 煙
  - 熱い印 `.hot`(橙色のにじみと波線。`--hot`)

  焼けた LED は光らない(`ledGlows` が評価の `burned` と時刻で除く)。シークバーで戻すと外れる。盤を変えたらすぐ全部外す。
- **グラフの焼けた印**(T136。実装済み): 波形のグラフに、いちばん早い `atS` の縦線「焼けた(LED)」を引く(`g-burn-mark`、`--warn` の破線)。`graphMarks.ts` の `burnMark(burned)`・`appendBurnMark`(スイッチのラベルと重なるときは 1 段上げる)・`showBurnMarksAt(svg, t)`(`data-t` が t より後なら `hidden`)。測定の線(solid・reserve)だけで、試しと ghost では出さない。`measureController` が `onTime`・`onClose`・測定開始・描き直しのたびに時刻を合わせる。`KIND_NAME` は `burn.ts` から export。
- **LED の光**(T137。実装済み): 光の層を、電位の色・電流の流れの層より上に描く。外側のにじみ(`--led-glow`)と白に近い芯(`--led-core`)の 2 重にし、光っている LED の三角も塗る。原因は、光の赤が電位の「高い」の赤と同じ色で、層も下にあったこと。
- **雑音の信号源**(T138。実装済み): `Wave` に `'noise'`、`SourceParams.seed` を足す。`sim/noise.ts` の `bandNoise(seed, amplitude, hz, t)` は、間隔 1/(4·hz) の正規乱数を直線でつないだ雑音で、実効値は amplitude/3(ほとんどが ±amplitude に入る)。t と seed だけで決まるので、細かく計算し直しても・共有しても同じ波になる。
- **熱雑音**(T139。実装済み): 実験室の設定 `LabSettings.noise?: true` → `StageDef.thermalNoise?: true`(`labStageFor`。lab の面だけ。自作の問題は外す)→ `SimOptions.thermalNoise?: { seed; kelvin? }`(`evaluateBoard`・`refineLabWindow` が seed 1 で渡す。sweep・target・部品カードは渡さない)。`sim/noise.ts` の `BOLTZMANN`・`thermalSources(elements, thermal, dt)`。抵抗(elements の添字 j、ohms > 0)ごとに列 `mix32(seed + imul(j+1, 0x9e3779b9))`、ステップ n の並列電流源 `i = √(2kT/(R·dt)) · noiseGauss(stream, n)` を `stampCurrent(a, b, i)` で書く。記録する抵抗の電流は `(v_a − v_b)/R + i`。刻みを変えると波形の大きさは √(1/dt) で変わるが、密度は変わらない。設定のシートに「熱雑音」の行(`labSettingsSheet.ts`)。
  - 抵抗ごとに、並列の電流源 `√(2kT/(R·dt))·N(0,1)` を置く(T = 300 K、ステップごとに乱数を引く)。
  - 試作では、+ 入力を 1 MΩ で GND につないだ 1001 倍の非反転増幅で、dt 1e-5 のとき出力が約 28 mV rms。
  - 自作の問題・周波数特性・目標の計算では使わない。

- **T140 実装済み**(仕上げ): 上の項目はすべて実装済み。spec.md に 3.15 の節を足した。`stages/validate.ts` を `validateParse.ts`(JSON の読み取り部品)・`validateCheck.ts`(整合性の検査)・`validate.ts`(`validateStage`)に分けた。次回以降に回したもの: 「学ぶ」タブ、雑音を使う面、平均化、ヒューズ。

### 第 9 回: 学ぶ(フェーズ 3.16、T141〜T145)

2026-12-01 に、ユーザーの要望(中学のオームの法則からスモールステップで学び、パズルが解けるようになる)を受けて決めた。ユーザーは Opus の「おすすめ」をすべて採った。各チケットで実装したら、上の各節も書き換え、ここに「実装済み」と書く。

- **入口と縛り**: ホームの上に「パズル | 学ぶ」の切り替え。単元はいつでも開け、面の解放とは関係しない(縛らない)。パズルからは、ワールドの見出しとヒントのシートから関係する単元へ行ける(T145)。
- **段階的に作る**: 今回は仕組みと第 1 章「電気の基本」(8 単元)だけ。第 2 章以降(時間で変わる・交流と整流・コイル・半導体・オペアンプ・調べる・増幅・論理)は、ユーザーが第 1 章を触ってから。
- **中身は Opus が書く**: `src/learn/data/chapter1.json`(単元の文)と `src/learn/data/lesson801.json`〜`lesson809.json`(単元の面)は Opus が書いて置いた。面の想定解の合格・間違いの不合格・「動かす」の数値は、Opus が今のパイプライン(`validateStage` → `evaluateBoard`)で確かめた実測(T141 の「テスト」)。値は E24 の抵抗だけ(`allowedValues` も)。
- **ごほうび**: 単元を初めて修了すると 5 コイン(`LESSON_REWARD`)。面の初クリアは 20。
- **単元の面**: id 800〜899(`StageDef.lesson: true`)。手持ちを使わず(`isInventoryFree`)、記録・コインに入れず、盤面も保存しない。`allStages()` に入れない。遊ぶときは `setDynamicStage` で登録する。第 1 章は 801〜809(801 電池の直列・802 輪を閉じる・803 抵抗と電流(動かす)・804 0.9 mA・805 直列の電圧(動かす)・806 6 V の分圧・807 並列で 18 mA・808 抵抗と熱(動かす)・809 3 本の直列と断線(動かす))。
- **T142 実装済み**(画面: 一覧・text・choice・number・まとめ。8.15)。
- **T143 実装済み**(図と「動かす」カード。8.15)。
- **T144 実装済み**(「組む」カードと単元の面を遊ぶ。8.15)。
- **T145 実装済み**(ワールドの見出しとヒントのシートからのつなぎ、文書。8.15)。次回以降に回したもの: 第 2 章以降の中身、単元の途中の保存、図の上の電位の色。
- **T141 実装済み**(データと判定。純粋): `src/learn/` に型・検証・答え合わせ・「動かす」の読み値・修了の記録。`StageDef.lesson`・`SaveData.learned`。画面は T142〜。
- **型**(`src/learn/types.ts`。T141):

```ts
export interface ChapterDef {
  id: number;            // 1 から。「第 1 章」
  title: string;         // "電気の基本"
  lead: string;          // 一覧に出す一文
  worlds: number[];      // 見出しに「学ぶ」を出すワールドの id(T145)
  lessons: LessonDef[];
}
export interface LessonDef {
  id: string;            // "c1-ohm"(全章で重ならない。セーブの learned に入る)
  title: string;
  lead: string;
  cards: LessonCard[];
  summary: string[];     // まとめ(1〜4 行)
  stages: number[];      // 「これで解ける」面の id(空でもよい)
}
export interface LessonFigure { stage: number; show: 'fixed' | 'reference' }   // 単元の面の盤を図にする
export interface TweakOption { label: string; value?: number; remove?: true }    // value か remove のどちらか
export type LessonCard =
  | { kind: 'text'; body: string[]; figure?: LessonFigure }
  | { kind: 'choice'; question: string; figure?: LessonFigure; options: { label: string; correct?: true; why: string }[] }
  | { kind: 'number'; question: string; figure?: LessonFigure; unit: string; answer: number; tolerance?: number; hint: string; explain: string }
  | { kind: 'tweak'; stage: number; part: string; prompt: string; options: TweakOption[] }
  | { kind: 'build'; stage: number; prompt: string };
```

- **カードの済み方**(T142〜T144): text は出したら、choice は正解を選んだら、number は正解か「答えを見る」で、tweak は 2 つ以上の選択肢を試したら、build は単元の面に合格したら済む。済むまで「次へ」は押せない。最後のカードの次がまとめの画面で、そこで修了を記録する。単元の途中の位置は保存しない(入り直すと最初から)。
- **数値の答え**: 相対誤差 2%(`tolerance` で変えられる)まで正解。全角の数字も読む(`parseNumberInput`)。

### 第 10 回: 学ぶの図とメリハリ(フェーズ 3.17、T146〜T149)

2026-12-01 のゲート 22 で、ユーザーから「文の内容と順序は良いが、図が少なく文字だけで分かりにくくつまらない。大事な所も同じ字でメリハリがない。問いにも図がほしい」。Opus の改善案(書式・図の種類を増やす・中身の書き直し・水のたとえの挿し絵)をユーザーがすべて採った。

- **中身は Opus が書いた**: 書き直した第 1 章は `src/learn/data/next/chapter1.json`(T146 が `data/chapter1.json` に置き換える)。挿し絵は `src/learn/illust/*.svg`(10 枚)。回路の図の盤(`set`・`remove` のあと)は、数値を重ねるものも含めてすべて `evaluateBoard` で issues なしと確かめた。単元の面(`lesson801〜809.json`)は変えていない。
- **すべてのカードに見出し**(`title`。24 文字まで)。`text`・`choice`・`number` には図が必ずある(カードの `figure` か、選択肢すべての `figure`)。これはデータのテストで守る。
- **書式**: 文の中の `**語**` は強調(色付きの太字)。`body`・ブロックの `text`・`question`・`prompt`・`why`・`hint`・`explain`・`summary` で使える(`label`・`title`・`caption` では使わない)。`**` は 1 つの文字列の中で対にする。`body` には文のほかにブロック(式の箱・ポイント・注意)を置ける。
- **図は 3 種類**: 回路の図(単元の面の盤。数値・電位の色・電流の流れ・吹き出しを重ねられる)、高さの図(電圧の階段)、挿し絵(SVG)。選択肢にも図を付けられる(A・B の回路から選ぶ)。
- **型**(`src/learn/types.ts`。T146 で入れ替える):

```ts
/** 文 1 つ(`**語**` で強調)か、ブロック */
export type LessonBlock =
  | string
  | { kind: 'formula'; text: string; caption?: string } // 式の箱(text は大きく。caption は上に小さく)
  | { kind: 'point'; text: string }                     // ポイント
  | { kind: 'warn'; text: string };                     // 注意

/** 吹き出し。part(部品の id。部品の真ん中)・marker(印の名前)・x と y(格子の点。外した部品の場所など)のどれか 1 つ */
export interface FigureCallout { part?: string; marker?: string; x?: number; y?: number; text: string }

export interface CircuitFigure {
  kind: 'circuit';
  stage: number;                  // 単元の面
  show: 'fixed' | 'reference';    // 固定部品と固定の配線だけ / 想定解
  set?: Record<string, number>;   // 部品の id → 値(固定でない部品は面の allowedValues にある値)
  remove?: string[];              // 外す部品の id(配線は残す)
  readings?: true;                // 面の probes の値の札(電流計のそば「電流 9.00 mA」、印のそば「OUT 6.00 V」)
  currents?: true;                // 配線の電流の札(遊ぶ画面の T86 と同じ矢印と値)
  potential?: true;               // 電位の色(T85 と同じ)
  flow?: true;                    // 電流の流れ(T66 と同じ動く破線)
  highlight?: string[];           // 目立たせる部品の id
  callouts?: FigureCallout[];     // 1〜3 個
  caption?: string;               // 図の下の一文
}
export interface LevelsFigure {
  kind: 'levels';
  points: { label: string; v: number; hide?: true }[]; // 2〜5 個。左から順に段を描く。v ≥ 0 [V]。hide は値を「?」で出す
  steps?: string[];               // 隣どうしの段の間の説明(points.length − 1 個。'' はその間に出さない)
  caption?: string;
}
export interface IllustFigure { kind: 'illust'; name: string; alt: string; caption?: string } // src/learn/illust/<name>.svg
export type LessonFigure = CircuitFigure | LevelsFigure | IllustFigure;

export type LessonCard =
  | { kind: 'text'; title: string; body: LessonBlock[]; figure?: LessonFigure }
  | { kind: 'choice'; title: string; question: string; figure?: LessonFigure;
      options: { label: string; correct?: true; why: string; figure?: LessonFigure }[] } // figure は全部の選択肢にあるか、どれにもないか
  | { kind: 'number'; title: string; question: string; figure?: LessonFigure; unit: string; answer: number; tolerance?: number; hint: string; explain: string }
  | { kind: 'tweak'; title: string; stage: number; part: string; prompt: string; options: TweakOption[] }
  | { kind: 'build'; title: string; stage: number; prompt: string };
```

- **T146 実装済み**(見出し・書式・新しい型と検証・`data/chapter1.json` の置き換え。8.15)。
- **T147 実装済み**(回路の図の大きさ・数値の札・電流の札・電位の色・流れ・強調・吹き出し。8.15)。
- **T148 実装済み**(高さの図と挿し絵。8.15)。
- **T149 実装済み**(選択肢の図と第 1 章の通し。8.15)。次回以降に回したもの: 第 2 章以降の中身、単元の途中の保存。
- **挿し絵の SVG**: `viewBox` の幅は 320。色は属性で書かず、クラスで塗る(ライトとダークの両方で読めるように)。塗り `il-f-ink`(文字の色)・`il-f-dim`(薄い文字)・`il-f-soft`(`--surface-2`)・`il-f-card`(`--surface`)・`il-f-water`・`il-f-flow`・`il-f-hot`(`--hot`)・`il-f-high`(`--pot-high`)・`il-f-accent`・`il-f-burnt`・`il-f-none`、線 `il-s-ink`・`il-s-dim`・`il-s-line`(`--border`)・`il-s-water`・`il-s-flow`・`il-s-hot`・`il-s-high`・`il-s-accent`。新しい変数(`base.css`): `--il-water`(ライト `#a9d4f5`・ダーク `#2c5f86`)・`--il-flow`(`#1f5fe0`・`#9cc7ff`)・`--il-burnt`(`#2a2622`・`#07080a`)。線の太さ・文字の大きさは SVG の属性(`stroke-width`・`font-size`)。文字の書体はページから引き継ぐ。`id` と `<marker>` は使わない(矢じりは多角形)。

### 第 11 回: 学ぶの第 2 章と時間の図(フェーズ 3.18、T150〜T154)

2026-12-02 のゲート 23 で、ユーザーから「第 1 章はかなり良い。この方向で」。Opus が第 2 章以降の計画(`docs/learn-roadmap.md`。9 章・49 単元・フェーズ 3.18〜3.22)を出し、ユーザーが採った。各チケットで実装したら、上の各節も書き換え、ここに「実装済み」と書く。

- **中身は Opus が書いた**: 第 2 章「スイッチとコンデンサ」(4 単元)は `src/learn/data/chapter2.json`、単元の面は `lesson810.json`〜`lesson814.json`、挿し絵は `src/learn/illust/tank-fill.svg`・`tank-pipe.svg`・`tank-drain.svg`。面の想定解の合格・間違いの盤の不合格・波形の数値は、Opus が今のパイプライン(`validateStage` → `evaluateBoard`)で確かめた実測(T150 の「テスト」)。中身(文・数値)を変えたくなったら、止めてユーザーに確認する。
- **単元の面の id**: 章ごとに 10 個ずつ。第 1 章 801〜809、第 2 章 810〜819、…、第 10 章 890〜899。第 2 章は 810(スイッチの時刻)・811(スイッチ 2 つの階段)・812(コンデンサにためる。電流計つき)・813(時定数を合わせる)・814(ためて、出す。切替スイッチ)。
- **時間で変わる図**: 第 1 章の図は「最後の時刻の値」だけだった。第 2 章からは時間で変わるので、**波形の図**(`kind: 'wave'`)と、**「動かす」の波形**(`tweak` の `view: 'wave'`)を足す。スイッチの時刻を変える「動かす」のために、選択肢に `flips` を足す。
- **型**(`src/learn/types.ts` に足す。T150):

```ts
/** 波形の図の印。t だけ: 縦の破線(上に文字)/ v だけ: 横の破線(右に文字)/ 両方: 点と、軸までの破線(点のそばに文字) */
export interface WaveMark {
  t?: number;     // 時刻 [s]。0〜durationS
  v?: number;     // 値。電圧は V、電流は A(図では mA で書く)
  text: string;   // 16 文字まで。強調なし
}
export interface WaveFigure {
  kind: 'wave';
  stage: number;                  // 単元の面
  show: 'fixed' | 'reference';    // 回路の図と同じ(盤の作り方は figureBoard と同じ)
  set?: Record<string, number>;
  remove?: string[];
  probes?: string[];              // 描く測定点の label(面の probes の label)。省くと全部。電圧と電流を混ぜない
  marks?: WaveMark[];             // 0〜4 個
  caption?: string;
}
export type LessonFigure = CircuitFigure | LevelsFigure | IllustFigure | WaveFigure;

/** value・remove・flips・hz のどれか 1 つ。flips はスイッチ・切替スイッチの切り替える時刻(timing は { start: 0, flips })。hz は交流電源の周波数(T156) */
export interface TweakOption { label: string; value?: number; remove?: true; flips?: number[]; hz?: number }

// tweak のカードに足す(どちらも省略できる)
//   view?: 'readings' | 'wave'   省略は 'readings'(第 1 章のまま: 最後の時刻の読み値と熱)
//   probe?: string               view が 'wave' のときだけ。描く測定点の label。省くと面の最初の測定点
```

- **検証**(T150。今の検証の作法どおり、理由つきの Error): wave の `stage` は単元の面、`probes` の各 label は面の測定点にある、選んだ測定点の種類(電圧・電流)がそろう(省いたときは面の全部の測定点でそろう)、`marks` は 0〜4 個で `t` と `v` の少なくとも一方、`t` は 0〜durationS、`text` は 1〜16 文字。tweak の選択肢は value・remove・flips のちょうど 1 つ、flips は部品が switch か spdt で `timingProblem({ start: 0, flips }, durationS)` が null。`view` は 'readings' か 'wave'、`probe` は `view: 'wave'` のときだけで、面の測定点にある。
- **章の一覧**(T153): 章が増えるので、章ごとの修了数と畳み。ワールドの見出しの「学ぶ」は、章が複数あっても 1 つ。

**T150 実装済み**: 型(`WaveMark`・`WaveFigure`・`TweakOption.flips`・tweak の `view`・`probe`)は `src/learn/types.ts`、検証は `validate.ts`(`wave`・`editFields`)と `chapters.ts`(`tweakOption`)。`stages.ts` に 810〜814、`allChapters()` に `chapter2.json`。`figureBoard` は `CircuitFigure | WaveFigure` を受ける。`tweakBoard` は `flips` を部品の `timing: { start: 0, flips }` にする。計算は `src/learn/wave.ts`: `WAVE_POINTS`(301)・`WaveLine`・`WaveData`・`waveFigureData(stage, fig)`・`tweakWaveData(stage, card)`(どちらもメモ化)・`waveYRange(lines, marks?)`。`figureEl` の wave は T151 で `waveFigureEl` に置き換え済み。

**T151 実装済み**: `src/ui/learnWave.ts`: `waveSvg({ durationS, times, lines: WaveSvgLine[], range, marks?, label? })`(線は何本でも。`style` 'main'/'sub'/'faint'、`color` 0〜2 = `--out`・`--out-2`・`--out-3` で遊ぶ画面と同じ色と線種)・`waveLegendEl(lines)`(`ul.wave-legend`)・`waveFigureEl(fig)`(`figure.learn-figure.learn-wave`)。viewBox は 320×192(`learnWavePlace.ts` の `WAVE_W`・`WAVE_H`・`WAVE_PLOT`・`WAVE_FONT`=13)で、スマホ幅で文字 約 13 px、PC は `max-width: 400px`(文字 16 px 止まり)。純粋な部分は `ui/learnWavePlace.ts`: `placeMarkTexts(marks, { px, py }, plot, width, font, avoid?)`(端なら反対側へ・重なれば 16 px ずつ下げる。t と v の両方を持つ点の印は、右上・右下・左上・左下の順に、図に収まり `avoid`(線の点列。T154)に触れない最初の場所)・`timeTicks(durationS)`(3 秒は 0.5 秒刻みの 7 本)・`valueTicks(lo, hi, kind)`(電流は mA 表記、value は A のまま)。CSS は `styles/learnWave.css`(クラス `wv-*`)。

**T152 実装済み**: `view: 'wave'` の「動かす」は `ui/screens/learnTweakWave.ts` の `tweakWaveCard(stage, card)`(`{ el, show(roles) }`。縦軸は `waveYRange` で全選択肢に固定、線の名前は下の凡例)。線の見せ方は純粋な `waveRoles(count, tried, current, done)`(`learnTweakModel.ts`。'main' / 'faint' / null)。読み値と熱の札は出さない。

**T153 実装済み**: 章の畳みと `worldLearnTarget`(上の「章の一覧」と 8.15 の T153)。

**T154 実装済み**: 第 2 章を通しで確かめ、直したのは点の印の置き場所だけ(`placeMarkTexts` の `avoid`)。`docs/spec.md` に第 2 章・波形の図・章の畳みを書き、フェーズ 3.18 は完了。

### 第 12 回: 学ぶの第 3 章「交流と整流」(フェーズ 3.19、T156〜T157)

2026-12-02 のゲート 24 の確認(「とても良い」)と T155 のあと、Opus が `docs/learn-roadmap.md` の第 3 章を書いた。各チケットで実装したら、上の各節も書き換え、ここに「実装済み」と書く。

- **中身は Opus が書いた**: `src/learn/data/chapter3.json`(5 単元: 3-1 交流 `c3-ac`・3-2 ダイオード `c3-diode`・3-3 半波整流 `c3-halfwave`・3-4 なめらかにする `c3-smooth`・3-5 全波整流とブリッジ `c3-bridge`)、単元の面 `lesson820.json`〜`lesson829.json`、挿し絵 `src/learn/illust/ac-water.svg`・`check-valve.svg`・`tank-smooth.svg`。数値は Opus が今のパイプライン(`validateStage` → `evaluateBoard`)で確かめた実測(T156 の「テスト」)。中身(文・数値)を変えたくなったら、止めてユーザーに確認する。
- **単元の面**(第 3 章は 820〜829 の 10 個を全部使う): 820 交流を見る(交流 5 V・10 Hz と 1 kΩ。図と「動かす」だけ)・821 交流を分ける(5 Hz。抵抗 1 本を置く「組む」)・822 ダイオードの向き(電池 5 V・ダイオード・1 kΩ・電流計。「組む」)・823 逆向きのダイオード(図だけ)・824 半分だけ通す(半波整流の「組む」)・825 なめらかにする(1000 µF を置く「組む」)・826 負の半分も使う(ブリッジの右上の 1 個を置く「組む」。観測 0.325 秒で、最後の時刻が + の山)・827 全波をなめらかに(図だけ)・828 逆向きの半波整流(図だけ)・829 ブリッジの負の半分(図だけ。観測 0.275 秒で、最後の時刻が − の山。電流の流れの図で − のときの道を見せる)。「図だけ」の面は全部が固定部品で、想定解は空(そのままで合格する)。
- **「動かす」で交流電源の周波数を変える**(T156。実装済み。`chapters.ts` の `tweakOption`・`tweak.ts` の `tweakBoard`・`wave.ts` の `waveYRange`・第 3 章は `allChapters()` と `stages.ts` の `RAW` に登録済み): 選択肢に `hz` を足す。

```ts
/** value・remove・flips・hz のどれか 1 つ。hz は交流電源(acSource)の周波数 [Hz](params の hz だけを替える) */
export interface TweakOption { label: string; value?: number; remove?: true; flips?: number[]; hz?: number }
```

- **T157 実装済み**(通しと仕上げ。データ・単元の面・挿し絵は変えていない): 第 3 章を、スマホ・PC(幅 1100)・ダークで通し、5 つの「組む」を想定解で合格させた。直したのは 3 点。(1) `placeMarkTexts` の文字の箱を字の高さに合わせて詰めた(`boxOf`: 上 0.9・下 0.15 font)ので、近い 2 本の横線の印(「3.99 V」「3.66 V」)が、時刻の印と 1 行ずれて線にかぶることがなくなった。(2) `src/ui/learnLabelFit.ts` の `spreadLabelLines(svg, font)`: 回路の図で文字が大きくなると、2 行の値の文字(交流電源の「交流」と「±5 V・10 Hz」)の行が重なるので、行の間を font に合わせて広げる。(3) 同じファイルの `dropCoveredLocks(svg, font)`: 大きくなった値の文字(1 mF など)に、隣の部品の鍵の印がかかったら、その鍵を外す。どちらも `learnCircuit.ts` の `applyFont` から呼ぶ。
- **検証**(T156。今の作法どおり、理由つきの Error): 選択肢は value・remove・flips・hz のちょうど 1 つ。hz は部品が acSource で、0 より大きく 1000 以下。
- **負の値の縦軸**(T156): 交流の線は 0 V より下に行く。`waveYRange` は、lo が 0 より小さいときは下にも上と同じ 1 割(余白を足す前の幅 hi − lo の 1 割)の余白を足す(線が下の枠に付かない)。lo が 0 のときは今のまま。

### 第 13 回: 学ぶの第 4 章「波の形を変える」(フェーズ 3.20、T159〜T160)

2026-12-02 のゲート 25 の確認(第 3 章と T158 とも良好)のあと、Opus が `docs/learn-roadmap.md` の第 4 章を書いた。各チケットで実装したら、上の各節も書き換え、ここに「実装済み」と書く。

- **中身は Opus が書いた**: `src/learn/data/chapter4.json`(5 単元: 4-1 可変抵抗 `c4-pot`・4-2 方形波 `c4-square`・4-3 角を丸める(ローパス)`c4-lowpass`・4-4 とげを作る(ハイパス)`c4-highpass`・4-5 分圧とローパス `c4-divlow`)、単元の面 `lesson830.json`〜`lesson837.json`、挿し絵 `src/learn/illust/pot-slider.svg`・`tap-onoff.svg`・`membrane.svg`。数値は Opus が今のパイプライン(`validateStage` → `evaluateBoard`)で確かめた実測(T159 の「テスト」)。中身(文・数値)を変えたくなったら、止めてユーザーに確認する。
- **単元の面**(第 4 章は 830〜837): 830 つまみで分ける(9 V と可変抵抗 10 kΩ を縦に置く「組む」。a が GND なので OUT = 9 V × setting、想定解 33.3%)・831 容量を回す(5 V・0.2 秒で閉じるスイッチ・10 kΩ・可変コンデンサ 100 µF。図と「動かす」だけ)・832 方形波を作る(切替スイッチを置いて 0.5・1・1.5 秒に切り替える「組む」)・833 信号源の方形波(0〜5 V・1 Hz と 1 kΩ。図と「動かす」だけ)・834 角を丸める(10 kΩ のあとに 10 µF を置く「組む」。τ = 0.1 秒)・835 とげを作る(10 µF のあとに 4.7 kΩ を置く「組む」。τ = 47 ms、OUT は ±4.9 V)・836 分けてから丸める(0〜6 V の方形波・上 10 kΩ・10 µF に下の抵抗 10 kΩ を置く「組む」。τ = 5 kΩ × 10 µF = 50 ms)・837 分けるだけ(836 からコンデンサを除いた図だけの面)。838・839 は空き。「図だけ」の面は全部が固定部品で、想定解は空(そのままで合格する)。
- **固定部品は図の `remove` で外せない**: `evaluateBoard` は欠けた固定部品を `withStageFixtures` で足し戻す。図で固定部品を除いた盤を見せたいときは、別の図だけの面を作る(837)。
- **「動かす」で可変抵抗・可変コンデンサのつまみを変える**(T159。実装済み: `chapters.ts` の `tweakOption`・`tweak.ts` の `tweakBoard`。第 4 章は `allChapters()`、面 830〜837 は `stages.ts` の `RAW` に登録済み): 選択肢に `setting` を足す。

```ts
/** value・remove・flips・hz・setting のどれか 1 つ。setting は可変抵抗・可変コンデンサ(adjustable)のつまみ 0〜1(0.001 刻み。value はそのまま) */
export interface TweakOption { label: string; value?: number; remove?: true; flips?: number[]; hz?: number; setting?: number }
```

- **検証**(T159。今の作法どおり、理由つきの Error): 選択肢は value・remove・flips・hz・setting のちょうど 1 つ。setting は部品が `CATALOG[type].adjustable` で、0 以上 1 以下、`roundSetting(setting) === setting`。

- **T160 実装済み**(第 4 章の通しと仕上げ): `learnLabelFit.ts` の `labelRects(svg, font)` で、図の表示の範囲(`lessonBoardSvg`・`circuitFigureEl`)を大きくした値の文字まで広げる(部品の札の右端切れを直した)。`learnCircuitPlace.ts` の `leaderCrosses(board, pin, rect, texts?)` は値の文字(`scaledLabelRects`)にかかる引き出し線も横切るとみなす。

### 第 14 回: 学ぶの第 5 章「コイル」(フェーズ 3.21、T161〜T162)

2026-12-02 のゲート 26 の確認(第 4 章は良好)のあと、Opus が `docs/learn-roadmap.md` の第 5 章を書いた。各チケットで実装したら、上の各節も書き換え、ここに「実装済み」と書く。

- **中身は Opus が書いた**: `src/learn/data/chapter5.json`(6 単元: 5-1 コイルは電流を続けたがる `c5-coil`・5-2 切ると火花 `c5-spark`・5-3 LC で揺れる `c5-lc`・5-4 揺れが減る `c5-damp`・5-5 LC で細かい波を取る `c5-lcfilter`・5-6 静かな電源(π 型)`c5-pi`)、単元の面 `lesson840.json`〜`lesson847.json`、挿し絵 `src/learn/illust/flywheel.svg`・`water-hammer.svg`・`u-tube.svg`。数値は Opus が今のパイプライン(`validateStage` → `evaluateBoard`)で確かめた実測(T161 の「テスト」)。中身(文・数値)を変えたくなったら、止めてユーザーに確認する。
- **単元の面**(第 5 章は 840〜847): 840 電流はゆっくり(5 V・0.2 秒で閉じるスイッチ・電流計・100 Ω の下に 10 H を置く「組む」。τ = 0.1 秒、測定は電流とコイルの上の電圧)・841 火花を止める(5 V・1 秒で切れるスイッチ・10 H・100 Ω。GND からスイッチとコイルの間の点へダイオードを置く「組む」。`dtS` 2e-4 で、ダイオードなしは `spark` が約 2500 V)・842 揺れる(5 V と 10 Ω で 0.5 秒までためて切替スイッチで 10 H へ。100 µF を置く「組む」。約 5 Hz)・843 揺れが減る(842 に 100 µF を固定し、コイルと GND の間に 100 Ω を置く「組む」)・844 細かい波を取る(4 Hz・±2 V に 50 Hz・±1 V が混ざった信号源・1 H・負荷 100 Ω。100 µF を置く「組む」)・845 抵抗で取ると(844 のコイルを 100 Ω、コンデンサ 100 µF を固定した図だけの面)・846 静かな電源(交流 ±6.5 V・10 Hz・ブリッジ・1000 µF・1 H・負荷 220 Ω。2 個目の 1000 µF を置く「組む」。判定はリップル 0.05 V 以内)・847 コンデンサ 1 個だけ(846 からコイルと 2 個目を除いた図だけの面。リップル約 0.5 V)。848・849 は空き。
- **パズルの面との違い**: 841 は面 17 の 9 V を 5 V にした(100 Ω が「熱い」にならないように。5-1 と同じ 50 mA)。846・847 は面 20 の負荷 1 kΩ を 220 Ω にした(波形の図は縦軸が 0 V を含むので、リップルが見えるように大きくした)。
- **新しい仕組みはない**: 「動かす」は value と remove(5-6 の「なし」)だけ、図も今の 4 種類だけ。T161 は登録とテストだけ。
- **T161 実装済み**: 第 5 章を `allChapters()` と `src/learn/stages.ts` の `RAW`(840〜847)に登録。テストは `src/learn/chapter5.test.ts`。
- **T162 実装済み**(通しと仕上げ): 図の文字の直しを `learnCircuit.ts` の `applyFont` に集めた。(1) `learnCircuitPlace.ts` の `markRects(markers, font)`(拡大した OUT などの印と、レール左の「GND」の文字・接地記号)を図の表示の範囲に入れる(`lessonBoardSvg`・`circuitFigureEl`)。(2) `learnLabelFit.ts` の `dodgeMarkers`(拡大した印のタグにかかる値の文字を上下へ)・`dodgeWires`(配線や隣の部品の記号にかかる値の文字を部品の反対側へ。反転できなければ 0.8 倍までの縮小 `shrinkToFit`)・`separateLabels`(値の文字どうしの重なりを縦にずらす)。避けるもの(`Obstacles` = 配線と部品の記号)は `learnCircuit.ts` の `obstaclesOf(board)`。

### 第 15 回: 学ぶの第 6 章「半導体」(フェーズ 3.22、T163〜T164)

2026-12-02 のゲート 27 の確認(第 5 章は良好)のあと、Opus が `docs/learn-roadmap.md` の第 6 章を書いた。各チケットで実装したら、上の各節も書き換え、ここに「実装済み」と書く。

- **中身は Opus が書いた**: `src/learn/data/chapter6.json`(5 単元: 6-1 LED を光らせる `c6-led`・6-2 電圧をそろえる(ツェナー)`c6-zener`・6-3 トランジスタはスイッチ `c6-switch`・6-4 トランジスタで大きくする `c6-amp`・6-5 ひとりでに揺れる `c6-astable`。カードは各 8 枚)、単元の面 `lesson850.json`〜`lesson857.json`、挿し絵 `src/learn/illust/overflow.svg`(あふれ口 = ツェナー)・`valve-lever.svg`(小さな水で大きな弁 = トランジスタ)・`shishi-odoshi.svg`(ししおどし = ひとりでに揺れる)。数値は Opus が今のパイプライン(`validateStage` → `evaluateBoard`)で確かめた実測(T163 の「テスト」)。中身(文・数値)を変えたくなったら、止めてユーザーに確認する。
- **単元の面**(第 6 章は 850〜857): 850 LED を光らせる(9 V・電流計・LED を固定し、間に抵抗を置く「組む」。680 Ω で 10.1 mA、100 Ω は 63.6 mA で LED が焼ける)・851 LED が逆向き(図だけ。0 mA)・852 揺れない 5 V(9 V の電池に ±1 V・10 Hz の交流・470 Ω を固定し、OUT と GND の間に 5.1 V のツェナーを逆向きに置く「組む」。測定は OUT と電源。判定は波形)・853 ツェナーが順向き(図だけ。OUT 約 0.87 V)・854 電気で動くスイッチ(9 V・0〜5 V・1 Hz の方形波・ベース 10 kΩ・コレクタ 1 kΩ・電流計 2 個を固定し、トランジスタを置く「組む」。測定は OUT・入力・ベース・コレクタ)・855 小さな揺れを大きく(面 24 の回路から結合コンデンサと負荷を除き、コレクタを OUT に。電池の + とコレクタの間に 4.7 kΩ を置く「組む」。OUT は約 5 V を中心に ±0.93 V)・856 ひとりでに揺れる(面 36 の回路でベースの抵抗を 47 kΩ に、2 つの配線も固定。10 µF を 2 個置く「組む」。周期約 0.68 秒。測定は OUT と右のベース)・857 揺れだけを取り出す(855 に 4.7 kΩ・10 µF・負荷 10 kΩ を固定した図だけの面。OUT は 0 V を中心に約 ±0.66 V)。858・859 は空き。
- **パズルの面との違い**: 852 の判定はリップルではなく波形(リップルの判定は測定点が 1 つだけなので、電源の線を並べられない)。855 は負荷をつなぐと倍率が Rc ∥ 負荷 ÷ Re に下がる(4.7 kΩ で約 3.2 倍)ので、単元の面は負荷なしで「倍率 ≈ コレクタの抵抗 ÷ エミッタの抵抗」をそのまま見せ、負荷つきは 857 と 6-4「揺れだけを取り出す」で「少し小さめ」と説明する。856 は面 36(22 kΩ・約 3 Hz)と違う 47 kΩ(約 1.5 Hz、面 25 と同じ)にした。
- **新しい仕組みは 1 つ**(T163): 「動かす」の `tweakReadings` の `heat` を、選んだ部品だけでなく盤のどの部品でも見る(6-1 で抵抗を小さくすると LED が焼ける)。既存の「動かす」で選んだ部品以外が熱い・焼けるものはない(Opus が全選択肢で確かめた)。図は今の 4 種類、「動かす」は value だけ。
- **気づいたこと**: 回路の図(`circuit`)・波形の図では LED の光は出ない(光るのは遊ぶ盤の `ledGlows` だけ)。文では「図で光る」と書かない。ripple の判定の面は probes が 1 つだけ(`validateStage`)。
- **T163 実装済み**: 第 6 章を `allChapters()` と `RAW`(850〜857)に登録。テストは `src/learn/chapter6.test.ts`。
- **T164 実装済み**(通しと仕上げ): (1) `learnWavePlace.ts` の `placeMarkTexts` は、値だけの印(横の破線の脇の文字)が波の線(`avoid`。点の間も 2 px ごとに調べる `segmentsHit`)に重なるとき、上下へ 6 px ずつずらして線に触れない高さを探す(6-4「半開きで使う」の「真ん中 1.55 V」)。(2) `learnCircuitPlace.ts` の `PIN_SHIFTS` に、近い順に ±6 マス×±4 マスまでの逃げ場を足した(6-5「2 個で互いに」の吹き出し「右のベースへ」が図の外の行に落ちず、図の左の余白に置かれる)。残った点: 6-1「抵抗で電流を決める」の「抵抗に 7 V」は LED のそばに出る(抵抗のまわりが混んでいる)、6-4 の「交流 1.35〜1.75 V」の文字を電池の配線が横切る、6-5「ベースが戻るまで」の「0.7 V で入る」は OUT の立ち上がりの縁と重なる(文字に縁取りがあり読める)。

### 第 16 回: 学ぶの第 7 章「オペアンプ」(フェーズ 3.23、T165〜T166)

2026-12-02 のゲート 28 の確認(第 6 章は良好)のあと、Opus が `docs/learn-roadmap.md` の第 7 章を書いた。各チケットで実装したら、上の各節も書き換え、ここに「実装済み」と書く。

- **中身は Opus が書いた**: `src/learn/data/chapter7.json`(6 単元: 7-1 オペアンプの約束 `c7-rule`・7-2 非反転増幅 `c7-noninv`・7-3 反転と足し算 `c7-inv`・7-4 積分 `c7-integ`・7-5 シュミットトリガ `c7-schmitt`・7-6 輪にして発振 `c7-osc`。カードは各 8 枚)、単元の面 `lesson860.json`〜`lesson869.json`、挿し絵 `src/learn/illust/seesaw.svg`(− を支点にしたシーソー = 反転増幅)・`steady-tap.svg`(いつも同じ量の蛇口 = 積分)・`thermostat.svg`(18 °C で入れ 22 °C で切る暖房 = シュミットトリガ)。数値は Opus が今のパイプライン(`validateStage` → `evaluateBoard`)で確かめた実測(T165 の「テスト」)。中身(文・数値)を変えたくなったら、止めてユーザーに確認する。
- **単元の面**(第 7 章は 860〜869 の 10 個を全部使う): 860 比べて振り切る(± 4 V・1 Hz の正弦波を +、1.5 V の電池を − に固定し、オペアンプを置く「組む」。電池は「動かす」で 1.5・3・5 V)・861 ついていく(出力を − に戻したボルテージフォロワ。図だけ)・862 3 倍にする(面 26 の回路で Rg 1 kΩ を固定し、Rf 2 kΩ を置く「組む」。10 kΩ だと ±9 V で頭が切れる)・863 上下を逆に 2 倍(入力側 10 kΩ を固定し、出力側 20 kΩ を置く「組む」)・864 2 つの波を足す(面 27 の回路で入力 2 の 20 kΩ と出力側 20 kΩ を固定し、入力 1 の 10 kΩ を置く「組む」)・865 まっすぐ上げ下げ(面 28 の回路で 10 µF を置く「組む」。OUT は 0〜約 −2.5 V の三角波)・866 オペアンプなしだと(865 と同じ方形波・10 kΩ・10 µF の RC ローパス。図だけ)・867 幅をつけて切り替える(面 29 の回路で入力側 10 kΩ を固定し、戻す 47 kΩ を置く「組む」)・868 輪にして揺らす(面 30 の回路を 15 列の盤で全部固定し、積分の入力の 10 kΩ を置く「組む」。約 2.3 Hz、判定は発振)・869 比べるだけだと(867 から戻す抵抗を除き、観測を 0.3 秒にした図だけの面。0 V の近くの細かい切り替わりを見せる)。
- **パズルの面との違い**: 867・869 の揺れは 0.5 V・60 Hz(面 29 は 0.3 V・50 Hz。50 Hz は 2 Hz の 25 倍で、0 V を横切る時刻と揺れの向きがいつもそろうので、比べるだけの回路でも何度も切り替わらない。面 29 の 1 つ目のヒントの「何度も切り替わってしまいます」は実際には起きない)。868 は観測 1.5 秒・判定 0.5 秒から(面 30 は 3 秒・1 秒から。図の波を詰めすぎないため)。
- **新しい仕組みはない**: 図は今の 4 種類、「動かす」は value だけ(固定部品の電池・抵抗・コンデンサの値も、面の `allowedValues` にあれば替えられる)。T165 は登録とテストだけ。
- **気づいたこと**: 固定部品は図の `remove` で外せないので、「輪を切る」図(7-6)は置く部品(積分の入力の抵抗 `p1`)を外して作った。印のタグは部品の端子の点に置くと三角の中の + − を隠すので、入力の印は 1 マス離した。
- **T167**: choice のカードに `answerFigure?: LessonFigure`(正解を選んだあと・`ctx.done` で戻ったときに、選択肢と理由の下の `div.learn-answer-figure` に出す)。7-4・7-6 は先頭の図を回路にし、波形を `answerFigure` に移した。
- **T165 実装済み**(登録とテスト): 第 7 章を `allChapters()` と `RAW`(860〜869)に登録。テストは `src/learn/chapter7.test.ts`。`learn.test.ts`・`chapter6.test.ts`・`stageSelect.test.ts` の数の期待を書き換えた(章 7、58 面、ワールド 5 に「学ぶ」)。新しい関数・型はない。
- **T166 実装済み**(通しと仕上げ): 6 単元を通して確かめた。`learnWavePlace.ts` の `placeMarkTexts` の値だけの印の逃げ場を最大 18 px(3 段)にし、下は軸の少し下(`plot.y1 + 8`)まで許す(7-5「22 kΩ では?」の「−4.1 V」が遠い上へ逃げず、線のすぐ下に出る)。


### 第 17 回: 学ぶの第 8 章「調べる」(フェーズ 3.24、T168〜T169)

2026-12-02 のゲート 29 の確認(第 7 章は良好)のあと、Opus が `docs/learn-roadmap.md` の第 8 章を書いた。各チケットで実装したら、上の各節も書き換え、ここに「実装済み」と書く。

- **中身は Opus が書いた**: `src/learn/data/chapter8.json`(5 単元: 8-1 箱の中の抵抗 `c8-ohm`・8-2 時間で容量を測る `c8-cap`・8-3 向きを変えて調べる `c8-diode`・8-4 波形で故障を追う `c8-trace`・8-5 2 つ入った箱 `c8-two`。カードは各 8 枚。`worlds: [6]`)、単元の面 `lesson880.json`〜`lesson889.json`、挿し絵 `src/learn/illust/sealed-pipe.svg`(壁の中の見えない管と分かっている管 = 分圧で抵抗を測る)・`two-way.svg`(箱を両側から押して比べる = 向きを変えて 2 回)・`upstream.svg`(川を上流へたどる = 波形で故障を追う)。8-5 は第 4 章の `membrane`(コンデンサの 2 つの顔)を使い回す。数値は Opus が今のパイプライン(`validateStage` → `evaluateBoard`)で確かめた実測(T168 の「テスト」)。中身(文・数値)を変えたくなったら、止めてユーザーに確認する。
- **単元の面**(第 8 章は 880〜889 の 10 個を全部使う): 880 箱の抵抗を測る(**箱**。中は 2.2 kΩ。9 V と面 44 と同じ配線を固定し、点線に 10 kΩ を置いて「答える」)・881 10 kΩ と並べる(9 V・10 kΩ と「箱の代わり」の抵抗の分圧。「動かす」で 1〜22 kΩ)・882 容量で速さが変わる(0〜5 V・1 Hz の方形波・1 kΩ とコンデンサ。「動かす」で 10〜1000 µF。100 µF で 0.1 秒に 63%)・883 抵抗なら(882 のコンデンサを 1 kΩ にした図だけの面)・884 速すぎる(**故障**。9 V・0.5 秒で閉じるスイッチ・10 kΩ・100 µF・電流計。R1 が中では 1 kΩ(`fault` の `value`)。閉じた直後 9 mA)・885 向きを調べる(**箱**。中は端子 1 から 2 へ流れるダイオード。点線に 1 kΩ、OUT 約 0.78 V)・886 3 つを比べる(15 列。9 V から 1 kΩ を通して、順向きのダイオード・逆向きのダイオード・100 µF の 3 列。図だけ。逆向きの列の印は札が重ならないよう 2 マス下)・887 揺れを追う(**故障**。面 43 と同じ π 型の平滑回路で、C1 が切れている。印は入力・抵抗の前・OUT。観測 2 秒・判定 1 秒から)・888 直列なら(方形波・1 kΩ・中の抵抗と 100 µF の直列。「動かす」で中の抵抗)・889 2 つ入った箱(**箱**。中は 2.2 kΩ と 100 µF の並列。方形波・点線に 1 kΩ。印は入力と OUT)。
- **パズルの面との違い**(答えをそのまま見せないため): 880 の箱は 2.2 kΩ(面 44 は 4.7 kΩ)、884 の値違いは抵抗(面 42 はコンデンサ)、885 のダイオードは 1 → 2 の向き(面 46 は 2 → 1)、887 の故障は C1(面 43 は C2)、889 は並列(面 47 は直列)。
- **単元の面で箱と故障を使う**(第 8 章が初めて): 型・検証・遊ぶ画面は今のままで動く(`validateStage` は `lesson` と `blackBox`・`fault` を一緒に許す。図は `evaluateBoard` が `withStageFixtures` で箱の中身を足し、`reference.repaired` で直した回路を解く。`show: 'fixed'` の図は直していない回路)。回路の図(`staticBoardSvg`)は箱を「?」の箱として描く。箱の面の判定は `answer` なので、`evaluateBoard` の `judge.passed` はいつも false(合否はヘッダーの「答える」→ `clears.answered` → 単元の面なら `returnToLesson`)。テストの「build の想定解が合格する」は、箱の面だけ「想定解に issues がなく、正解がちょうど 1 つ」を確かめる(T168)。
- **ワールド 6 の「学ぶ」**: `chaptersForWorld(6)` は第 1 章(`worlds: [1, 6]`。1-8 が面 40・42 に効く)と第 8 章。`worldLearnTarget` で、第 1 章が未修了なら第 1 章、修了なら第 8 章へ送る。
- **気づいたこと**: 学ぶの回路の図では、箱の端子の番号「1」「2」がスマホ幅でほとんど読めない(T169 で直した)。高さの図(`levels`)は 9 V の段の中で 0.8 V のような低い点を置くと、点の名前が GND の線にかかる(第 8 章では使わず、回路の図にした)。
- **T168 実装済み**(登録とテスト): 第 8 章を `allChapters()` と `RAW`(880〜889)に登録。テストは `src/learn/chapter8.test.ts`。`learn.test.ts` の「build の想定解が合格する」は箱の面(`stage.blackBox`)だけ、`issues` が空で正解の選択肢がちょうど 1 つ、に書き換えた。`progress.test.ts`・`chapter7.test.ts` の数の期待も更新(章 8、68 面、ワールド 6 は修了後に第 8 章)。新しい関数・型はない。
- **T169 実装済み**(通しと仕上げ): `learnCircuit.ts` の `applyFont` で、箱の端子 `g.blackbox-term` を印と同じ倍率(`markerScale * 0.8`、下限 1)で端子の点を中心に拡大し、番号「1」「2」を図で読めるようにした(遊ぶ盤の `blackBoxMark.ts` は変えない)。ほかの図・印・「組む」(箱 880・885・889、故障 884・887)は直しなしで通った。


### 第 18 回: 学ぶの第 9 章「増幅」(フェーズ 3.25、T170〜T171)

2026-12-02 のゲート 30 の確認(第 8 章は良好。説明の多い単元はカードが 8 枚を超えてよい)のあと、Opus が `docs/learn-roadmap.md` の第 9 章を書いた。各チケットで実装したら、上の各節も書き換え、ここに「実装済み」と書く。

- **中身は Opus が書いた**: `src/learn/data/chapter9.json`(8 単元: 9-1 ベースを持ち上げる `c9-bias`(11 枚)・9-2 電流はトランジスタが出す `c9-follower`(9)・9-3 揺れだけを出し入れする `c9-couple`(9)・9-4 倍率を上げる `c9-bypass`(10)・9-5 2 段にする `c9-twostage`(8)・9-6 PNP とプッシュプル `c9-pushpull`(13。「組む」が 2 枚)・9-7 差だけを大きくする `c9-diff`(9)・9-8 電圧の段と電流の段 `c9-power`(8)。`worlds: [7]`)、単元の面 `lesson870.json`〜`lesson879.json`、挿し絵 `src/learn/illust/headroom.svg`(3 つのタンクの水面の波 = 動作点)・`push-pull.svg`(+9 V から入れる弁と −9 V へ抜く弁 = プッシュプル)・`balance.svg`(てんびん = 差動増幅)。9-2 は第 6 章の `valve-lever` を使い回し、図は第 6 章の単元の面 854・855 も使う。数値は Opus が今のパイプライン(`validateStage` → `evaluateBoard`)で確かめた実測(T170 の「テスト」)。中身(文・数値)を変えたくなったら、止めてユーザーに確認する。
- **単元の面**(870〜879 の 10 個を全部使う。第 8 章が 880 台を使ったので 870 台。第 10 章は 890 台のまま): 870 ベースを持ち上げる(面 50 の並べ方。0 V が真ん中の 0.2 V・10 Hz、入口 10 µF、コレクタ 4.7 kΩ・エミッタ 1 kΩ を固定し、分圧の 22 kΩ・4.7 kΩ を置く。ベース 1.55 V、OUT は 5.04 V を真ん中に ±0.85 V)・871 エミッタフォロワ(面 51 と同じ回路で NPN を置く。負荷は「動かす」で 220 Ω〜10 kΩ)・872 結合コンデンサ(面 52 の並べ方で 870 の値。入口と出口の 10 µF を置く。つなぐ先 10 kΩ で OUT ±0.57 V。観測 2 秒・判定 1 秒から)・873 バイパス(エミッタ 220 Ω + 820 Ω、0.05 V の入力。820 Ω に並べる 1000 µF を置く。OUT ±0.63 V。観測 3 秒・判定 2 秒から)・874 2 段(17 列。面 54 の並べ方で、各段は 873 と同じ。段の間と出口の 10 µF を置く。0.01 V → ±1.07 V。3 秒・2 秒から)・875 PNP の上側のスイッチ(面 55 の並べ方。ベース 22 kΩ、負荷 1 kΩ と LED。PNP を置く)・876 プッシュプルのひずみ(面 56 の並べ方で、2 つのベースを入力にじかに。NPN・PNP は想定解の部品にしてあり、図の `remove` で片方を外す。図だけ)・877 プッシュプル(ベースの抵抗 4.7 kΩ を固定し、ダイオード 2 個を置く)・878 差動増幅(17 列。面 57 の並べ方。入力 1 は 0.2 V・2 Hz の信号に 0.3 V・10 Hz の雑音、入力 2 は同じ雑音。エミッタ 470 Ω ずつ。まとめた先の 10 kΩ を置く。2 秒・1 秒から)・879 パワーアンプ(17 列。873 の 1 段と 877 のプッシュプルを 10 µF でつなぎ、100 Ω のスピーカー。NPN と PNP を置く。0.1 V → ±0.60 V。3 秒・2 秒から)。
- **パズルの面との違い**(答えをそのまま見せないため): 分圧は 22 kΩ / 4.7 kΩ(面 50・52〜54 は 39 kΩ / 10 kΩ)、エミッタは 220 Ω + 820 Ω と 1000 µF(面 53・54 は 470 Ω + 470 Ω と 100 µF)、875 のベースは 22 kΩ・負荷 1 kΩ(面 55 は 10 kΩ・680 Ω)、877 のベースの抵抗は 4.7 kΩ(面 56 は 10 kΩ)、878 は信号 0.2 V・雑音 0.3 V・エミッタ 470 Ω・まとめた先 10 kΩ(面 57 は 0.05 V・0.5 V・100 Ω・4.7 kΩ)、879 は 1 段 + プッシュプル(面 58 は 2 段 + プッシュプル)。871 だけは面 51 と同じ回路(答えが「トランジスタを置く」だけなので)。
- **新しい仕組み: 波形の図の `fromS`**(T170): 結合コンデンサ・バイパスコンデンサのある回路は、最初の 1〜2 秒にコンデンサがためる大きな動きが入り、縦軸がそれに引っぱられて揺れが小さく見える。`WaveFigure` と `view: 'wave'` の tweak に `fromS?: number`(この時刻から描く。0 < fromS < durationS。印の `t` は fromS 以上)を足し、`WaveData` に `startS`(省くと 0)を持たせる。`times` は startS〜durationS の等間隔 `WAVE_POINTS` 個。横軸の目盛りは startS から。第 9 章では 872〜874・878・879 の図と「動かす」で使う。
- **T170 実装済み**: `WaveFigure.fromS?`・tweak の `fromS?`(`view: 'wave'` のときだけ。検証は `validate.ts` の `waveFromS` と `chapters.ts`、印の `t` は fromS 以上)。`WaveData.startS`、`times` は startS〜durationS。`sampleUniform(times, values, n, from = 0)` の `from` を足した(最も近いステップを読む点は今までと同じ)。`waveSvg` は `startS?`(横の位置は `(t − startS) ÷ (durationS − startS)`)、目盛りは `timeTicks(startS, durationS)`(今の `timeTicks(durationS)` は `timeTicks(0, durationS)`)。読み上げは「時間のグラフ(startS〜durationS 秒)」。第 9 章は `allChapters()`、面 870〜879 は `RAW` に入り済み。テストは `src/learn/chapter9.test.ts`。
- **単元に「組む」が 2 枚**(9-6 が初めて): 済んだかはカードの番号(`learn.done`)で決まるので、仕組みはそのまま動くはず(T171 で確かめる)。
- **T171 実装済み**: 通しで見つけて直した 2 点。`levels.ts` の `LevelStep.labelY`(床に近い段の名前は床の線の下へ。9-2「じかにつなぐと?」の OUT)、`learnWavePlace.ts` の `plotFor(valueLabels)`(縦軸の目盛りが長いとき枠の左端 x0 を右へ寄せる。`waveSvg` は枠をこれで決める。9-5「上下は?」の 0.005 V)。9-6 の「組む」2 枚は仕組みのまま動いた。
- **気づいたこと**: 固定部品は図・tweak の `remove` で外せない(`evaluateBoard` が `withStageFixtures` で足し戻す。第 7 章の記録と同じ)ので、外す部品(870 の上の抵抗 `p1`、876 の `q1`・`q2`、873 のバイパス `p1`)は想定解の部品にした。結合コンデンサのある回路は、コンデンサが空の状態から始まるので、873・874・879 はバイパスの 1000 µF が落ち着くまで観測 3 秒・判定 2 秒からにした。

### 第 19 回: 学ぶの第 10 章「論理」(フェーズ 3.26、T172〜T174)

2026-12-02 にユーザーがゲート 31 を確かめた。そのあと Opus が `docs/learn-roadmap.md` の第 10 章を書いた。「学ぶ」の最後の章。各チケットで実装したら、上の各節も書き換え、ここに「実装済み」と書く。

- **中身は Opus が書いた**:
  - `src/learn/data/chapter10.json`(`worlds: [8]`)。8 単元:
    - 10-1 0 と 1 `c10-bits`(10 枚。`stages` は空)
    - 10-2 ダイオードで OR と AND `c10-diode`(10)
    - 10-3 トランジスタで NOT・NOR・NAND `c10-transistor`(10)
    - 10-4 FET と CMOS `c10-cmos`(8)
    - 10-5 論理ゲートの記号 `c10-gates`(10。stages は [68, 70, 71]。ゲート 32 の確認で足した。単元の面は 815〜819・838 で、800〜899 が埋まっていたため章の id の範囲の外)
    - 10-6 NAND で何でも作る `c10-nand`(7)
    - 10-7 覚える回路 `c10-latch`(8)
    - 10-8 足し算 `c10-adder`(10)
  - 単元の面 `lesson890.json`〜`lesson899.json`
  - 挿し絵 `src/learn/illust/`:
    - `logic-levels.svg`(水面の帯 = 1・決まらない・0)
    - `valves.svg`(並べる弁と重ねる弁 = NOR と NAND)
    - `rocker.svg`(シーソー = ラッチ)
  - 10-2 は第 3 章の `check-valve` を使い回す。
  - 数値は Opus が今のパイプライン(`validateStage` → `evaluateBoard`)で確かめた実測(T172 の「テスト」)。中身(文・数値)を変えたくなったら、止めてユーザーに確認する。
- **単元の面**(890〜899):
  - どれも論理の判定で、観測 2 秒。
    - 入力は 0〜5 V の四角い波(A 0.5 Hz・B 1 Hz・C 2 Hz。t = 0 はどれも 1)。
    - 行は 2 入力で 0.25・0.75・1.25・1.75 秒、3 入力で 0.125 + 0.25k 秒。
    - OUT は 100 kΩ で GND へ。
  - 890 1 を届ける: A から OUT へ 10 kΩ を置く。100 kΩ で 2.5 V、1 MΩ で 0.45 V になり不合格。1 kΩ も合格。
  - 891 3 入力の OR: ダイオード 3 つを置く。OUT 4.30 V。
  - 892 3 入力の AND(図と「動かす」だけ): 引き上げ 4.7 kΩ。OUT 4.78 V / 0.70 V。100 kΩ だと 2.5 V。
  - 893 NOR: トランジスタ 2 つ・コレクタ 2.2 kΩ・ベース 22 kΩ。B の側の NPN と 22 kΩ を置く。OUT 0.20 V / 4.89 V。図の `remove` で B の側を外すと NOT。ベースを 2.2 MΩ にすると 4.47 V で不合格。
  - 894 NAND(図だけ): 面 64 の並べ方。OUT 0.40 V / 4.89 V。
  - 895 CMOS の NOT(図だけ): 面 66 の並べ方。P を外すと OUT はいつも 0。
  - 896 CMOS の NOR: N 2 つを並べて固定し、直列の P 2 つを置く。
  - 897 NAND 3 つで OR(20 列。印 Ā・B̄)。
  - 898 NOR のラッチ(20 列)。
    - スイッチで押すと 1 の S(0.3〜0.6 秒)と R(1.3〜1.6 秒)。NOR 2 つを置く。
    - 測定点は Q・Q̄。行は 0.45・0.95・1.45・1.95 秒。
    - 想定解は下の NOR(p2)を先に並べる。ゲートの初期状態が要素の順で決まるので、この順で Q が 0 から始まる。
  - 899 半加算器(20 列): XOR と AND を置く。S と C。
- **パズルの面との違い**(答えをそのまま見せないため):
  - OR・AND は 3 入力(面 60・61 は 2 入力)。
  - NOR はトランジスタ 2 つ(面 63 は 1 つ)。
  - CMOS の「組む」は NOR(面 66・67 は NOT・NAND)。
  - NAND の「組む」は OR(面 68 は AND)。
  - ラッチは NOR で押すと 1(面 69 は NAND で押すと 0)。
  - 足し算は半加算器(面 70・71 と同じ考え。ゲートの並びと印の位置を変えた)。
- **新しい仕組み 1: 表**(T172):
  - 型: `TableData { head; rows; inputs?; hl?; caption? }`。`LessonBlock` と `LessonFigure` の両方に `kind: 'table'` で入る。
  - 描画: `src/ui/learnTable.ts` の `tableEl` で `table.learn-table` にする。
    - '1' と '0' のマスは電位の色に合わせた地にする。
    - 入力の列の右に区切りの線を引く。
    - `hl` の行を目立たせる。
  - 真理値表・2 進数・全加算器で使う。
- **新しい仕組み 2: 回路の図の `atS`**(T172):
  - 札・電位の色・流れ・電流の札を、最後の時刻でなく `atS` に最も近いステップで見せる。
  - 論理の面は最後の時刻がいつも「全部 1」の行なので、見せたい行の時刻を指定する。
  - `readings`・`currents`・`potential`・`flow` と一緒にだけ使える。
- **T173 実装済み**: 第 10 章の通し。表の本文の caption の大きさ(`learnTable.css`)、図の中の値の文字の重なり(`learnLabelFit.ts` の `dodgeRailText`: 値の文字が「GND」の文字にかかったら上へ・`compactLabel`: 縮めても配線や部品にかかる「名前 / 値・値」の 2 行を「値 / 値」にして細く)。
- **T172 実装済み**: 表(`TableData`・`tableEl`・`validateTable.ts`・`learnTable.css`)・`CircuitFigure.atS`・波形の図の印の線。詳しくは 8.15 の T172。第 10 章は `allChapters()`、面 890〜899 は `RAW` に入り済み。テストは `src/learn/chapter10.test.ts`。
- **新しい仕組み 3: 波形の図の印の線**(T172):
  - 論理の判定は面の測定点を全部出力として読むので、入力を測定点にできない。
  - そこで `WaveFigure.probes` に面の印の名前を書けるようにし、印の格子点の節点(`ev.pointNodes`)の電圧を描く。
  - 測定点と同じ名前なら測定点を読む。
- **気づいたこと**:
  - パズルの面 66・67(CMOS の NOT・NAND)は、OUT の 100 kΩ が GND へ引くので、P チャネル FET だけを置いても合格する。N が無くても、浮いた OUT が 0 に見えるため。
    - 確かめた盤: 66 は p2 を外した盤、67 は p3・p4 を外した盤。
    - パズルの面の直しはこのフェーズの対象外。
  - 単元の面 896 は、はじめ P を固定にしたら何も置かずに合格したので、N を固定・P を置く側にした。
  - 既存のテスト(`learn.test.ts`)が「無い面」に 899 を使っていたので、T172 で 815 に替える。
  - 印のタグはソースどうしを 4 列以上離さないと重なる。x = 2 の印は電池の札と重なる。

### 第 20 回: 学ぶの調整(フェーズ 3.27、T175〜T180)

2026-12-03 にユーザーがゲート 32 を確かめ、「学ぶ」の全 10 章がそろった。そのあとの調整。ユーザーの要望 3 点に、Opus が Sonnet のエージェント 2 つに全章を画面で点検させて見つけた点を足した。

- **決めたこと**(ユーザーが「おすすめの範囲」を採用):
  - 数値カードは「答えを見る」を最初から出す(T175)。計算はできる人だけがする。
  - 単元の面(`stage.lesson`)はパズルではなく学びの場として扱う:
    - 使える値だけを 1 段のチップで並べ、ショップへの道を出さない。まとまりの部品は種類ごとのボタン(T176)。
    - 測定点が 2 つ以上のグラフは、測定点ごとの凡例のトグルで出し隠しし、線の近くの名前の札はやめる(T177)。
    - 合格は結果シート(星・コイン)でなく「できた!」の帯にし、合格した時点でカードを済みにする(T178)。
    - コイン・コストの表示を出さず、回路が最初から見えるようにする(T179)。
  - パズルの面・実験室・自作の問題の見た目は変えない。
  - カードの回路の図は、スマホ幅で全部の文字が 9 px 以上に見えるようにする(T180)。
- **中身の直し**(Opus が計画のときに済ませた。`chapterN.json`):
  - 2-3 カード 4 の時定数の問いを 4.7 kΩ → 10 kΩ(答え 1 秒)にした。「組む」の答え(4.7 kΩ)を先に教えていたため。図も `set: { p1: 10000 }`。
  - 2-4 カード 2 の吹き出し「電池の側」の付け先を `{x: 9, y: 3}` → `{x: 7, y: 3}` にした。まだ値の文字に重なるので、T180 が置き場所の計算で直す。
  - 3-1 カード 3 の吹き出し「交流電源」を外した。電源の値の文字と重なり、内容も同じだったため。
  - 3-5 の「約 1.5 V 低く」を 1.4 V にした。
  - 4-1 カード 5 の問いを 3 V → 6 V(67%)にした。同じ 3 V の分圧が 3 回続いていたため。
  - 1-1・1-2 の「直列」を外した。1-4 で教えるため。
  - 8-3 カード 1 に、0.8 V が第 3 章の 0.7 V より大きいわけを足した。
  - 9-5 カード 5 の「別のグラフ」を、次のカードで入力を見ると書き直した。
  - 10-8 カード 9 で、AND が使えないのはパズルの面だと明記した。
- **点検の方法**:
  - 画面の点検は、Sonnet のエージェントに自分のタブ(`tabs_create`)を作らせ、章を分けて 2 つ同時に回すと、ぶつからずに済む。localStorage は共有なので、状態は混ざる。
  - 図の文字の大きさは、カードをめくりながら `svg text` の `getScreenCTM().a × font-size` を測る。全 472 枚で約 2 分。
- **T180 実装済み**(図の文字の大きさと札の重なり):
  - `src/ui/learnFigFont.ts`(純粋): `FigBox`・`PHONE_BOX`(325×300)・`PHONE_TWEAK_WAVE_BOX`(325×200。波形つきの「動かす」カード)・`shownScale(view, box)`・`figureFont(view, box)`(12.5 px を目安に 16〜22、ただし 9.5 px に届かなければ 22 を超えて大きくする)・`minShrinkFont(view, box)`(`shrinkToFit` の下限。9.1 px)・`settleFont(viewOf, start, box)`(文字を大きくすると範囲が広がるので、足りるまで 4 回まで大きくし直す)・`FONT_MAX`。
  - `lessonBoardSvg(stage, board, label?, box?)` と `circuitFigureEl` は `settleFont` で文字の大きさを決める。`applyFont` は最初に `learnLabelFit.ts` の `resetLabels(svg)`(値の文字の x・y・向き・文字・大きさを最初に戻す。`data-x0` などに覚える)を呼ぶので、何度呼んでもよい。「新」の印(`g.repaired-badge`)も文字が font になるよう拡大する。どちらの図も PC 幅で文字が 20 px を超える幅にしない(`capWidth`)。
  - 札・吹き出しは、図で動かしたあとの値の文字の箱(`labelRects`)と「新」の印も避ける(`placeNotes` の `taken`)。`scaledLabelRects` は拡大した印をよけた所(`markerDodgeY`。`dodgeMarkers` と同じ計算)を返す。`placeNotes(…, taken?, wideX?)` の `wideX` は横に広げて探し直す幅(0 で広げない)。
  - 横に札を置いて文字が `FONT_MAX` を超える(か置けない札がある)図は、`compactVisible(content, box)`(横はほぼ回路の範囲、縦は箱の縦横比まで)で置き直し、`preferLayout`(図の外の札が少ない方、同じなら文字が小さくて済む方)でよい方を使う。
  - `learnLabelFit.ts`: 値の文字の箱の高さを 1.2 font、複数行の行の間を 1.25 font にした(接して見える所も重なりとみなす)。`dodgeMarkers` は複数行をまとめて動かす。`separateLabels` は少しでも重なれば離す。`dodgeRailText` は GND の文字の箱を 0.15 font 広げて避ける。

### 第 21 回: 学ぶの記号と言い換え(フェーズ 3.28、T181)

2026-12-03 にユーザーがゲート 33 を確かめた。要望: 初登場の素子は単元の最初の方で回路記号を説明する、抵抗は四角の記号もあると書く、言い換えのある言葉は初出に括弧などで注釈を入れる。

- **言い換えの注釈**(Opus が済ませた。`chapterN.json` の文だけ。数値・図は変えていない): GND(接地・アース)、テスター(マルチメーター・回路計)、コンデンサ(キャパシタ)、容量(静電容量)、直流(DC)・交流(AC)、平滑、ダイオードブリッジ、可変抵抗(ボリューム・ポテンショメータ)、可変コンデンサ(バリコン)、方形波(矩形波)、信号源(発振器・ファンクションジェネレータ)、ローパス/ハイパスフィルタ(低域/高域通過フィルタ)、コイル(インダクタ)、LED(発光ダイオード)、ツェナー(定電圧ダイオード)、バイポーラトランジスタ、無安定マルチバイブレータ、オペアンプ(演算増幅器)、コンパレータ(比較器)、帰還・負帰還(フィードバック)、バイアス、エミッタフォロワ(コレクタ接地)、結合コンデンサ(カップリングコンデンサ)、パワーアンプ(電力増幅回路)、H・L、論理和・論理積・否定・排他的論理和、FET(電界効果トランジスタ・MOSFET)、CMOS(シーモス)、SR ラッチ(RS ラッチ・RS フリップフロップ)、半加算器・全加算器(ハーフアダー・フルアダー)。
- **記号のカード**: 素子が初めて出る単元の 2〜3 枚目に、文のカード「〜の記号」を 18 枚差し込む(1-1・1-2・2-1・2-2・2-4・3-1・3-2・4-1(2 枚)・4-2・5-1・6-1・6-2・6-3・7-1・9-6・10-4・10-5)。図は新しい種類 `symbol`(記号のタイルを 1〜4 個並べる。盤と同じ `symbolShapes`、接地記号、盤では使わない四角の抵抗・四角のゲート(JIS/IEC)、端子の名前)。データは `src/learn/data/next/` に用意し、T181 が図を作って差し替える。
- 1-2 の文: このゲームの抵抗はギザギザ(古い JIS・アメリカなど)、JIS・教科書は四角。10-5 の文: ゲートの形は MIL 記号、JIS/IEC には四角の中に印の記号もある。

### 第 22 回: 高さの図の記号(フェーズ 3.29、T182)

2026-12-03 にユーザーがゲート 34 を確かめた。要望: 電圧の高さの図で、段の間の素子を見にくくない範囲で回路記号で出し、間の線を導線として見せる。

- `LevelsFigure.parts?: (LevelPart | '')[]`(`points.length − 1` 個。`LevelPart` = battery・resistor・diode・led・zener・box)。Opus が 25 枚に書き足した。記号は縦の線の真ん中に盤と同じ `symbolShapes` で描き、高い側に電池の + ・ダイオードと LED のアノード・ツェナーのカソード。縦の線に入らない短い間と同じ高さの間には出さない(段の高さは電圧に比例のまま)。記号のある間は実線(導線)、ない間は今の点線。
