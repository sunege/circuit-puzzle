// 回路記号の図(`symbol`)の検証(T181)。
import { PART_TYPES } from '../board/catalog';
import type { SymbolAlt, SymbolFigure, SymbolItem } from './types';
import { arr, fail, obj, str } from './validate';

const ALTS: readonly SymbolAlt[] = ['resistor-box', 'gate-and-box', 'gate-or-box', 'gate-not-box', 'gate-xor-box'];

function flag(v: unknown, path: string): true | undefined {
  if (v === undefined) return undefined;
  if (v !== true) fail(path, 'は省略か true でなければなりません');
  return true;
}

function item(v: unknown, path: string): SymbolItem {
  const o = obj(v, path);
  const label = str(o.label, `${path}.label`);
  if ([...label].length > 12) fail(`${path}.label`, 'は 12 文字までです');
  const out: SymbolItem = { label };
  const kinds = ['part', 'ground', 'alt'].filter((k) => o[k] !== undefined);
  if (kinds.length !== 1) fail(path, `は part・ground・alt のうちちょうど 1 つが必要です(${kinds.length} 個)`);
  if (o.part !== undefined) {
    const p = str(o.part, `${path}.part`);
    const type = PART_TYPES.find((t) => t === p);
    if (!type) return fail(`${path}.part`, `の ${p} は部品の種類ではありません`);
    out.part = type;
  }
  if (flag(o.ground, `${path}.ground`)) out.ground = true;
  if (o.alt !== undefined) {
    const a = ALTS.find((x) => x === o.alt);
    if (!a) return fail(`${path}.alt`, `は ${ALTS.join('・')} のどれかでなければなりません`);
    out.alt = a;
  }
  if (o.wave !== undefined) {
    if (out.part !== 'acSource') fail(`${path}.wave`, 'は part が acSource のときだけ使えます');
    if (o.wave !== 'sine' && o.wave !== 'square') fail(`${path}.wave`, "は 'sine' か 'square' でなければなりません");
    out.wave = o.wave;
  }
  if (flag(o.closed, `${path}.closed`)) {
    if (out.part !== 'switch') fail(`${path}.closed`, 'は part が switch のときだけ使えます');
    out.closed = true;
  }
  if (flag(o.pins, `${path}.pins`)) out.pins = true;
  return out;
}

/** `kind` を除いた記号の図の中身(items は 1〜4 個)。 */
export function symbolFigure(o: Record<string, unknown>, path: string): SymbolFigure {
  const list = arr(o.items, `${path}.items`);
  if (list.length < 1 || list.length > 4) fail(`${path}.items`, `は 1〜4 個でなければなりません(${list.length} 個)`);
  return { kind: 'symbol', items: list.map((x, i) => item(x, `${path}.items[${i}]`)) };
}
