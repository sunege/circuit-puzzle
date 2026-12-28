export type NodeId = number; // 0 = 接地

export type SwitchEvent = { t: number; closed: boolean };
export type SpdtEvent = { t: number; to: 'a' | 'b' };

export type Wave = 'sine' | 'square' | 'triangle' | 'saw' | 'noise' | 'pluck' | 'bits';

/** 周期のある波(waveShape の引数)。 */
export type PeriodicWave = Exclude<Wave, 'noise' | 'pluck' | 'bits'>;

/** 振れ幅の変調(AM)。振れ幅 × (1 + depth·sin(2π·hz·t))。depth は 0〜1、hz は声の周波数。 */
export interface AmMod {
  depth: number;
  hz: number;
}

/** 鍵盤の事象(T282)。hz = 押した鍵の高さ、null = 離した */
export type KeyEvent = { t: number; hz: number | null };

/** 信号源(acSource)の設定。起電力 = offset + amplitude·w(hz·t + phase)·(1 + mod) + extra.amplitude·(1 + extra.mod)·sin(2π·extra.hz·t) */
export interface SourceParams {
  amplitude: number; // V
  hz: number;
  wave?: Wave; // 省略は sine
  seed?: number; // 雑音(wave: 'noise')の種。0〜2147483647 の整数、省略は 1(T138)
  offset?: number; // V。省略は 0
  phase?: number; // 主の波の位相のずれ(周期を単位に。−0.25 なら三角波は t = 0 で谷から始まる)。省略は 0
  duty?: number; // 方形波が上にいる割合(0 より大きく 1 より小さい)。省略は 0.5。方形波のほかでは使わない
  bits?: string; // ビット列(wave: 'bits')の 0・1 の並び(2〜16 文字)。1 は上、0 は下の電圧。hz は 1 秒に進むマスの数。phase・duty・mod は使わない(T391)
  mod?: AmMod; // 主の波の振れ幅を変調する(AM。T218)
  extra?: { amplitude: number; hz: number; mod?: AmMod }; // 2 つ目の正弦波を足す(混ざった波)。mod は足す波の変調
}

/** 論理ゲートの種類(T116。足すときは src/sim/gate.ts の gateLogic にも足す) */
export type GateOp = 'and' | 'or' | 'not' | 'nand' | 'nor' | 'xor';

export type ElementSpec =
  | { kind: 'resistor'; id: string; a: NodeId; b: NodeId; ohms: number }
  | { kind: 'battery'; id: string; pos: NodeId; neg: NodeId; volts: number }
  | ({ kind: 'acSource'; id: string; pos: NodeId; neg: NodeId } & SourceParams)
  | { kind: 'capacitor'; id: string; a: NodeId; b: NodeId; farads: number }
  | { kind: 'inductor'; id: string; a: NodeId; b: NodeId; henries: number }
  | { kind: 'switch'; id: string; a: NodeId; b: NodeId; events: SwitchEvent[] }
  | { kind: 'spdt'; id: string; common: NodeId; a: NodeId; b: NodeId; events: SpdtEvent[] }
  | { kind: 'transformer'; id: string; p1: NodeId; p2: NodeId; s1: NodeId; s2: NodeId; ratio: number } // T188。p1・s1 が巻き始め(点)。ratio = 巻数比 n(一次 : 二次 = n : 1)
  | { kind: 'diode'; id: string; anode: NodeId; cathode: NodeId }
  | { kind: 'led'; id: string; anode: NodeId; cathode: NodeId } // T46
  | { kind: 'zener'; id: string; anode: NodeId; cathode: NodeId; vz: number } // T46。vz = 降伏電圧 [V]
  | { kind: 'npn'; id: string; base: NodeId; collector: NodeId; emitter: NodeId } // T47
  | { kind: 'pnp'; id: string; base: NodeId; collector: NodeId; emitter: NodeId } // T100
  | { kind: 'nmos'; id: string; gate: NodeId; drain: NodeId; source: NodeId } // T101。FET(N チャネル)
  | { kind: 'pmos'; id: string; gate: NodeId; drain: NodeId; source: NodeId } // T101。FET(P チャネル)
  | { kind: 'opamp'; id: string; plus: NodeId; minus: NodeId; out: NodeId } // T48。出力は GND に対して出す
  | { kind: 'multiplier'; id: string; x: NodeId; y: NodeId; out: NodeId } // T230。OUT = X·Y/10(出力は GND に対して出す。1 ステップ遅れ)
  | { kind: 'delay'; id: string; inp: NodeId; out: NodeId; seconds: number } // T246。OUT = τ 秒前の入力(出力は GND に対して出す。±OPAMP_VSAT で切る)
  | { kind: 'keyboard'; id: string; out: NodeId; gate: NodeId; com: NodeId; wave: PeriodicWave; amplitude: number; hz: number; notes: KeyEvent[] } // T282。音(out–com)とゲート(gate–com)。シンセのキット
  | { kind: 'tracer'; id: string; plus: NodeId; step: NodeId; mode: 'two' | 'npn'; ohms: number; durationS: number } // T291。カーブトレーサー(− は GND)。+ に掃く電圧(内部抵抗 ohms)、step(B)にベース電流の段
  | { kind: 'pen'; id: string; x: NodeId; y: NodeId; points: readonly (readonly [number, number])[]; loops: number; durationS: number } // T296。お絵かきペン(− は GND)。X・Y に絵(格子点の列。1 マス = 1 V)を一定の速さでなぞる電圧を出す
  | { kind: 'gate'; id: string; op: GateOp; inputs: NodeId[]; out: NodeId } // T116。論理ゲート(電源は内蔵、出力は GND に対して出す)
  | { kind: 'ammeter'; id: string; a: NodeId; b: NodeId };

export interface Netlist {
  nodeCount: number; // 接地を含む節点の数。節点は 0 .. nodeCount-1
  elements: ElementSpec[];
}

export interface SimOptions {
  duration: number; // 秒
  dt?: number; // 既定 1e-3
  /** T129: この時刻以降(t ≥ recordFromS − dt/2)のステップだけを結果に入れる。計算は 0 から全ステップ。省略は全部。 */
  recordFromS?: number;
  /** T139: あると、すべての抵抗に熱雑音の電流源を並べる(sigma = √(2kT/(R·dt)))。kelvin の省略は 300。 */
  thermalNoise?: { seed: number; kelvin?: number };
}

export interface SimResult {
  times: Float64Array; // 長さ S+1
  voltages: Float64Array[]; // voltages[node][n]。node 0 は常に 0
  currents: Record<string, Float64Array>; // 電池・交流電源・電流計・インダクタ・ダイオード・LED・ツェナーの電流(要素 id → 時系列)。トランジスタ(NPN・PNP)は `<id>:c`(コレクタへ流れ込む)・`<id>:b`(ベースへ流れ込む。PNP では負)。FET(T101)は `<id>:d`(ドレインへ流れ込む。P では導通中は負)。論理ゲート(T116)・乗算器(T230)・遅延(T246)は `<id>:out`(out へ流れ出る)。トランス(T188)は `<id>:p`(一次: p1 へ流れ込む)・`<id>:s`(二次: s1 へ流れ込む。負荷へ電流を出しているときは負)
  short: { t: number; elementId: string; amps: number } | null;
  /** どこかの節点の電圧の絶対値が 1000 V を超えた最初の時刻(T44。計算は止めない) */
  spark: { t: number; volts: number } | null;
  warnings: string[];
}
