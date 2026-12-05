// パズルの面のグラフの見出し行の「表示」(電圧の拡大・上下の移動)と「カーソル」(T256)。表示の状態は面を開いている間だけ。
import { h } from '../dom';
import type { GraphGeometry } from '../graph';
import { createLabViewControls } from './labViewControls';
import { createCursorButton } from './labCursorButton';
import { createLabScope } from './labScope';
import type { LabScope } from './labScope';

export interface PuzzleHeadButtonsOptions {
  durationS: number;
  /** 表示の状態が変わったときの描き直し。 */
  refresh(): void;
  host(): HTMLElement;
  anchor(): HTMLElement;
  keepOpen(target: Node): boolean;
  graphBody: HTMLElement;
  graphSvg: SVGSVGElement;
  geometry(): GraphGeometry | null;
  /** 判定区間を拡大している間は電圧の拡大を使えない(「表示」が押せなくなる)。 */
  blocked(): boolean;
}

export interface PuzzleHeadButtons {
  el: HTMLElement;
  scope: LabScope;
  /** 押せる状態を合わせる(判定区間の拡大を切り替えたとき)。 */
  sync(): void;
  destroy(): void;
}

export function createPuzzleHeadButtons(o: PuzzleHeadButtonsOptions): PuzzleHeadButtons {
  const sync = (): void => (controls.sync(), cursor.sync(false));
  const scope = createLabScope(() => (o.refresh(), sync()), o.durationS);
  const controls = createLabViewControls({ ...o, scope, mode: () => 'wave', playTime: () => null, puzzle: true });
  const cursor = createCursorButton(scope, o.geometry);
  return { el: h('span', { class: 'graph-puzzle-buttons' }, controls.el, cursor.el), scope, sync, destroy: controls.destroy };
}
