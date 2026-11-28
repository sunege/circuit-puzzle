import { h } from '../dom';
import { TREND_ARROW, TREND_LABEL, trendTitle } from '../measure';
import type { HeadPart } from '../measure';

/** 見出し行の項目を 1 行で出す。入りきらなければ短い表記 → 小さい文字 → 省略記号(CSS)の順に詰める。 */
export function renderHead(infoEl: HTMLElement, parts: HeadPart[], close: boolean): void {
  const make = (useShort: boolean): void => {
    infoEl.replaceChildren(
      ...parts.map((p) => {
        const cls = p.ok === null ? 'graph-metric' : p.ok ? 'graph-metric ok' : close ? 'graph-metric ng near' : 'graph-metric ng';
        const t = p.trend;
        const mark = t ? [h('span', { class: `trend ${t.kind}`, title: trendTitle(t) }, useShort ? TREND_ARROW[t.kind] : TREND_LABEL[t.kind])] : [];
        return h('span', { class: cls, title: p.text }, useShort && p.short ? p.short : p.text, ...mark);
      }),
    );
  };
  const overflows = (): boolean => [...infoEl.children].some((c) => c.scrollWidth > c.clientWidth + 1);
  infoEl.classList.remove('tight');
  make(false);
  if (!overflows()) return;
  if (parts.some((p) => p.short)) make(true);
  if (overflows()) infoEl.classList.add('tight'); // 文字を小さくする(それでも入らなければ …)
}
