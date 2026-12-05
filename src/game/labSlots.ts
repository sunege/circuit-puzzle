// 実験室の「名前を付けて保存」(T94)の純粋ロジック。SaveData を受け取り、新しい SaveData を返す。
import type { BoardState } from '../board/model';
import { DEFAULT_LAB_SETTINGS, labInitialBoard } from '../stages/lab';
import type { LabSettings } from '../stages/lab';
import type { LabSave, LabSlot, SaveData } from './progress';

export const LAB_SLOT_MAX = 30;
export const LAB_NAME_MAX = 30;

export function labSlotsOf(save: SaveData): LabSlot[] {
  return save.lab?.slots ?? [];
}

/** 前後の空白を取り、30 文字までにする。空なら ''。 */
export function cleanLabName(name: string): string {
  return [...name.trim()].slice(0, LAB_NAME_MAX).join('');
}

/** 空の名前に振る「名前なし N」(使われていない一番小さい番号)。 */
function autoName(slots: readonly LabSlot[]): string {
  for (let n = 1; ; n++) {
    const name = `名前なし ${n}`;
    if (!slots.some((s) => s.name === name)) return name;
  }
}

function withLab(save: SaveData, patch: Partial<LabSave>): SaveData {
  return { ...save, lab: { ...save.lab, ...patch } };
}

/** 名前を付けて保存する。同じ名前は上書き(先頭に移る)。31 個目で一番古いものが落ちる。今の名前もそれにする。 */
export function saveLabSlot(save: SaveData, name: string, settings: LabSettings, board: BoardState, now: number): SaveData {
  const slots = labSlotsOf(save);
  const clean = cleanLabName(name) || autoName(slots);
  const next = [{ name: clean, savedAt: now, settings, board }, ...slots.filter((s) => s.name !== clean)].slice(0, LAB_SLOT_MAX);
  return withLab(save, { slots: next, currentName: clean });
}

export function deleteLabSlot(save: SaveData, name: string): SaveData {
  const slots = labSlotsOf(save).filter((s) => s.name !== name);
  const lab: LabSave = { ...save.lab, slots };
  if (slots.length === 0) delete lab.slots;
  if (lab.currentName === name) delete lab.currentName;
  return { ...save, lab };
}

/** 名前を変える。to が空・既にある(from 以外)ときは失敗。 */
export function renameLabSlot(save: SaveData, from: string, to: string): { save: SaveData } | { error: string } {
  const slots = labSlotsOf(save);
  const clean = cleanLabName(to);
  if (!slots.some((s) => s.name === from)) return { error: '回路が見つかりません' };
  if (!clean) return { error: '名前を入れてください' };
  if (clean !== from && slots.some((s) => s.name === clean)) return { error: `「${clean}」はもうあります` };
  const next = slots.map((s) => (s.name === from ? { ...s, name: clean } : s));
  const patch: Partial<LabSave> = { slots: next };
  if (save.lab?.currentName === from) patch.currentName = clean;
  return { save: withLab(save, patch) };
}

/** 保存した回路を開く(盤面・設定・今の名前を差し替える)。なければ変えない。 */
export function openLabSlot(save: SaveData, name: string): SaveData {
  const slot = labSlotsOf(save).find((s) => s.name === name);
  if (!slot) return save;
  const { example: _example, ...lab } = save.lab ?? {};
  return { ...save, lab: { ...lab, board: slot.board, settings: slot.settings, currentName: slot.name } };
}

/** 新しい回路(初めの盤面・今の設定のまま・名前なし)。 */
export function newLabCircuit(save: SaveData): SaveData {
  const lab: LabSave = { ...save.lab, board: labInitialBoard(save.lab?.settings ?? DEFAULT_LAB_SETTINGS) };
  delete lab.currentName;
  delete lab.example;
  return { ...save, lab };
}

/** 盤面が同じか(未保存の変更の判定)。 */
export function sameBoard(a: BoardState, b: BoardState): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

/** 今の盤面を捨てると失うものがあるか: 名前があれば保存と違うとき、なければ初めの盤面と違うとき。 */
export function labIsDirty(save: SaveData, board: BoardState): boolean {
  const settings = save.lab?.settings ?? DEFAULT_LAB_SETTINGS;
  const name = save.lab?.currentName;
  const slot = name === undefined ? undefined : labSlotsOf(save).find((s) => s.name === name);
  return !sameBoard(board, slot ? slot.board : labInitialBoard(settings));
}
