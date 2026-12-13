import { CATALOG, LAB_ONLY_TYPES, PART_TYPES } from '../board/catalog';
import type { ItemKey } from '../board/items';
import { withFixedParts } from '../board/fixed';
import { applyMarkerMoves, withoutMarkerOff } from '../board/markers';
import type { BoardConstraints, BoardState, GridPoint, Marker, PartType, PlacedPart, Rot, StageProbe, ValuedType, Wire } from '../board/model';
import type { FaultDef, NetlistContext } from '../board/netlist';
import type { JudgeSpec } from '../judge/judge';
import type { SpdtEvent, SwitchEvent } from '../sim/types';
import { labCurrentProbes } from './labCurrent';
import { kitAllowedValues, kitFamilyLimits, kitLimits, kitTypeTotal } from './kit';
import type { KitEntry } from './kit';
import type { PartFamily } from '../board/catalog';
import { markerRulesOf } from './fixtures';
import { blackBoxParts, blackBoxWires } from './blackBox';
import type { BlackBoxDef } from './blackBox';

export type { StageProbe } from '../board/model';

/** 置き場所の印(T74)。 */
export interface SlotDef {
  type: PartType;
  x: number;
  y: number;
  rot: Rot;
}

export interface StageDef {
  id: number; // 1..
  title: string; // 例: "電池をつなぐ"
  goal: string; // プレイヤーに見せる目標文(全文。遊ぶ画面の「詳細」で出す)
  /** 遊ぶ画面の上に常に出す短い目標(40 字まで)。作り方の説明は入れない。省くと goal を出す */
  brief?: string;
  durationS: number;
  dtS?: number; // 時間刻み [s]。1e-3・5e-4・2e-4・1e-4・4e-5・2e-5・1e-5・1e-6・2e-7 のどれか。省くと 1e-3
  judge: JudgeSpec;
  board: { cols: number; rows: number };
  markers: Marker[]; // OUT など。GND は書かない(ground のレールに展開する)
  ground: { y: number }; // この行のすべての格子点が GND(GND レール)
  fixedParts: PlacedPart[]; // fixed: true
  /** 固定の配線(T74。id は fw1, fw2, …、fixed: true)。reference.wires には入れない */
  fixedWires?: Wire[];
  /** 置き場所の印(T74)。盤に薄い破線の記号を出す。置くのは自由 */
  slots?: SlotDef[];
  /** 固定部品の名札(T276)。固定部品の id → 名前。ボードの札が「名前: 値」になる(目標・ヒントが X・Y などで説明する信号源用) */
  partNames?: Record<string, string>;
  probes: StageProbe[];
  /** 種類ごとの上限(書いていない種類は 0 個)。省くと「自由な面」: 電池は 0、ほかの置ける種類は無制限(T50) */
  limits?: Partial<Record<PartType, number>>;
  allowedValues?: Partial<Record<ValuedType, number[]>>;
  /** 部品セット(T258・T264)。種類 → { count: その種類を置ける数, values: 使える値(値のある種類だけ) }。まとまり(transistor・gate)は { count: まとまり全体の数, types: 使える仲間の種類 }(T267)。あれば部品セットの面: 置ける部品はこれだけで、在庫と ★ は見ない。limits・allowedValues・lab・custom・lesson とは同時に書けない */
  kit?: Partial<Record<PartType | PartFamily, KitEntry>>;
  switchEvents?: { switch?: SwitchEvent[]; spdt?: SpdtEvent[] };
  debut?: Record<ItemKey, number>; // 初登場で無料支給する品物と個数
  /** 実験室(T72。id 900 だけ)。目標・判定・報酬がなく、allStages() には入らない */
  lab?: true;
  /** 実験室で、dtS を信号源に合わせず、そのまま使う(回路例の設定の dtS から。lab が必要) */
  labDtFixed?: true;
  /** 実験室の音響モード(T269): 音に使える細かさで計算し、「▶ 発音」で鳴らす。実験室の面だけ */
  labAudio?: true;
  /** 速い波の面(T307。waveform の面だけ): 出力・直前・試し・オシロの線を、200 列ごとの最小〜最大で描く。判定と目標の線は変えない */
  fastWave?: true;
  /** 実験室の「熱雑音」(T139)。すべての抵抗に熱雑音の電流源を並べて計算する。lab が必要 */
  thermalNoise?: true;
  /** 音の面(T194)。遊ぶ画面で目標と出力を音で聞きくらべる(T196 が読む) */
  sound?: true;
  /** 音の面の音の大きさ。この電圧を最大(0.8)にする(正の有限の数)。省くと 2.5 V。sound が必要 */
  soundScaleV?: number;
  /** 音の面の入力の信号源(固定の acSource の id)。あれば「🔊 入力」とグラフの「入力」の線が出る。sound が必要 */
  inputSource?: string;
  /** 自作の問題(T108)。実験室の盤面から作る。手持ちを使わず(`isInventoryFree`)、上限は `limits` のとおり、値は実験室の候補。id は読み込んだ順に 1000 から */
  custom?: true;
  /** 単元の中の面(T141)。id は 700〜799(応用編)か 800〜899。手持ちを使わず(`isInventoryFree`)、allStages() には入らない */
  lesson?: true;
  /** 練習の面(T73)。一覧のカードと play のヘッダーに「練習」の札を出す */
  practice?: true;
  coach?: true; // はじめの案内(置く → 線を引く → 出力。T63)。面 1 だけ
  hints: string[]; // 段階ヒント(方針 → 並べ方 → 値の目安。1〜3 個)
  circuitName: string; // クリア後に明かす回路の名前
  reference: BoardState; // 想定解(固定部品は含めない)
  /** 故障の面(T104)。固定の 2 端子の部品が壊れている。盤は編集できず、交換(`BoardState.repaired`)で直す */
  fault?: FaultDef;
  /** ブラックボックスの面(T106)。judge は { type: 'answer' }。箱の部品・配線は見せず、評価のときだけ盤面に足す */
  blackBox?: BlackBoxDef;
}

export type { BlackBoxDef, BlackBoxChoice } from './blackBox';

/** 壊れ方(T104): open = 1 GΩ の抵抗、short = 1 mΩ の抵抗、value = 別の値(その部品の候補の値)の同じ部品。 */
export type { FaultDef } from '../board/netlist';

/** 面の時間刻みとして書ける値 [s]。1e-6 はキャリアのある面(T219) */
export const ALLOWED_DT_S: readonly number[] = [1e-3, 5e-4, 2e-4, 1e-4, 4e-5, 2e-5, 1e-5, 1e-6, 2e-7];

/** パズルの面のステップ数(durationS / dtS)の上限(T219)。 */
export const MAX_STAGE_STEPS = 30000;

/** スイッチの時刻が面で決まっているか(`switchEvents` がある面)。false なら、部品の timing でプレイヤーが決める(T70)。 */
export function isTimingLocked(stage: Pick<StageDef, 'switchEvents'>): boolean {
  return stage.switchEvents !== undefined;
}

/** 部品セットの面か(T258)。 */
export function isKitStage(stage: Pick<StageDef, 'kit'>): boolean {
  return stage.kit !== undefined;
}

/** `limits` も `kit` も省いた面(自由な面)か。 */
export function isFreeStage(stage: Pick<StageDef, 'limits' | 'kit'>): boolean {
  return stage.limits === undefined && stage.kit === undefined;
}

/** 自由な面の上限: 電池と置けない種類は 0、ほかの置ける種類は Infinity。 */
const FREE_LIMITS: Readonly<Record<PartType, number>> = Object.fromEntries(
  PART_TYPES.map((t) => [t, t !== 'battery' && CATALOG[t].placeable ? Infinity : 0]),
) as Record<PartType, number>;

/** 実験室(T89)の上限: 電池・信号源・置ける種類は無制限、電流計・スピーカーは 2 個(T183・T194)、鍵盤・カーブトレーサーは 1 個(T283・T292)、ほかの置けない種類は 0。 */
const LAB_LIMITS: Readonly<Record<PartType, number>> = Object.fromEntries(
  PART_TYPES.map((t) => [t, t === 'keyboard' || t === 'tracer' || t === 'pen' ? 1 : t === 'ammeter' || t === 'speaker' ? 2 : LAB_ONLY_TYPES.includes(t) || CATALOG[t].placeable ? Infinity : 0]),
) as Record<PartType, number>;

/** 手持ちを使わない面か(実験室と自作の問題。T108)。置ける数は面の上限だけで決まり、値は候補のすべてから選べる。 */
export function isInventoryFree(stage: Pick<StageDef, 'lab' | 'custom' | 'lesson'>): boolean {
  return stage.lab === true || stage.custom === true || stage.lesson === true;
}

/** その種類の面の上限。部品セットの面はその種類の個数の合計、`limits` がある面は書いていない種類が 0、自由な面は FREE_LIMITS、実験室は LAB_LIMITS。 */
export function typeLimitOf(stage: Pick<StageDef, 'limits' | 'lab' | 'kit'>, type: PartType): number {
  if (stage.lab) return LAB_LIMITS[type];
  if (stage.kit) return kitTypeTotal(stage.kit, type);
  return stage.limits ? (stage.limits[type] ?? 0) : FREE_LIMITS[type];
}

/** `validateBoard` に渡す制約。StageDef は board.cols / board.rows を持つので組み替える。自由な面は全種類の上限を入れる。 */
export function constraintsOf(stage: StageDef): BoardConstraints {
  const limits = stage.lab ? { ...LAB_LIMITS } : stage.kit ? kitLimits(stage.kit) : (stage.limits ?? { ...FREE_LIMITS });
  const c: BoardConstraints = { cols: stage.board.cols, rows: stage.board.rows, limits };
  if (stage.kit) {
    c.allowedValues = kitAllowedValues(stage.kit);
    c.familyLimits = kitFamilyLimits(stage.kit);
  } else if (stage.allowedValues) c.allowedValues = stage.allowedValues;
  c.durationS = stage.durationS;
  c.markers = markerRulesOf(stage);
  if (stage.blackBox) c.blackBox = stage.blackBox; // 箱の中には置けない(T106)
  return c;
}

const markerCache = new WeakMap<StageDef, Marker[]>();
const NO_MOVES = {};
const NO_OFF: string[] = [];
const derivedCache = new WeakMap<StageDef, WeakMap<object, WeakMap<object, Marker[]>>>();

type MarkerBoard = Pick<BoardState, 'markerMoves' | 'markerOff' | 'repaired'> & Partial<Pick<BoardState, 'parts'>>;

/**
 * 盤面の関数に渡すマーカーの一覧。`stage.markers` に、GND レールの各格子点の
 * `{ label: 'GND', x, y: ground.y, rail: true }` を足したもの。ステージごとにメモ化する。
 * board を渡すと、その `markerMoves`(動かした OUT。T87)を当てた位置で、`markerOff`(消した測定点。T90)を除いて返す
 * (「stage と markerMoves・markerOff の参照」の組でメモ化)。
 */
export function stageMarkers(stage: StageDef, board?: MarkerBoard): Marker[] {
  let base = markerCache.get(stage);
  if (!base) {
    const rail: Marker[] = [];
    for (let x = 0; x < stage.board.cols; x++) rail.push({ label: 'GND', x, y: stage.ground.y, rail: true });
    base = [...stage.markers, ...rail];
    markerCache.set(stage, base);
  }
  const moves = board?.markerMoves;
  const off = board?.markerOff;
  if (!moves && !(off && off.length > 0)) return base;
  let byMoves = derivedCache.get(stage);
  if (!byMoves) derivedCache.set(stage, (byMoves = new WeakMap()));
  const k1 = moves ?? NO_MOVES;
  let byOff = byMoves.get(k1);
  if (!byOff) byMoves.set(k1, (byOff = new WeakMap()));
  const k2 = off ?? NO_OFF;
  let hit = byOff.get(k2);
  if (!hit) byOff.set(k2, (hit = [...withoutMarkerOff(applyMarkerMoves(base, moves), off)]));
  return hit;
}

/**
 * グラフに出ない点の名前(回路のつなぎ目につけた名札)。測定点でも論理の入力でもないマーカー。
 * 盤では OUT と違う色で描く。実験室はすべて測定点なので空。
 */
export function namedPointLabels(stage: Pick<StageDef, 'lab' | 'markers' | 'probes' | 'judge'>): ReadonlySet<string> {
  if (stage.lab) return new Set();
  const graphed = new Set<string>(stage.judge.type === 'logic' ? stage.judge.inputs : []);
  for (const p of stage.probes) if (p.kind === 'voltage') graphed.add(p.marker);
  return new Set(stage.markers.map((m) => m.label).filter((l) => l !== 'GND' && !graphed.has(l)));
}

/** 消した測定点(`markerOff`)のプローブを除いた、この盤面のプローブ(T90)。 */
export function activeProbes(stage: StageDef, board?: Pick<BoardState, 'markerOff'>): StageProbe[] {
  const off = board?.markerOff;
  if (!off || off.length === 0) return stage.probes;
  return stage.probes.filter((p) => p.kind !== 'voltage' || !off.includes(p.marker));
}

/** 計算・グラフに出す測定点: 出している電圧の測定点 → 実験室は盤の電流計(T183)。判定には `activeProbes` だけを渡す。 */
export function measuredProbes(stage: StageDef, board?: Pick<BoardState, 'markerOff'> & Partial<Pick<BoardState, 'parts'>>): StageProbe[] {
  const volts = activeProbes(stage, board);
  return stage.lab && board?.parts ? [...volts, ...labCurrentProbes({ parts: board.parts })] : volts;
}

/** `boardToNetlist` に渡す文脈(レールを展開したマーカー込み)。board を渡すと動かした OUT の位置で(T87)・消した測定点を除いて(T90)・故障の部品を交換したかを見て(T104)。 */
export function netlistContextOf(stage: StageDef, board?: MarkerBoard): NetlistContext {
  const ctx: NetlistContext = { markers: stageMarkers(stage, board), probes: measuredProbes(stage, board) };
  if (stage.switchEvents) ctx.switchEvents = stage.switchEvents;
  ctx.durationS = stage.durationS; // 鍵盤の「測定で押す音」(T283)
  // 故障の部品は、交換していなければ壊れた形で作る(T104)
  if (stage.fault && !board?.repaired?.includes(stage.fault.partId)) ctx.fault = stage.fault;
  return ctx;
}

/**
 * 盤面に、ステージの固定部品と固定の配線を足す(足りないぶんだけ。T74)。
 * ブラックボックスの面は箱の部品・配線(id は box-…)も足す(T106)。評価・目標・流れ・電位など回路を解く側が使う。
 */
export function withStageFixtures(stage: Pick<StageDef, 'fixedParts' | 'fixedWires' | 'blackBox'>, board: BoardState): BoardState {
  const box = stage.blackBox;
  if (!box) return withFixedParts(stage.fixedParts, board, stage.fixedWires);
  return withFixedParts([...stage.fixedParts, ...blackBoxParts(box)], board, [...(stage.fixedWires ?? []), ...blackBoxWires(box)]);
}

/** プレイヤーの盤面(履歴)に入れる固定部品と固定の配線。箱の中身は入れない(T106)。 */
export function withPlayerFixtures(stage: Pick<StageDef, 'fixedParts' | 'fixedWires'>, board: BoardState): BoardState {
  return withFixedParts(stage.fixedParts, board, stage.fixedWires);
}
