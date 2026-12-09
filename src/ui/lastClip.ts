// コピーしたものと、次に貼る基準の位置を覚える(T254・T275)。アプリを開いている間だけ。セーブには入れない。面をまたいで使える。
import type { GridPoint } from '../board/model';
import type { Clip } from './board/clipboard';

let clip: Clip | null = null;
let anchor: GridPoint | null = null;

export const lastClip = (): Clip | null => clip;

/** 前に貼った所の左上。コピーしてから貼っていなければ null(コピーした所が基準)。 */
export const lastClipAnchor = (): GridPoint | null => anchor;

/** コピーし直すと、基準はコピーした所へ戻る(null)。 */
export function setLastClip(next: Clip | null): void {
  clip = next;
  anchor = null;
}

export function setLastClipAnchor(next: GridPoint | null): void {
  anchor = next;
}
