/** 開発用の入口(window.__cp.measure)から、いま開いている play 画面の測定を呼ぶための受け渡し。 */
let measureHook: (() => void) | null = null;

export function setMeasureHook(fn: (() => void) | null): void {
  measureHook = fn;
}

export function runMeasureHook(): void {
  measureHook?.();
}
