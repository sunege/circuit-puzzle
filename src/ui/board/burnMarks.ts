// 焼けた部品の見せ方(T102): 部品を黒くして、小さな煙を立てる。盤を描き直したら reattach で付け直す。
import { rotatePx } from './geometry';
import { s } from './svg';

export const BURN_SMOKE_CLASS = 'burn-smoke';

export interface BurnMarks {
  /** 焼けた部品の id を受け取って印を付ける(空なら消す)。 */
  show(partIds: readonly string[]): void;
  /** 盤が描き直されて印が外れていたら付け直す。 */
  reattach(): void;
  clear(): void;
}

/** 部品の transform(`translate(x y) rotate(r)`)から基準点と回転を読む。 */
function readTransform(g: Element): { x: number; y: number; rot: number } {
  const m = /translate\(([-\d.]+) ([-\d.]+)\) rotate\(([-\d.]+)\)/.exec(g.getAttribute('transform') ?? '');
  return m ? { x: Number(m[1]), y: Number(m[2]), rot: Number(m[3]) } : { x: 0, y: 0, rot: 0 };
}

export function createBurnMarks(svg: SVGSVGElement): BurnMarks {
  let ids: readonly string[] = [];

  const strip = (): void => {
    svg.querySelectorAll(`.${BURN_SMOKE_CLASS}`).forEach((e) => e.remove());
    svg.querySelectorAll('.part.burned').forEach((e) => e.classList.remove('burned'));
  };

  const apply = (): void => {
    strip();
    for (const id of ids) {
      const g = svg.querySelector(`g.part[data-part="${CSS.escape(id)}"]`);
      if (!g) continue;
      g.classList.add('burned');
      svg.querySelectorAll(`.led-glow[data-led="${CSS.escape(id)}"]`).forEach((e) => e.remove()); // 焼けた LED は光らない
      const { x, y, rot } = readTransform(g);
      const [dx, dy] = rotatePx(40, 0, rot); // 記号の中央(局所座標 (40, 0))
      const smoke = s('g', { class: BURN_SMOKE_CLASS, transform: `translate(${x + dx} ${y + dy - 14})`, 'aria-hidden': 'true' });
      for (let k = 0; k < 3; k++) smoke.append(s('circle', { class: `puff puff-${k}`, cx: (k - 1) * 9, cy: 0, r: 5 + k }));
      svg.append(smoke);
    }
  };

  return {
    show: (partIds) => {
      ids = partIds;
      apply();
    },
    reattach: () => {
      if (ids.length > 0) apply();
    },
    clear: () => {
      ids = [];
      strip();
    },
  };
}
