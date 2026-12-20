import { explainOf } from '../../learn/explain';
import type { JudgeResult } from '../../judge/judge';
import type { StageDef } from '../../stages/types';
import { getTarget } from '../../stages/target';
import { oscillationParts, oscillationProbeLine, oscillationSummaries } from '../oscillationParts';
import { h } from '../dom';
import { inline } from '../learnInline';
import { buildLogicTable } from '../logicTable';
import { symbolIcon } from '../tray';
import type { NextPreview } from '../partCards';
import { CATALOG } from '../../board/catalog';
import { openSheet } from '../sheet';
import type { Sheet } from '../sheet';
import { AUTO_COLLAPSE_MS, watchIdle } from './idleWatch';

/** ブラックボックスの面の答え方(T106)。tries = 正解を含めて答えた回数、measures = 答えるまでの「出力」の回数。 */
export interface AnswerStats {
  tries: number;
  measures: number;
  budget: number;
}

export interface ResultOptions {
  stage: StageDef;
  result: JudgeResult;
  /** ブラックボックスの面(T106)。星の説明と数値の行をこの意味にする */
  answer?: AnswerStats;
  /** 最後の面(面 30)のように次がないとき true(「次の面へ」が「一覧へ」になる)。 */
  isLast: boolean;
  /** 全面クリアなどの一言(`finaleText`)。なければ出さない。 */
  finale?: string | null;
  /** 次の面の予告(`nextPreview`)。最後の面や渡さないときは出さない。 */
  next?: NextPreview | null;
  onNext(): void;
  /** このクリアで増えたコイン(0 なら受け取り済み)。 */
  coinsEarned: number;
  /** 次へのボタンの文字(省くと「次の面へ」か「一覧へ」)。試しに遊ぶ面で使う(T109)。 */
  nextLabel?: string;
  /** 「解説を見る」(解説のない自作の問題は「想定解を見る」)。結果シートを閉じてから呼ばれる。 */
  onReference(): void;
}

/** 結果シートの数値の行。ripple の面は誤差の代わりに平均とリップル、oscillation の面は周波数と振れ幅を出す。 */
export function resultMetrics(stage: StageDef, result: JudgeResult, answer?: AnswerStats): string[] {
  if (answer) return [`答えた回数 ${answer.tries} 回・測った回数 ${answer.measures} 回`];
  if (stage.judge.type === 'oscillation') {
    const oscs = oscillationSummaries(stage, getTarget(stage), result);
    const [first, second] = oscs;
    if (first && second) return oscs.map(oscillationProbeLine); // 測定点ごとに 1 行(T59)
    if (first) return oscillationParts(first).map((p) => p.text);
  }
  if (stage.judge.type === 'logic') {
    const cells = result.logic?.flat() ?? [];
    return [`真理値表 ${cells.filter((c) => c.ok).length}/${cells.length} 一致`];
  }
  if (stage.judge.type === 'waveform' && result.perProbe.length >= 2) {
    return result.perProbe.map((e, k) => `${stage.probes[k]?.label ?? `OUT${k + 1}`} 誤差 ${(e * 100).toFixed(1)}%`);
  }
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

/** 星 3 つ(誤差・精度・コスト)の表示用の並び。answer があればブラックボックスの意味(正解・1 回目で正解・測った回数。T106)。 */
export function clearStarLabel(tolerance = 0.05): string {
  return `誤差 ${Number((tolerance * 100).toFixed(1))}% 以内`;
}

/** 精度の星の文言(precision は誤差の上限。省略は 1%)。 */
export function precisionStarLabel(precision = 0.01): string {
  return `精度 ${Number((precision * 100).toFixed(1))}% 以内`;
}

/** 面の判定から精度の星の上限を取り出す(なければ undefined)。 */
export function judgePrecision(judge: StageDef['judge']): number | undefined {
  return 'precision' in judge ? judge.precision : undefined;
}

/** 面の判定から合格の許容幅を取り出す(tolerance のない判定は null)。 */
export function judgeTolerance(judge: StageDef['judge']): number | undefined {
  return 'tolerance' in judge ? judge.tolerance : undefined;
}

export function starItems(
  stars: JudgeResult['stars'],
  answer?: Pick<AnswerStats, 'budget'>,
  logic = false,
  tolerance?: number,
  precision?: number,
): StarItem[] {
  if (answer) {
    return [
      { key: 'clear', label: '正解', earned: stars.clear },
      { key: 'precision', label: '1 回目で正解', earned: stars.precision },
      { key: 'cost', label: `測った回数 ${answer.budget} 回以内`, earned: stars.cost },
    ];
  }
  if (logic) {
    // 論理の面(T113): 全部の 0/1 が合う・電圧も想定解に近い
    return [
      { key: 'clear', label: 'すべての行が一致', earned: stars.clear },
      { key: 'precision', label: '電圧が想定解の ±0.5 V 以内', earned: stars.precision },
      { key: 'cost', label: 'コスト 想定解以下', earned: stars.cost },
    ];
  }
  return [
    { key: 'clear', label: clearStarLabel(tolerance), earned: stars.clear },
    { key: 'precision', label: precisionStarLabel(precision), earned: stars.precision },
    { key: 'cost', label: 'コスト 想定解以下', earned: stars.cost },
  ];
}

const STAR_NAME: Record<StarItem['key'], string> = { clear: 'クリア', precision: '精度', cost: 'コスト' };

/**
 * 面の一覧に出す「あと: 精度・コスト」。クリア済みで星が 3 つそろっていない面だけ。
 * 取っていない星の名前を、星の並び順に「・」でつなぐ。それ以外は null。
 */
export function remainingStarsText(cleared: boolean, stars: JudgeResult['stars'] | undefined): string | null {
  if (!cleared || !stars) return null;
  const rest = starItems(stars).filter((i) => !i.earned);
  return rest.length === 0 ? null : `あと: ${rest.map((i) => STAR_NAME[i.key]).join('・')}`;
}

/**
 * 結果シートの締めの一言(T55、T79)。このクリアで全面がそろった回だけ「全 N 面クリア!…」、
 * それ以外で最後の面なら残りの面の数(残りなしは null)、それ以外は null。
 */
export function finaleText(
  isLast: boolean,
  clearedBefore: number,
  clearedAfter: number,
  stageCount: number,
): string | null {
  if (clearedBefore < stageCount && clearedAfter >= stageCount) return `全 ${stageCount} ステージをクリア! おめでとうございます`;
  if (isLast && clearedAfter < stageCount) return `最後のステージをクリア! まだクリアしていないステージが ${stageCount - clearedAfter} 個あります`;
  return null;
}

/** たたんだ結果シートのバーの文(「クリア! ★★☆ +35 コイン」)。 */
export function resultBarText(stars: JudgeResult['stars'], coinsEarned: number): string {
  const marks = starItems(stars)
    .map((i) => (i.earned ? '★' : '☆'))
    .join('');
  return coinsEarned > 0 ? `クリア! ${marks} +${coinsEarned} コイン` : `クリア! ${marks}`;
}

/**
 * クリア時の結果シート。星・誤差・回路の名前を見せる。
 * 「波形を見る ▾」で下端の 1 行のバーにたため、バーを押すと戻る(T35。広い画面ではシートがグラフを隠さないので出さない)。
 * たたんでいる間も外側のタップでは閉じない(Esc は元に戻す)。
 * 出してから 4 秒たつか、外側(盤・グラフ・再生の行)をタップするとたたむ(シートに触れている間は数えない。T84)。
 * たたんでいる間は盤・グラフ・再生の行を触れ、キーも後ろの画面に通る。広い画面は右の列のシートがそのまま残る(Esc で閉じる)。
 */
export function showResult(host: HTMLElement, opts: ResultOptions): Sheet {
  const { stage, result, isLast } = opts;
  const stars = h(
    'ul',
    { class: 'stars' },
    ...starItems(result.stars, opts.answer, stage.judge.type === 'logic', judgeTolerance(stage.judge), judgePrecision(stage.judge)).map((item, i) =>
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
  let collapsed = false;
  const peek = h('button', { class: 'btn result-peek', type: 'button', 'aria-label': '結果をたたんで波形を見る' }, '波形を見る ▾');
  const bar = h(
    'button',
    { class: 'result-bar', type: 'button', 'aria-label': '結果を開く' },
    h('span', { class: 'result-bar-text' }, resultBarText(result.stars, stage.custom ? 0 : opts.coinsEarned)),
    h('span', { class: 'result-bar-open' }, '結果 ▴'),
  );
  let stopIdle = (): void => {};
  const setCollapsed = (on: boolean, auto = false): void => {
    collapsed = on;
    sheet.el.classList.toggle('peek', on);
    if (on) stopIdle();
    if (!auto) (on ? bar : peek).focus();
    else if (sheet.el.contains(document.activeElement) && document.activeElement instanceof HTMLElement) document.activeElement.blur(); // Space が主ボタンに効かないように
  };
  peek.addEventListener('click', () => setCollapsed(true));
  bar.addEventListener('click', () => setCollapsed(false));

  const explain = explainOf(stage.id); // 自作の問題にはない(「想定解を見る」のまま。T343)
  const sheet = openSheet(host, {
    title: 'クリア!',
    className: 'result',
    passKeys: () => collapsed,
    interceptDismiss: (how) => {
      if (!collapsed) {
        if (how === 'outside') setCollapsed(true, true); // 盤・グラフ・再生の行に触れたらたたむ
        return how === 'outside';
      }
      if (how !== 'escape') return true;
      if (sheet.el.classList.contains('docked')) return false; // 広い画面: たたんでも見た目は同じなので、Esc で閉じる
      setCollapsed(false);
      return true;
    },
    body: [
      peek,
      ...(opts.finale ? [h('p', { class: 'result-finale' }, opts.finale)] : []),
      // 測定点が 2 つの面は行が長いので、1 段小さい文字にして高さを抑える(T59)
      ...resultMetrics(stage, result, opts.answer).map((line) => h('p', { class: stage.probes.length > 1 ? 'result-error multi' : 'result-error' }, line)),
      ...(stage.judge.type === 'logic' ? [buildLogicTable(stage, result.logic ?? null)] : []), // 真理値表(T113)
      stars,
      ...(stage.custom || stage.lesson
        ? [] // 自作の問題・単元の面は報酬・コインなし(T110・T144)
        : [
            opts.coinsEarned > 0
              ? h('p', { class: 'result-coins' }, `+${opts.coinsEarned} コイン`)
              : h('p', { class: 'result-coins none' }, '新しいコインはありません(星を増やすともらえます)'),
          ]),
      h('p', { class: 'result-name' }, '実はこれは『', h('strong', {}, stage.circuitName), '』です'),
      ...(explain ? [h('p', { class: 'result-summary' }, ...inline(explain.summary))] : []),
      ...(opts.next ? [nextLine(opts.next)] : []),
    ],
    actions: [
      { label: '続ける', onClick: () => {} },
      { label: explain ? '解説を見る' : '想定解を見る', onClick: opts.onReference },
      { label: opts.nextLabel ?? (isLast ? '一覧へ' : '次のステージへ'), primary: true, onClick: opts.onNext },
    ],
  });
  sheet.el.append(bar);
  stopIdle = watchIdle(sheet.el.querySelector<HTMLElement>('.sheet') ?? sheet.el, AUTO_COLLAPSE_MS, () => setCollapsed(true, true));
  return sheet;
}

/** 「次は: 面 6『ゆっくり上がる』」と、新しい素子があれば記号つきの「新しい部品: コンデンサ」(T62)。 */
function nextLine(next: NextPreview): HTMLElement {
  return h(
    'p',
    { class: 'result-next' },
    h('span', {}, `次は: ステージ ${next.no}『${next.title}』`),
    next.newPart
      ? h('span', { class: 'result-next-new' }, symbolIcon(next.newPart), `新しい部品: ${CATALOG[next.newPart].label}`)
      : null,
  );
}
