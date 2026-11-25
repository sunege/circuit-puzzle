// 値の格子(valueGrid.ts)で使う、DOM に触れない計算(T37)。差し込みの行の位置と、ショップの −/＋ の可否。

/**
 * 描いたチップの上端の位置(offsetTop)から、格子の列数を求める。先頭のチップと同じ行に並ぶチップの数。
 * チップがなければ 1。
 */
export function countColumns(tops: readonly number[]): number {
  if (tops.length === 0) return 1;
  const first = tops[0];
  let n = 0;
  for (const t of tops) {
    if (Math.abs(t - (first ?? 0)) > 1) break;
    n++;
  }
  return Math.max(1, n);
}

/**
 * 選んだチップの行の直後に差し込むとき、差し込みの行の前に来るチップの数。
 * selected が範囲外なら -1(差し込まない)。
 */
export function detailInsertIndex(selected: number, columns: number, count: number): number {
  if (selected < 0 || selected >= count) return -1;
  const cols = Math.max(1, Math.floor(columns));
  return Math.min(count, (Math.floor(selected / cols) + 1) * cols);
}

/** ショップの −/＋ のボタンの可否。 */
export interface StepperState {
  buy1: boolean;
  buy5: boolean;
  sell1: boolean;
  sell5: boolean;
}

/**
 * 買える品物か(purchasable)、コイン、値段、手持ちから、±1・±5 を押せるかを決める。
 * ＋N は N 個分のコインがあるとき、−N は N 個以上持っているとき。未解放なら全部押せない。
 */
export function stepperState(purchasable: boolean, coins: number, price: number, owned: number): StepperState {
  if (!purchasable) return { buy1: false, buy5: false, sell1: false, sell5: false };
  return { buy1: coins >= price, buy5: coins >= price * 5, sell1: owned >= 1, sell5: owned >= 5 };
}
