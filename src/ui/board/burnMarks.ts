// 焼けた部品・熱い部品の見せ方(T102・T135)。盤の時刻に合わせて、部品を黒くして煙を立てる(焼けた)、
// 橙色のにじみと波線を付ける(熱い)。盤を描き直したら reattach で付け直す。
import { rotatePx } from './geometry';
import { s } from './svg';

export const BURN_SMOKE_CLASS = 'burn-smoke';
export const BURN_HEAT_CLASS = 'burn-heat';

export interface PartTime {
  partId: string;
  atS: number;
}

export interface Marks {
  burned: string[];
  hot: string[];
}

/** 時刻 t に「焼けた」「熱い」部品の id(atS ≤ t)。純粋。 */
export function marksAt(burned: readonly PartTime[], hot: readonly PartTime[], t: number): Marks {
  const upTo = (list: readonly PartTime[]): string[] => list.filter((b) => b.atS <= t + 1e-9).map((b) => b.partId);
  return { burned: upTo(burned), hot: upTo(hot) };
}

export interface BurnMarks {
  /** 測定のたびに、焼けた・熱い部品とその時刻を渡す(印は setTime で付く)。 */
  set(burned: readonly PartTime[], hot: readonly PartTime[]): void;
  /** 盤の時刻を渡す。焼けた・熱い部品の集まりが変わったときだけ印を付け直す。 */
  setTime(t: number): void;
  /** 盤や電位の層が描き直されて印が外れていたら付け直す。 */
  reattach(): void;
  clear(): void;
}

/** 部品の transform(`translate(x y) rotate(r)`)から基準点と回転を読む。 */
function readTransform(g: Element): { x: number; y: number; rot: number } {
  const m = /translate\(([-\d.]+) ([-\d.]+)\) rotate\(([-\d.]+)\)/.exec(g.getAttribute('transform') ?? '');
  return m ? { x: Number(m[1]), y: Number(m[2]), rot: Number(m[3]) } : { x: 0, y: 0, rot: 0 };
}

export function createBurnMarks(svg: SVGSVGElement): BurnMarks {
  let burnedList: readonly PartTime[] = [];
  let hotList: readonly PartTime[] = [];
  let now: Marks = { burned: [], hot: [] };

  const strip = (): void => {
    svg.querySelectorAll(`.${BURN_SMOKE_CLASS}, .${BURN_HEAT_CLASS}`).forEach((e) => e.remove());
    svg.querySelectorAll('.burned, .hot').forEach((e) => e.classList.remove('burned', 'hot'));
  };

  const bodiesOf = (id: string): Element[] => Array.from(svg.querySelectorAll(`g.part[data-part="${CSS.escape(id)}"], .pot-body[data-part="${CSS.escape(id)}"]`));

  /** 記号の中央の少し上(局所座標 (40, 0) から up だけ上)に置く印の g */
  const markAt = (g: Element, cls: string, up: number): SVGGElement => {
    const { x, y, rot } = readTransform(g);
    const [dx, dy] = rotatePx(40, 0, rot);
    return s('g', { class: cls, transform: `translate(${x + dx} ${y + dy - up})`, 'aria-hidden': 'true' });
  };

  const apply = (): void => {
    strip();
    for (const id of now.burned) {
      const bodies = bodiesOf(id);
      bodies.forEach((e) => e.classList.add('burned'));
      const g = bodies.find((e) => e.matches('g.part'));
      if (!g) continue;
      const smoke = markAt(g, BURN_SMOKE_CLASS, 14);
      for (let k = 0; k < 3; k++) smoke.append(s('circle', { class: `puff puff-${k}`, cx: (k - 1) * 9, cy: 0, r: 5 + k }));
      svg.append(smoke);
    }
    for (const id of now.hot) {
      const bodies = bodiesOf(id);
      bodies.forEach((e) => e.classList.add('hot'));
      const g = bodies.find((e) => e.matches('g.part'));
      if (!g) continue;
      const heat = markAt(g, BURN_HEAT_CLASS, 22);
      for (const dx of [-5, 5]) heat.append(s('path', { class: 'heat-wave', d: `M ${dx} 8 q -3 -4 0 -8 q 3 -4 0 -8` }));
      svg.append(heat);
    }
  };

  const same = (a: string[], b: string[]): boolean => a.length === b.length && a.every((x, i) => x === b[i]);

  return {
    set(burned, hot) {
      burnedList = burned;
      hotList = hot;
      now = { burned: [], hot: [] };
      strip();
    },
    setTime(t) {
      const next = marksAt(burnedList, hotList, t);
      if (same(next.burned, now.burned) && same(next.hot, now.hot)) return;
      now = next;
      apply();
    },
    reattach: () => {
      if (now.burned.length > 0 || now.hot.length > 0) apply();
    },
    clear: () => {
      burnedList = [];
      hotList = [];
      now = { burned: [], hot: [] };
      strip();
    },
  };
}
