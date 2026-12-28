// 実験室の回路例(T243): 見本と、クリアした面の想定回路の並び・開く・札の純粋ロジック。
import { PART_TYPES } from '../board/catalog';
import type { BoardState, PartType } from '../board/model';
import { allStages } from '../stages';
import { DEFAULT_LAB_SETTINGS, labInitialBoard } from '../stages/lab';
import type { LabSettings } from '../stages/lab';
import type { GraphMode } from '../ui/labView';
import { stageExampleFile } from '../stages/labExample';
import { KIT_SAMPLES, kitKey } from '../stages/kitSamples';
import { PEN_SAMPLES, penKey } from '../stages/penSamples';
import { TRACER_SAMPLES, tracerKey } from '../stages/tracerSamples';
import { LAB_SAMPLES } from '../stages/labSamples';
import type { LabSample } from '../stages/labSamples';
import type { StageDef } from '../stages/types';
import { displayNo, groupByWorld, stageOrder } from '../stages/worlds';
import type { LabFile } from './labFile';
import { uniqueLabName } from './labFile';
import { KIT_PEN_ID, KIT_SYNTH_ID, KIT_TRACER_ID } from './economy';
import { ownsGood } from './goods';
import { pushRecent } from './labExamplePins';
import { openLabSlot, saveLabSlot } from './labSlots';
import { isCleared } from './progress';
import type { SaveData } from './progress';

/** カードに出さない部品(どの回路にもある・測るもの)。 */
const HIDDEN_TYPES: readonly PartType[] = ['battery', 'acSource', 'ammeter', 'speaker'];

export interface LabExampleItem {
  /** `sample:<題>`・`kit:<題>`・`tracer:<題>`・`pen:<題>`・`stage:<id>`。 */
  key: string;
  kind: 'sample' | 'stage' | 'kit' | 'tracer' | 'pen';
  /** 見本は 0、シンセのキットは `KIT_GROUP_ID`、トレーサーのキットは `KIT_TRACER_GROUP_ID`、お絵かきのキットは `KIT_PEN_GROUP_ID`。 */
  worldId: number;
  /** 面の id(見本は undefined)。 */
  stageId?: number;
  /** 画面の面番号(見本は null)。 */
  no: number | null;
  /** 開ける前は面の題名、開けたら回路の名前(見本は題)。 */
  name: string;
  open: boolean;
  /** 音の面。 */
  sound: boolean;
  /** 見本・キットの見どころ。 */
  note?: string;
}

export interface LabExampleGroup {
  /** 見本は 0、シンセのキットは `KIT_GROUP_ID`、あとはワールドの番号。 */
  id: number;
  title: string;
  items: LabExampleItem[];
}

/** 欄「シンセのキット」の id(T286。ワールド 1〜15 と見本 0 の外)。 */
export const KIT_GROUP_ID = 99;
/** 欄「カーブトレーサーのキット」の id(T295)。 */
export const KIT_TRACER_GROUP_ID = 98;
/** 欄「お絵かきのキット」の id(T300)。 */
export const KIT_PEN_GROUP_ID = 97;
export const sampleKey = (title: string): string => `sample:${title}`;
export const stageKey = (id: number): string => `stage:${id}`;

const stageOfKey = (key: string): StageDef | undefined => {
  const m = /^stage:(\d+)$/.exec(key);
  if (!m) return undefined;
  const id = Number(m[1]);
  return stageOrder().includes(id) ? allStages().find((s) => s.id === id) : undefined;
};

/** セーブの鍵として正しいか(見本・キットの題か、並びにある面の id)。 */
export function isLabExampleKey(key: string): boolean {
  if (key.startsWith('sample:')) return LAB_SAMPLES.some((s) => sampleKey(s.title) === key);
  if (key.startsWith('kit:')) return KIT_SAMPLES.some((s) => kitKey(s.title) === key);
  if (key.startsWith('tracer:')) return TRACER_SAMPLES.some((s) => tracerKey(s.title) === key);
  if (key.startsWith('pen:')) return PEN_SAMPLES.some((s) => penKey(s.title) === key);
  return stageOfKey(key) !== undefined;
}

/** 面のカードが開けるか(クリア済みか、全開放)。 */
export function stageExampleOpen(save: SaveData, stageId: number): boolean {
  return save.debugUnlockAll === true || isCleared(save, stageId);
}

/** シンセのキットの回路例を開けるか(キットを買っているか、全開放。T286)。 */
export function kitExampleOpen(save: SaveData): boolean {
  return ownsGood(save, KIT_SYNTH_ID);
}

/** カーブトレーサーのキットの回路例を開けるか(キットを買っているか、全開放。T295)。 */
export function tracerExampleOpen(save: SaveData): boolean {
  return ownsGood(save, KIT_TRACER_ID);
}

/** お絵かきのキットの回路例を開けるか(キットを買っているか、全開放。T300)。 */
export function penExampleOpen(save: SaveData): boolean {
  return ownsGood(save, KIT_PEN_ID);
}

/** キットの回路例(トレーサー・お絵かき)の見本。ほかの鍵は undefined。 */
const kitSampleOf = (key: string | undefined): LabSample | undefined =>
  key?.startsWith('tracer:') ? TRACER_SAMPLES.find((s) => tracerKey(s.title) === key) : key?.startsWith('pen:') ? PEN_SAMPLES.find((s) => penKey(s.title) === key) : undefined;

/** 回路例を開いたときのグラフの種類。トレーサー・お絵かきのキットの回路(T295・T300)と、論理の判定の面(タイミング。T388)。ほかは undefined(今のまま)。 */
export function labExampleGraphMode(key: string | undefined): GraphMode | undefined {
  const logic = key !== undefined && stageOfKey(key)?.judge.type === 'logic';
  return kitSampleOf(key)?.graphMode ?? (logic ? 'timing' : undefined);
}

/** 回路例を開いたとき XY の「縦横をそろえる」をオンにするか(お絵かきのキットの回路。T300)。 */
export function labExampleXySquare(key: string | undefined): boolean {
  return kitSampleOf(key)?.xySquare === true;
}

/** 開いている回路例が音の面か(盤にスピーカーがなくても 🔊 で OUT1 を鳴らす)。キットの回路は出力が OUT1。 */
export function labExampleIsSound(key: string | undefined): boolean {
  return key !== undefined && (key.startsWith('kit:') || stageOfKey(key)?.sound === true);
}

/** 一覧の欄: 見本 → ワールド → シンセのキット → トレーサーのキット → お絵かきのキットの順(キットは買うまで開けないので一番下)。 */
export function labExampleGroups(save: SaveData): LabExampleGroup[] {
  const kit: LabExampleGroup = {
    id: KIT_GROUP_ID,
    title: 'シンセのキット',
    items: KIT_SAMPLES.map((s) => ({ key: kitKey(s.title), kind: 'kit', worldId: KIT_GROUP_ID, no: null, name: s.title, open: kitExampleOpen(save), sound: true, note: s.note })),
  };
  const tracer: LabExampleGroup = {
    id: KIT_TRACER_GROUP_ID,
    title: 'カーブトレーサーのキット',
    items: TRACER_SAMPLES.map((s) => ({ key: tracerKey(s.title), kind: 'tracer', worldId: KIT_TRACER_GROUP_ID, no: null, name: s.title, open: tracerExampleOpen(save), sound: false, note: s.note })),
  };
  const pen: LabExampleGroup = {
    id: KIT_PEN_GROUP_ID,
    title: 'お絵かきのキット',
    items: PEN_SAMPLES.map((s) => ({ key: penKey(s.title), kind: 'pen', worldId: KIT_PEN_GROUP_ID, no: null, name: s.title, open: penExampleOpen(save), sound: false, note: s.note })),
  };
  const samples: LabExampleGroup = {
    id: 0,
    title: '見本',
    items: LAB_SAMPLES.map((s) => ({ key: sampleKey(s.title), kind: 'sample', worldId: 0, no: null, name: s.title, open: true, sound: false, note: s.note })),
  };
  const worlds = groupByWorld(allStages()).map(({ world, stages }): LabExampleGroup => ({
    id: world.id,
    title: world.title,
    items: stages.map((stage): LabExampleItem => {
      const open = stageExampleOpen(save, stage.id);
      return {
        key: stageKey(stage.id),
        kind: 'stage',
        stageId: stage.id,
        worldId: world.id,
        no: displayNo(stage.id),
        name: open ? stage.circuitName : stage.title,
        open,
        sound: stage.sound === true,
      };
    }),
  }));
  return [samples, ...worlds, kit, tracer, pen];
}

/** 鍵から回路ファイルを作る(毎回新しく作る)。知らない鍵は null。 */
export function labExampleFile(key: string): LabFile | null {
  if (key.startsWith('sample:')) {
    const s = LAB_SAMPLES.find((x) => sampleKey(x.title) === key);
    return s ? structuredClone(s.file) : null;
  }
  if (key.startsWith('kit:')) {
    const s = KIT_SAMPLES.find((x) => kitKey(x.title) === key);
    return s ? structuredClone(s.file) : null;
  }
  if (key.startsWith('tracer:')) {
    const s = TRACER_SAMPLES.find((x) => tracerKey(x.title) === key);
    return s ? structuredClone(s.file) : null;
  }
  if (key.startsWith('pen:')) {
    const s = PEN_SAMPLES.find((x) => penKey(x.title) === key);
    return s ? structuredClone(s.file) : null;
  }
  const stage = stageOfKey(key);
  return stage ? stageExampleFile(stage) : null;
}

/** カードに出す部品の種類(電池・信号源・電流計・スピーカーを除き、`PART_TYPES` の順)。 */
export function partTypesOfBoard(board: Pick<BoardState, 'parts'>): PartType[] {
  const used = new Set(board.parts.map((p) => p.type));
  return PART_TYPES.filter((t) => used.has(t) && !HIDDEN_TYPES.includes(t));
}

const partsCache = new Map<string, PartType[]>();
/** 回路例が使っている部品の種類(面は想定解と固定部品、箱の中身も)。 */
export function labExampleParts(key: string): PartType[] {
  let types = partsCache.get(key);
  if (!types) {
    const file = labExampleFile(key);
    types = file ? partTypesOfBoard(file.board) : [];
    partsCache.set(key, types);
  }
  return types;
}

/** カードの部品の表示: 4 つまでと、超えた数。 */
export function partChips(types: readonly PartType[], max = 4): { shown: PartType[]; more: number } {
  return { shown: types.slice(0, max), more: Math.max(0, types.length - max) };
}

/** 開けるか(知らない鍵・まだの面は false)。 */
export function canOpenExample(save: SaveData, key: string): boolean {
  if (key.startsWith('sample:')) return isLabExampleKey(key);
  if (key.startsWith('kit:')) return isLabExampleKey(key) && kitExampleOpen(save);
  if (key.startsWith('tracer:')) return isLabExampleKey(key) && tracerExampleOpen(save);
  if (key.startsWith('pen:')) return isLabExampleKey(key) && penExampleOpen(save);
  const stage = stageOfKey(key);
  return stage !== undefined && stageExampleOpen(save, stage.id);
}

/** 実験室の今の設定と盤(保存がなければ初めの盤)。 */
export function currentLab(save: SaveData): { settings: LabSettings; board: BoardState } {
  const settings = save.lab?.settings ?? DEFAULT_LAB_SETTINGS;
  return { settings, board: save.lab?.board ?? labInitialBoard(settings) };
}

/** キーの順に左右されない JSON(セーブを通すと部品の設定のキー順が変わるため)。 */
function canonical(v: unknown): string {
  return JSON.stringify(v, (_k, x: unknown) =>
    x !== null && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))) : x,
  );
}

/** 開くと置き換わる盤か(部品があり、初めの盤のままではない)。 */
export function labHasWork(save: SaveData): boolean {
  const { settings, board } = currentLab(save);
  return board.parts.length > 0 && canonical(board) !== canonical(labInitialBoard(settings));
}

/**
 * 回路例を開く: 今の盤が初めのままでなければ「(自動退避) 日時」で slots に退避してから、回路例を新しい名前で開き、札の鍵を持つ。
 * 開けない鍵はそのまま返す。
 */
export function openLabExample(save: SaveData, key: string, now: number): SaveData {
  const file = labExampleFile(key);
  if (!file || !canOpenExample(save, key)) return save;
  let s = save;
  const cur = currentLab(save);
  if (labHasWork(save)) {
    const d = new Date(now);
    const p = (n: number): string => String(n).padStart(2, '0');
    s = saveLabSlot(s, uniqueLabName(s, `(自動退避) ${d.getMonth() + 1}/${d.getDate()} ${p(d.getHours())}:${p(d.getMinutes())}`), cur.settings, cur.board, now);
  }
  const name = uniqueLabName(s, file.name);
  const opened = openLabSlot(saveLabSlot(s, name, file.settings, file.board, now), name);
  return pushRecent({ ...opened, lab: { ...opened.lab, example: key } }, key);
}

/** 札の「元に戻す」: 盤と設定を回路例の最初の形に戻す(名前・保存した回路はそのまま)。 */
export function resetLabExample(save: SaveData, key: string): SaveData {
  const file = labExampleFile(key);
  if (!file) return save;
  return { ...save, lab: { ...save.lab, board: file.board, settings: file.settings, example: key } };
}

const nameCache = new Map<string, string>();
/** 札に出す文(「回路例: 面 30 …」)。回路例を開いていて、盤に部品があるときだけ。 */
export function labExampleBarText(save: SaveData, board: Pick<BoardState, 'parts'>): string | null {
  const key = save.lab?.example;
  if (key === undefined || board.parts.length === 0) return null;
  let name = nameCache.get(key);
  if (name === undefined) {
    name = labExampleFile(key)?.name ?? '';
    nameCache.set(key, name);
  }
  return name ? `回路例: ${name}` : null;
}
