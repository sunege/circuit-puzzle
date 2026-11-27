// 触れていないあいだだけ数える待ち時間(T84。結果シートの自動たたみ用)。DOM の入り口だけ。

/** 結果シートを出してから自動でたたむまで [ms]。 */
export const AUTO_COLLAPSE_MS = 4000;
/** 触れている間にもう一度確かめるまで [ms]。 */
const RECHECK_MS = 500;

/**
 * box の中にポインタが乗っている・フォーカスが移ってきた間は数えず、
 * ms たって box に触れていなければ onIdle を 1 度呼ぶ。戻り値で止める。
 * 見張りを始める前からあるフォーカス(シートを開いたときの主ボタン)は触れたことにしない。
 */
export function watchIdle(box: HTMLElement, ms: number, onIdle: () => void): () => void {
  let hovered = false;
  let focused = false;
  let timer = 0;
  const check = (): void => {
    timer = 0;
    if (!box.isConnected) return;
    if (hovered || focused) timer = window.setTimeout(check, RECHECK_MS);
    else onIdle();
  };
  const enter = (): void => void (hovered = true);
  const leave = (): void => void (hovered = false);
  const focusIn = (): void => void (focused = true);
  const focusOut = (): void => void (focused = false);
  box.addEventListener('pointerenter', enter);
  box.addEventListener('pointerleave', leave);
  box.addEventListener('focusin', focusIn);
  box.addEventListener('focusout', focusOut);
  timer = window.setTimeout(check, ms);
  return () => {
    window.clearTimeout(timer);
    box.removeEventListener('pointerenter', enter);
    box.removeEventListener('pointerleave', leave);
    box.removeEventListener('focusin', focusIn);
    box.removeEventListener('focusout', focusOut);
  };
}
