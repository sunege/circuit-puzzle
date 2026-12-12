// 机の飾りの「絵の動き」の共通の部品(T301・T302)。飾りごとの作り方は deskAnim.ts と deskAnimMore.ts。
import type { DeskEvent, DeskView } from '../deskPlay';

export interface ItemAnim {
  /** 見た目を今の状態に合わせる(押したあと・時間で変わったとき)。 */
  sync(view: DeskView): void;
  /** 押して起きたことの動きを始める(sync のあとに呼ぶ)。 */
  play(event: DeskEvent, view: DeskView): void;
  /** 連鎖でこの飾りの番が来たときの短い動き。`ms` は連鎖が終わるまでの時間(終わると sync で元に戻る)。 */
  chain(ms: number): void;
  /** 直前が長押しだったら true(1 回読むと false)。長押しのあとの click を、ふつうの押下にしないため。 */
  consumeHold?(): boolean;
  /** 動いている最中のタイマーを止める。 */
  destroy(): void;
}

export interface Parts {
  /** 飾りのボタン。 */
  btn: HTMLElement;
  /** 絵(植物は段が変わると作り直す)。 */
  icon(): SVGSVGElement;
  /** はみ出す効果を置く重ねる層。 */
  fx: HTMLElement;
  /** destroy で止めるタイマー。 */
  timers: number[];
}

export type Maker = (parts: Parts) => ItemAnim;

/** 動きを始め直す(前の `a-*` の動きは外し、レイアウトを確定させてから付ける)。 */
export function kick(el: Element, cls: string): void {
  for (const old of Array.from(el.classList)) if (old.startsWith('a-')) el.classList.remove(old);
  el.classList.remove(cls);
  void el.getBoundingClientRect();
  el.classList.add(cls);
}

/** `ms` の間だけ動かして外す。 */
export function flash({ timers }: Parts, el: Element, cls: string, ms: number): void {
  kick(el, cls);
  timers.push(window.setTimeout(() => el.classList.remove(cls), ms));
}

export const reducedMotion = (): boolean => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
