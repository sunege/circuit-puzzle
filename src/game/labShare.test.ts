import { describe, expect, it } from 'vitest';
import { addPart, EMPTY_BOARD } from '../board/model';
import { DEFAULT_LAB_SETTINGS } from '../stages/lab';
import { toLabFile } from './labFile';
import { decodeLabShare, encodeLabShare, labHashOf, labShareUrl } from './labShare';
import { canPlayLab, createInitialSave, labUnlockedTypes } from './progress';
import { exportSave, parseSave } from './save';

const hasStreams = typeof CompressionStream === 'function' && typeof DecompressionStream === 'function';

describe.skipIf(!hasStreams)('URL 共有(T96)', () => {
  const board = addPart(EMPTY_BOARD, { type: 'resistor', x: 2, y: 2, rot: 0, value: 1000 });
  const file = toLabFile('テスト', DEFAULT_LAB_SETTINGS, board);

  it('encode → decode で戻る。base64url(+ / = なし)', async () => {
    const enc = await encodeLabShare(file);
    expect(enc).toMatch(/^[A-Za-z0-9_-]+$/);
    const r = await decodeLabShare(enc);
    expect(r).toEqual({ file });
  });
  it('壊れた文字列は error', async () => {
    expect(await decodeLabShare('!!!')).toHaveProperty('error');
    expect(await decodeLabShare('AAAA')).toHaveProperty('error');
    expect(await decodeLabShare('')).toHaveProperty('error');
  });
  it('別の format は error', async () => {
    const other = { ...file, format: 'other' };
    const bytes = new TextEncoder().encode(JSON.stringify(other));
    const s = new CompressionStream('deflate-raw');
    const wr = s.writable.getWriter();
    void wr.write(bytes);
    void wr.close();
    const out = new Uint8Array(await new Response(s.readable).arrayBuffer());
    const enc = btoa(String.fromCharCode(...out)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    expect(await decodeLabShare(enc)).toHaveProperty('error');
  });
});

describe('URL の組み立て', () => {
  it('#lab= を付け、古いハッシュは置き換える', () => {
    expect(labShareUrl('http://x/a?b=1#old', 'abc')).toBe('http://x/a?b=1#lab=abc');
    expect(labHashOf('#lab=abc')).toBe('abc');
    expect(labHashOf('#other=1')).toBeNull();
    expect(labHashOf('')).toBeNull();
  });
});

describe('授業モード(T96)', () => {
  const on = { ...createInitialSave(), classroom: true as const };
  it('実験室がすぐ開き、すべての種類が出る。オフで元どおり', () => {
    expect(canPlayLab(createInitialSave())).toBe(false);
    expect(canPlayLab(on)).toBe(true);
    expect(labUnlockedTypes(on)).toEqual(labUnlockedTypes({ ...createInitialSave(), debugUnlockAll: true }));
    expect(labUnlockedTypes(on)).toContain('opamp');
    const { classroom: _c, ...off } = on;
    expect(canPlayLab(off)).toBe(false);
    expect(labUnlockedTypes(off)).toEqual(['battery', 'resistor', 'acSource', 'ammeter', 'speaker']);
  });
  it('進行・コインは変えず、保存して読める', () => {
    expect(on.coins).toBe(0);
    expect(parseSave(JSON.parse(exportSave(on)))?.classroom).toBe(true);
    expect(parseSave({ ...createInitialSave(), classroom: 'yes' })).not.toHaveProperty('classroom');
  });
});
