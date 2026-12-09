import type { BoardState } from '../../board/model';
import { stageMarkers } from '../../stages/types';
import type { StageDef } from '../../stages/types';
import { CELL } from '../board/geometry';
import { s } from '../board/svg';
import { coachPlan, coachStep, coachWire } from '../coach';
import type { CoachStep } from '../coach';
import type { BoardBanner } from './boardBanner';

export interface CoachOptions {
  stage: StageDef;
  /** 盤の svg。案内の層(`.coach-layer`)を末尾に足す。 */
  svg: SVGSVGElement;
  banner: BoardBanner;
  /** 「▶ 出力」ボタン。'run' の段階で `.coach` を付けて光らせる。 */
  runButton: HTMLElement;
  /** 確定した盤面。 */
  getBoard(): BoardState;
  hasRun(): boolean;
  isBusy(): boolean;
}

export interface Coach {
  /** 段階を見直して、バナー・ボタン・盤の上の層を合わせる。盤面を描き直した直後は state を渡す。 */
  update(state?: { armed: boolean; wiring: boolean }): void;
}

const MESSAGES: Record<CoachStep, string> = {
  place: 'トレイから電池を選んで、ボードをタップして置こう',
  wire: '端子から指でなぞって、線を引こう',
  run: '▶ 出力 を押して、測ってみよう',
};

const reducedMotion = (): boolean =>
  typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** はじめの案内(面 1。T63)。`stage.coach` のない面・クリア済みの面では何もしない。 */
export function createCoach(opts: CoachOptions, enabled: boolean): Coach {
  if (!opts.stage.coach || !enabled) return { update: () => {} };
  const { stage, svg } = opts;
  let last = { armed: false, wiring: false };
  // 同じ線の層は作り直さず使い回す(盤を描き直しても指の動きが最初に戻らない)
  let layer: { key: string; el: SVGElement } | null = null;

  const makeLayer = (path: { x: number; y: number }[], key: string): SVGElement => {
    if (layer?.key === key) return layer.el;
    const d = path.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x * CELL} ${p.y * CELL}`).join(' ');
    const end = path[path.length - 1];
    const prev = path[path.length - 2];
    const angle = (Math.atan2(end.y - prev.y, end.x - prev.x) * 180) / Math.PI;
    const finger = s('circle', { r: 11, class: 'coach-finger', cx: 0, cy: 0 });
    if (reducedMotion()) {
      finger.setAttribute('cx', String(path[0].x * CELL));
      finger.setAttribute('cy', String(path[0].y * CELL));
    } else {
      finger.append(
        s('animateMotion', { dur: '1.4s', repeatCount: 'indefinite', path: d, keyPoints: '0;1;1', keyTimes: '0;0.8;1', calcMode: 'linear' }),
      );
    }
    const el = s(
      'g',
      { class: 'coach-layer' },
      s('path', { d, class: 'coach-line' }),
      s('path', { d: 'M-9 -7 L0 0 L-9 7', class: 'coach-arrow', transform: `translate(${end.x * CELL} ${end.y * CELL}) rotate(${angle})` }),
      finger,
    );
    layer = { key, el };
    return el;
  };

  const update = (state?: { armed: boolean; wiring: boolean }): void => {
    if (state) last = state;
    const board = opts.getBoard();
    const markers = stageMarkers(stage, board);
    const step = coachStep(stage, board, markers, opts.hasRun());
    const quiet = last.armed || last.wiring || opts.isBusy();
    opts.banner.setCoach(step ? MESSAGES[step] : null);
    opts.runButton.classList.toggle('coach', step === 'run' && !quiet);
    // 盤の svg が描き直されると層は外れる。段階が 'wire' で静かなときだけ末尾に足す
    const wire = step === 'wire' && !quiet ? coachWire(stage, board, markers) : null;
    if (!wire) {
      layer?.el.remove();
      return;
    }
    const plan = coachPlan(board, wire);
    const path = [plan[0].from, ...plan.map((seg) => seg.to)];
    const key = path.map((p) => `${p.x},${p.y}`).join(' ');
    svg.append(makeLayer(path, key));
  };
  return { update };
}
