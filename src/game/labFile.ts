// 実験室の回路ファイル(T95): JSON への書き出しと、検証つきの読み込み。純粋ロジック。
import { PART_TYPES } from '../board/catalog';
import type { BoardState } from '../board/model';
import { validateBoard } from '../board/model';
import { constraintsOf } from '../stages/types';
import { labStageFor, parseLabSettings } from '../stages/lab';
import type { LabSettings } from '../stages/lab';
import { cleanLabName, labSlotsOf, openLabSlot, saveLabSlot } from './labSlots';
import type { SaveData } from './progress';
import { parseBoard } from './save';

export interface LabFile {
  format: 'circuit-puzzle/lab';
  version: 1;
  name: string;
  settings: LabSettings;
  board: BoardState;
}

const FORMAT = 'circuit-puzzle/lab';

export function toLabFile(name: string, settings: LabSettings, board: BoardState): LabFile {
  return { format: FORMAT, version: 1, name, settings, board };
}

export function stringifyLabFile(file: LabFile): string {
  return JSON.stringify(file, null, 2);
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/** ファイルの文字を読む。壊れていれば日本語の理由。 */
export function parseLabFile(text: string): { file: LabFile } | { error: string } {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return { error: 'JSON として読めません(回路ファイルではありません)' };
  }
  if (!isObj(raw) || raw.format !== FORMAT) return { error: '実験室の回路ファイルではありません(format が違います)' };
  if (raw.version !== 1) return { error: `対応していない版のファイルです(version ${String(raw.version)})` };
  const settings = parseLabSettings(raw.settings);
  if (!settings) return { error: '観測時間かボードの大きさが、選べる値にありません' };
  if (!isObj(raw.board) || !Array.isArray(raw.board.parts) || !Array.isArray(raw.board.wires)) return { error: '回路(board)の形が正しくありません' };
  for (const p of raw.board.parts) {
    if (!isObj(p) || typeof p.type !== 'string' || !(PART_TYPES as readonly string[]).includes(p.type)) {
      return { error: `知らない部品があります(${isObj(p) ? String(p.type) : '形が不正'})` };
    }
    if (p.fixed !== undefined) return { error: '固定の部品は実験室の回路に入れられません' };
  }
  const board = parseBoard(raw.board);
  if (!board) return { error: '部品か配線の形が正しくありません(位置・向き・値・設定を確かめてください)' };
  const issues = validateBoard(board, constraintsOf(labStageFor(settings)));
  if (issues.length > 0) return { error: issues[0] };
  const name = typeof raw.name === 'string' ? cleanLabName(raw.name) : '';
  return { file: { format: FORMAT, version: 1, name, settings, board } };
}

/** slots にない名前にする(あれば「 (2)」から番号を付ける)。30 文字に収める。 */
export function uniqueLabName(save: SaveData, base: string): string {
  const slots = labSlotsOf(save);
  const head = cleanLabName(base) || 'ファイル';
  if (!slots.some((s) => s.name === head)) return head;
  for (let n = 2; ; n++) {
    const suffix = ` (${n})`;
    const name = [...head].slice(0, 30 - suffix.length).join('') + suffix;
    if (!slots.some((s) => s.name === name)) return name;
  }
}

/** ファイルを開く: 今の盤面を「(自動退避) 日時」で slots に退避してから、ファイルの回路を新しい名前で開く。 */
export function importLabFile(save: SaveData, file: LabFile, current: { settings: LabSettings; board: BoardState }, now: number): SaveData {
  const d = new Date(now);
  const p = (n: number): string => String(n).padStart(2, '0');
  const backup = uniqueLabName(save, `(自動退避) ${d.getMonth() + 1}/${d.getDate()} ${p(d.getHours())}:${p(d.getMinutes())}`);
  const s1 = saveLabSlot(save, backup, current.settings, current.board, now);
  const name = uniqueLabName(s1, file.name);
  return openLabSlot(saveLabSlot(s1, name, file.settings, file.board, now), name);
}
