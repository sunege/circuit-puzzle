import { describe, expect, it } from 'vitest';
import { playbackKeyAction } from './playbackKeys';
import type { KeyLike } from './playbackKeys';

const key = (k: string, mod: Partial<KeyLike> = {}): KeyLike => ({ key: k, shiftKey: false, ctrlKey: false, metaKey: false, altKey: false, ...mod });

describe('playbackKeyAction', () => {
  it('Space は ⏯、Esc は ✕', () => {
    expect(playbackKeyAction(key(' '))).toEqual({ kind: 'toggle' });
    expect(playbackKeyAction(key('Escape'))).toEqual({ kind: 'close' });
  });
  it('←/→ は 1 段、Shift で大きく', () => {
    expect(playbackKeyAction(key('ArrowLeft'))).toEqual({ kind: 'step', dir: -1, big: false });
    expect(playbackKeyAction(key('ArrowRight', { shiftKey: true }))).toEqual({ kind: 'step', dir: 1, big: true });
  });
  it('Home/End は先頭と最後', () => {
    expect(playbackKeyAction(key('Home'))).toEqual({ kind: 'edge', to: 'start' });
    expect(playbackKeyAction(key('End'))).toEqual({ kind: 'edge', to: 'end' });
  });
  it('修飾キー(Ctrl/⌘/Alt)つきと無関係なキーは対応しない', () => {
    expect(playbackKeyAction(key('ArrowLeft', { ctrlKey: true }))).toBeNull();
    expect(playbackKeyAction(key(' ', { metaKey: true }))).toBeNull();
    expect(playbackKeyAction(key('a'))).toBeNull();
  });
});
