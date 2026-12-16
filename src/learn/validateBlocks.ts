// ブロック線図(`blocks`)の検証(ゲート 71)。
import type { BlockItem, BlocksFigure } from './types';
import { arr, fail, obj, str } from './validate';

const MAX_TEXT = 10;

function short(v: unknown, path: string): string {
  const t = str(v, path);
  if ([...t].length > MAX_TEXT) fail(path, `は ${MAX_TEXT} 文字までです`);
  return t;
}

function item(v: unknown, path: string): BlockItem {
  const o = obj(v, path);
  const out: BlockItem = { label: short(o.label, `${path}.label`) };
  if (o.sub !== undefined) out.sub = short(o.sub, `${path}.sub`);
  if (o.input !== undefined) out.input = short(o.input, `${path}.input`);
  return out;
}

/** caption は呼ぶ側(validate.ts の figure)が足す */
export function blocksFigure(o: Record<string, unknown>, path: string): BlocksFigure {
  const list = arr(o.blocks, `${path}.blocks`);
  if (list.length < 1 || list.length > 4) fail(`${path}.blocks`, 'は 1〜4 個でなければなりません');
  const out: BlocksFigure = { kind: 'blocks', blocks: list.map((x, i) => item(x, `${path}.blocks[${i}]`)) };
  if (o.signals !== undefined) {
    const sig = arr(o.signals, `${path}.signals`);
    if (sig.length !== list.length + 1) fail(`${path}.signals`, `は blocks より 1 つ多い ${list.length + 1} 個でなければなりません`);
    out.signals = sig.map((x, i) => {
      if (x === '') return '';
      return short(x, `${path}.signals[${i}]`);
    });
  }
  return out;
}
