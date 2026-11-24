import type { JudgeResult } from '../../judge/judge';
import type { StageDef } from '../../stages/types';
import { getTarget } from '../../stages/target';
import { h } from '../dom';
import { openSheet } from '../sheet';
import type { Sheet } from '../sheet';

export interface ResultOptions {
  stage: StageDef;
  result: JudgeResult;
  /** 面 10 のように次がないとき true(「次の面へ」が「一覧へ」になる)。 */
  isLast: boolean;
  onNext(): void;
  /** このクリアで増えたコイン(0 なら受け取り済み)。 */
  coinsEarned: number;
  onShop(): void;
}

/** 結果シートの数値の行。ripple の面は誤差の代わりに平均とリップルを出す。 */
export function resultMetrics(stage: StageDef, result: JudgeResult): string[] {
  if (stage.judge.type !== 'ripple') return [`誤差 ${(result.error * 100).toFixed(1)}%`];
  const average = getTarget(stage).average;
  if (result.average === undefined || result.ripple === undefined || average === undefined) {
    return [`誤差 ${(result.error * 100).toFixed(1)}%`];
  }
  const v = (x: number): string => `${Number(x.toPrecision(3))} V`;
  return [
    `平均 ${v(result.average)}(目標 ${v(average)}、誤差 ${(result.error * 100).toFixed(1)}%)`,
    `リップル ${v(result.ripple)}(上限 ${v(stage.judge.rippleMaxV)})`,
  ];
}

export interface StarItem {
  key: 'clear' | 'precision' | 'cost';
  label: string;
  earned: boolean;
}

/** 星 3 つ(誤差・精度・コスト)の表示用の並び。 */
export function starItems(stars: JudgeResult['stars']): StarItem[] {
  return [
    { key: 'clear', label: '誤差 5% 以内', earned: stars.clear },
    { key: 'precision', label: '精度 1% 以内', earned: stars.precision },
    { key: 'cost', label: 'コスト 想定解以下', earned: stars.cost },
  ];
}

/** クリア時の結果シート。星・誤差・回路の名前を見せる。 */
export function showResult(host: HTMLElement, opts: ResultOptions): Sheet {
  const { stage, result, isLast } = opts;
  const stars = h(
    'ul',
    { class: 'stars' },
    ...starItems(result.stars).map((item, i) =>
      h(
        'li',
        // 星は 0.25 秒間隔で 1 つずつ点く(--i は CSS の遅れの倍率。reduced-motion では一度に)
        { class: item.earned ? 'star earned' : 'star missed', 'data-star': item.key, style: `--i: ${i}` },
        // 色だけに頼らず、形(★/☆)と文字でも取れた・取れていないを示す
        h('span', { class: 'star-mark', 'aria-hidden': 'true' }, item.earned ? '★' : '☆'),
        h('span', { class: 'star-label' }, item.label),
        h('span', { class: 'star-state' }, item.earned ? '獲得' : 'まだ'),
      ),
    ),
  );
  return openSheet(host, {
    title: 'クリア!',
    className: 'result',
    body: [
      ...resultMetrics(stage, result).map((line) => h('p', { class: 'result-error' }, line)),
      stars,
      opts.coinsEarned > 0
        ? h('p', { class: 'result-coins' }, `+${opts.coinsEarned} コイン`)
        : h('p', { class: 'result-coins none' }, '新しいコインはありません(星を増やすともらえます)'),
      h('p', { class: 'result-name' }, '実はこれは『', h('strong', {}, stage.circuitName), '』です'),
    ],
    actions: [
      { label: '続ける', onClick: () => {} },
      { label: 'ショップへ', onClick: opts.onShop },
      { label: isLast ? '一覧へ' : '次の面へ', primary: true, onClick: opts.onNext },
    ],
  });
}
