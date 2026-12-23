import { CATALOG } from '../../board/catalog';
import type { PartType } from '../../board/model';
import { s } from '../board/svg';
import { h } from '../dom';
import { demoSeries, PART_CARDS } from '../partCards';
import type { DemoSpec } from '../partCards';
import { PART_SPECS } from '../partSpecs';
import { drawOverbars } from '../overbar';
import { openSheet } from '../sheet';
import type { Sheet } from '../sheet';
import { thumbPath, thumbRange, thumbY } from '../thumb';
import { symbolIcon } from '../tray';
import { specView } from './specView';

const DEMO_W = 300;
const DEMO_H = 90;

/** デモの小さな波形(0 V の線つき)。 */
function demoView(demo: DemoSpec): HTMLElement {
  const series = demoSeries(demo);
  const ref = demo.ref ? demoSeries(demo, undefined, demo.ref) : null; // 比べる 2 本目(T189)
  const range = thumbRange(ref ? [series, ref] : [series]);
  const zero = thumbY(0, range, DEMO_H);
  const svg = s(
    'svg',
    { class: 'card-demo-svg', viewBox: `0 0 ${DEMO_W} ${DEMO_H}`, preserveAspectRatio: 'none', role: 'img', 'aria-label': demo.caption },
    s('line', { class: 'thumb-zero', x1: 0, x2: DEMO_W, y1: zero, y2: zero }),
    ...(ref ? [s('path', { class: 'thumb-line card-demo-ref', d: thumbPath(ref, range, DEMO_W, DEMO_H) })] : []),
    s('path', { class: 'thumb-line probe-0', d: thumbPath(series, range, DEMO_W, DEMO_H) }),
  );
  return h('figure', { class: 'card-demo' }, svg, h('figcaption', { class: 'card-demo-caption' }, demo.caption));
}

/** 部品の説明カード(T62)。記号と名前・lead・箇条書き・あれば小さな波形。 */
/** `onClose` は利用者が閉じたときだけ呼ぶ(ほかのシートに置き換わったときは呼ばない)。 */
export function openPartCard(host: HTMLElement, type: PartType, onClose?: () => void): Sheet {
  const card = PART_CARDS[type];
  const sheet = openSheet(host, {
    title: CATALOG[type].label,
    className: 'part-card',
    body: [
      h('p', { class: 'card-lead' }, card.lead),
      h('ul', { class: 'card-points' }, ...card.points.map((p) => h('li', {}, p))),
      card.demo ? demoView(card.demo) : null,
      ...(PART_SPECS[type] ? specView(PART_SPECS[type]) : []),
    ].filter((n): n is HTMLElement => n !== null),
    actions: [{ label: '閉じる', primary: true, onClick: () => onClose?.() }],
    onDismiss: onClose,
  });
  sheet.el.querySelector('.sheet-title')?.prepend(symbolIcon(type));
  drawOverbars(sheet.el); // ラッチの S̄・R̄・Q̄(T382)
  return sheet;
}
