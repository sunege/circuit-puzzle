// 実験室の回路例(T243): 見本と、クリアした面の想定回路の並び・開く・札の純粋ロジック。
import { PART_TYPES } from '../board/catalog';
import type { BoardState, PartType } from '../board/model';
import { allStages } from '../stages';
import { DEFAULT_LAB_SETTINGS, labInitialBoard } from '../stages/lab';
import type { LabSettings } from '../stages/lab';
import { stageExampleFile } from '../stages/labExample';
import { LAB_SAMPLES } from '../stages/labSamples';
import type { StageDef } from '../stages/types';
import { displayNo, groupByWorld, stageOrder } from '../stages/worlds';
import type { LabFile } from './labFile';
import { uniqueLabName } from './labFile';
import { pushRecent } from './labExamplePins';
import { openLabSlot, saveLabSlot } from './labSlots';
import { isCleared } from './progress';
import type { SaveData } from './progress';

/** カードに出さない部品(どの回路にもある・測るもの)。 */
const HIDDEN_TYPES: readonly PartType[] = ['battery', 'acSource', 'ammeter', 'speaker'];

export interface LabExampleItem {
  /** `sample:<題>` か `stage:<id>`。 */
  key: string;
  kind: 'sample' | 'stage';
  /** 見本は 0。 */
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
  /** 見本の見どころ。 */
  note?: string;
}

export interface LabExampleGroup {
  /** 見本は 0、あとはワールドの番号。 */
  id: number;
  title: string;
  items: LabExampleItem[];
}

export const sampleKey = (title: string): string => `sample:${title}`;
export const stageKey = (id: number): string => `stage:${id}`;

const stageOfKey = (key: string): StageDef | undefined => {
  const m = /^stage:(\d+)$/.exec(key);
  if (!m) return undefined;
  const id = Number(m[1]);
  return stageOrder().includes(id) ? allStages().find((s) => s.id === id) : undefined;
};

/** セーブの鍵として正しいか(見本の題か、並びにある面の id)。 */
export function isLabExampleKey(key: string): boolean {
  if (key.startsWith('sample:')) return LAB_SAMPLES.some((s) => sampleKey(s.title) === key);
  return stageOfKey(key) !== undefined;
}

/** 面のカードが開けるか(クリア済みか、全開放)。 */
export function stageExampleOpen(save: SaveData, stageId: number): boolean {
  return save.debugUnlockAll === true || isCleared(save, stageId);
}

/** 開いている回路例が音の面か(盤にスピーカーがなくても 🔊 で OUT1 を鳴らす)。 */
export function labExampleIsSound(key: string | undefined): boolean {
  return key !== undefined && stageOfKey(key)?.sound === true;
}

/** 一覧の欄: 見本 → ワールドの順。 */
export function labExampleGroups(save: SaveData): LabExampleGroup[] {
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
  return [samples, ...worlds];
}

/** 鍵から回路ファイルを作る(毎回新しく作る)。知らない鍵は null。 */
export function labExampleFile(key: string): LabFile | null {
  if (key.startsWith('sample:')) {
    const s = LAB_SAMPLES.find((x) => sampleKey(x.title) === key);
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
