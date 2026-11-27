// 再生の行のキーの対応表(T84)。DOM に触れない純粋な部分。

export type PlaybackKey =
  | { kind: 'toggle' }
  | { kind: 'step'; dir: -1 | 1; big: boolean }
  | { kind: 'edge'; to: 'start' | 'end' }
  | { kind: 'close' };

export interface KeyLike {
  key: string;
  shiftKey: boolean;
  ctrlKey: boolean;
  metaKey: boolean;
  altKey: boolean;
}

/**
 * キーに対応する再生の操作(なければ null)。
 * Space: ⏯、←/→: 1 段(Shift で大きく)、Home/End: 先頭/最後、Esc: ✕(編集に戻る)。
 */
export function playbackKeyAction(e: KeyLike): PlaybackKey | null {
  if (e.ctrlKey || e.metaKey || e.altKey) return null;
  switch (e.key) {
    case ' ':
      return e.shiftKey ? null : { kind: 'toggle' };
    case 'ArrowLeft':
      return { kind: 'step', dir: -1, big: e.shiftKey };
    case 'ArrowRight':
      return { kind: 'step', dir: 1, big: e.shiftKey };
    case 'Home':
      return { kind: 'edge', to: 'start' };
    case 'End':
      return { kind: 'edge', to: 'end' };
    case 'Escape':
      return { kind: 'close' };
    default:
      return null;
  }
}
