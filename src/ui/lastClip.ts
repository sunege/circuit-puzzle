// コピーしたものを覚える(T254)。アプリを開いている間だけ。セーブには入れない。面をまたいで使える。
import type { Clip } from './board/clipboard';

let clip: Clip | null = null;

export const lastClip = (): Clip | null => clip;

export function setLastClip(next: Clip | null): void {
  clip = next;
}
