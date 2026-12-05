import { h } from '../dom';
import { CLOSE_TEXT } from '../measure';
import type { MeasureHints } from '../measure';

export interface GraphStatusOptions {
  /** 状態の行(`.graph-status`)。中身がなくても 1 行ぶんの高さを取る。 */
  row: HTMLElement;
  /** 手がかりの全文を重ねる先(グラフ本体)。 */
  overlayHost: HTMLElement;
  /** グラフ全体。この外を押したら全文を閉じる。 */
  area: HTMLElement;
}

export interface GraphStatus {
  /** 外れた測定の手がかり(なければ null)。 */
  setHints(hints: MeasureHints | null): void;
  /** テスターの入り切りと「2 点の差」(ピンが 2 本でなければ null)。 */
  setTester(on: boolean, diff: string | null): void;
  /** オシロのピンを立てる状態か(T257)と、もう「出力」したか。 */
  setScope(on: boolean, measured: boolean): void;
  destroy(): void;
}

const TESTER_GUIDE = 'ピンを 2 本立てると 2 点の差が出ます';
const SCOPE_GUIDE = '点をタップすると、その電圧の波形がグラフに重なります(2 本まで)';
const SCOPE_NEED_RUN = '「出力」を押すと波形が出ます';

/** 1 行の手がかり(先頭に「おしい!」を付けることがある)。 */
function hintLine(hints: MeasureHints, line: string, first: boolean): Node[] {
  if (!(hints.close && first)) return [document.createTextNode(line)];
  return [h('strong', { class: 'hint-close' }, CLOSE_TEXT), document.createTextNode(line ? ` ${line}` : '')];
}

/**
 * グラフの見出し行の下の 1 行(外れたときの手がかり > オシロの案内 > テスターの 2 点の差・案内 > 空)。
 * 行の高さは中身によらず一定で、手がかりの全文はタップでグラフ本体の上に重ねて出す(レイアウトの高さは変えない)。
 */
export function createGraphStatus(opts: GraphStatusOptions): GraphStatus {
  const { row, overlayHost, area } = opts;
  const full = h('div', { class: 'graph-status-full', hidden: '', 'aria-live': 'polite' });
  overlayHost.append(full);

  let hints: MeasureHints | null = null;
  let testerOn = false;
  let diff: string | null = null;
  let scope: string | null = null; // オシロの案内(ピンを立てる間だけ)

  const expandable = (): boolean => hints !== null;
  const isOpen = (): boolean => !full.hidden;

  const setOpen = (open: boolean): void => {
    const next = open && expandable();
    full.hidden = !next;
    if (expandable()) row.setAttribute('aria-expanded', String(next));
  };

  const renderFull = (): void => {
    if (!hints) {
      full.replaceChildren();
      return;
    }
    const h0 = hints;
    const lines = h0.lines.length > 0 ? h0.lines : [''];
    const note = h0.note ? [h('div', { class: 'graph-hint graph-trend' }, h0.note)] : [];
    full.replaceChildren(...lines.map((line, i) => h('div', { class: 'graph-hint' }, ...hintLine(h0, line, i === 0))), ...note);
    full.classList.toggle('dim', h0.dim);
  };

  const render = (): void => {
    row.classList.remove('hint', 'tester', 'dim', 'expandable');
    if (hints) {
      const lines = hints.lines.length > 0 ? hints.lines : [''];
      const more = lines.length > 1 ? [h('span', { class: 'status-more', 'aria-hidden': 'true' }, ' …')] : [];
      row.replaceChildren(h('span', { class: 'status-text' }, ...hintLine(hints, lines[0], true)), ...more);
      row.classList.add('hint', 'expandable');
      row.classList.toggle('dim', hints.dim);
      row.setAttribute('role', 'button');
      row.tabIndex = 0;
      row.setAttribute('aria-label', `手がかり: ${(hints.close ? [CLOSE_TEXT, ...lines] : lines).join(' ')}(タップで全文)`);
      row.setAttribute('aria-expanded', String(isOpen()));
    } else {
      row.removeAttribute('role');
      row.removeAttribute('tabindex');
      row.removeAttribute('aria-label');
      row.removeAttribute('aria-expanded');
      if (scope !== null) {
        row.replaceChildren(h('span', { class: 'status-text' }, scope));
        row.classList.add('tester', 'dim');
      } else if (testerOn) {
        row.replaceChildren(h('span', { class: 'status-text' }, diff ?? TESTER_GUIDE));
        row.classList.add('tester');
        row.classList.toggle('dim', diff === null);
      } else {
        row.replaceChildren();
      }
    }
    renderFull();
    if (!expandable()) setOpen(false);
  };

  const toggle = (): void => setOpen(!isOpen());
  const onClick = (): void => {
    if (expandable()) toggle();
  };
  const onKey = (e: KeyboardEvent): void => {
    if (!expandable() || (e.key !== 'Enter' && e.key !== ' ')) return;
    e.preventDefault();
    toggle();
  };
  // 全文そのものを押しても閉じる(グラフ本体の演出の飛ばしは演出中だけなので邪魔しない)
  const onFullClick = (): void => setOpen(false);
  // グラフの外を押したら閉じる
  const onDocDown = (e: PointerEvent): void => {
    if (isOpen() && e.target instanceof Node && !area.contains(e.target)) setOpen(false);
  };

  row.addEventListener('click', onClick);
  row.addEventListener('keydown', onKey);
  full.addEventListener('click', onFullClick);
  document.addEventListener('pointerdown', onDocDown, true);
  render();

  return {
    setHints(next) {
      hints = next;
      render();
    },
    setTester(on, d) {
      testerOn = on;
      diff = on ? d : null;
      render();
    },
    setScope(on, measured) {
      scope = on ? (measured ? SCOPE_GUIDE : SCOPE_NEED_RUN) : null;
      render();
    },
    destroy() {
      document.removeEventListener('pointerdown', onDocDown, true);
      full.remove();
    },
  };
}
