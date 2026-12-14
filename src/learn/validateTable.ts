// 表(ブロックと図で共通)の検証(T172)。
import type { TableData } from './types';
import { arr, fail, rich, str } from './validate';

function chars(s: string): number {
  return [...s].length;
}

/** `kind` を除いた表の中身。head 1〜6 個(各 1〜12 文字)・rows 1〜8 行(各行は head と同じ数、各マス 1〜10 文字)。 */
export function tableData(o: Record<string, unknown>, path: string): TableData {
  const head = arr(o.head, `${path}.head`).map((x, i) => str(x, `${path}.head[${i}]`));
  if (head.length < 1 || head.length > 6) fail(`${path}.head`, `は 1〜6 個でなければなりません(${head.length} 個)`);
  head.forEach((x, i) => {
    if (chars(x) > 12) fail(`${path}.head[${i}]`, 'は 12 文字までです');
  });
  const rawRows = arr(o.rows, `${path}.rows`);
  if (rawRows.length < 1 || rawRows.length > 8) fail(`${path}.rows`, `は 1〜8 行でなければなりません(${rawRows.length} 行)`);
  const rows = rawRows.map((r, y) => {
    const cells = arr(r, `${path}.rows[${y}]`).map((c, x) => {
      const s = str(c, `${path}.rows[${y}][${x}]`);
      if (chars(s) > 10) fail(`${path}.rows[${y}][${x}]`, 'は 10 文字までです');
      return s;
    });
    if (cells.length !== head.length) fail(`${path}.rows[${y}]`, `は head と同じ ${head.length} 個でなければなりません(${cells.length} 個)`);
    return cells;
  });
  const out: TableData = { head, rows };
  if (o.inputs !== undefined) {
    const n = o.inputs;
    if (typeof n !== 'number' || !Number.isInteger(n) || n < 1 || n > head.length - 1) fail(`${path}.inputs`, `は 1 以上 ${head.length - 1} 以下の整数でなければなりません`);
    out.inputs = n as number;
  }
  if (o.hl !== undefined) {
    const hl = arr(o.hl, `${path}.hl`).map((x, i) => {
      if (typeof x !== 'number' || !Number.isInteger(x) || x < 0 || x >= rows.length) return fail(`${path}.hl[${i}]`, `は 0〜${rows.length - 1} の整数でなければなりません`);
      return x;
    });
    if (new Set(hl).size !== hl.length) fail(`${path}.hl`, 'は重ならない番号でなければなりません');
    out.hl = hl;
  }
  if (o.caption !== undefined) out.caption = rich(o.caption, `${path}.caption`);
  return out;
}

/** 表のブロック・図(kind は呼び出し側が確かめ済み) */
export function tableOf(o: Record<string, unknown>, path: string): { kind: 'table' } & TableData {
  return { kind: 'table', ...tableData(o, path) };
}
