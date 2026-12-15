import { describe, expect, it } from 'vitest';
import { allChapters } from '../learn/chapters';
import { getLessonStage } from '../learn/stages';
import type { LessonFigure, WaveFigure } from '../learn/types';
import { waveFigureData, waveYRange } from '../learn/wave';
import { WAVE_H, WAVE_PLOT, WAVE_W, clipTangent, inside, placeAreaText, placeMarkTexts, plotFor, textWidth, timeTicks, valueTicks } from './learnWavePlace';

const map = (dur: number, lo: number, hi: number) => ({
  px: (t: number) => WAVE_PLOT.x0 + (t / dur) * (WAVE_PLOT.x1 - WAVE_PLOT.x0),
  py: (v: number) => WAVE_PLOT.y1 - ((v - lo) / (hi - lo)) * (WAVE_PLOT.y1 - WAVE_PLOT.y0),
});

describe('placeMarkTexts', () => {
  it('端に近い縦の印の文字は、反対側(線の左)へ寄る', () => {
    const [p] = placeMarkTexts([{ t: 2.9, text: 'スイッチが閉じる' }], map(3, 0, 4));
    expect(p?.anchor).toBe('end');
    expect(inside(p!.box)).toBe(true);
  });
  it('同じ場所の 2 つの印は重ならない', () => {
    const [a, b] = placeMarkTexts([{ t: 1, text: '1 秒' }, { t: 1, text: '閉じる' }], map(3, 0, 4));
    expect(a!.box.y1 <= b!.box.y0 || b!.box.y1 <= a!.box.y0).toBe(true);
  });
  it('近い 2 本の横線の値の印(3.99 V と 3.66 V)は、時刻の印と重ならず、上の線の文字は上の線の上に残る(T157)', () => {
    const m = map(0.5, 0, 4.4);
    const [t, hi, lo] = placeMarkTexts([{ t: 0.4, text: '0.4 秒' }, { v: 3.99, text: '3.99 V' }, { v: 3.66, text: '3.66 V' }], m);
    expect(hi!.y).toBeLessThan(m.py(3.99)); // 3.99 V の線の上
    expect(lo!.y).toBeGreaterThan(m.py(3.66)); // 3.66 V の線の下
    expect(t!.box.y1 <= hi!.box.y0 || hi!.box.y1 <= t!.box.y0).toBe(true);
    expect(hi!.box.y1 <= lo!.box.y0 || lo!.box.y1 <= hi!.box.y0).toBe(true);
  });
  it('値の印が波の線に重なるなら、線に触れない高さへずらす(T164)', () => {
    const m = map(0.5, 0, 2);
    const wave = Array.from({ length: 301 }, (_, k) => ({ x: m.px((k / 300) * 0.5), y: m.py(1.55 + 0.2 * Math.sin((k / 300) * 0.5 * 2 * Math.PI * 10)) }));
    const [plain] = placeMarkTexts([{ v: 1.55, text: '真ん中 1.55 V' }], m);
    const [p] = placeMarkTexts([{ v: 1.55, text: '真ん中 1.55 V' }], m, WAVE_PLOT, WAVE_W, 13, [wave]);
    const touches = (b: { x0: number; y0: number; x1: number; y1: number }): boolean => wave.some((q) => q.x >= b.x0 && q.x <= b.x1 && q.y >= b.y0 && q.y <= b.y1);
    expect(touches(plain!.box)).toBe(true);
    expect(touches(p!.box)).toBe(false);
    expect(inside(p!.box)).toBe(true);
  });
  it('下の端に近い値の印は、線の上が塞がっていても遠くへ逃げず、すぐ下に置く(T166)', () => {
    const m = map(1, -5, 10);
    // 右の端の近くで、線の上の高さを通る波
    const wave = Array.from({ length: 101 }, (_, k) => ({ x: m.px(k / 100), y: m.py(3.5 * Math.sin((k / 100) * Math.PI * 4)) }));
    const [p] = placeMarkTexts([{ v: -4.1, text: '−4.1 V' }], m, WAVE_PLOT, WAVE_W, 13, [wave]);
    expect(Math.abs(p!.y - m.py(-4.1))).toBeLessThanOrEqual(20);
    expect(p!.y).toBeGreaterThan(m.py(-4.1));
  });
  it('点の印は、線に触れる右上を避けて右下へ置く', () => {
    const m = map(3, 0, 5);
    const line = Array.from({ length: 301 }, (_, k) => ({ x: m.px(k / 100), y: m.py(5 * (1 - Math.exp(-k / 100))) }));
    const [p] = placeMarkTexts([{ t: 1.5, v: 3.2, text: '1τで 63%' }], m, WAVE_PLOT, WAVE_W, 13, [line]);
    expect(p!.y).toBeGreaterThan(m.py(3.2)); // 点より下
    expect(inside(p!.box)).toBe(true);
  });
  it('全章の全部の波形の図で、印の文字が図に収まり重ならない', () => {
    const figs: WaveFigure[] = [];
    const visit = (f: LessonFigure | undefined): void => {
      if (f?.kind === 'wave') figs.push(f);
    };
    for (const ch of allChapters())
      for (const l of ch.lessons)
        for (const c of l.cards) {
          if ('figure' in c) visit(c.figure);
          if (c.kind === 'choice') visit(c.answerFigure);
          if (c.kind === 'choice') c.options.forEach((o) => visit(o.figure));
        }
    expect(figs.length).toBeGreaterThan(0);
    for (const f of figs) {
      const data = waveFigureData(getLessonStage(f.stage), f);
      const r = waveYRange(data.lines, f.marks);
      const placed = placeMarkTexts(f.marks ?? [], map(data.durationS, r.lo, r.hi));
      placed.forEach((p, i) => {
        expect(inside(p.box), `${f.stage} ${f.marks?.[i]?.text}`).toBe(true);
        for (let j = 0; j < i; j++) {
          const q = placed[j]!;
          const hit = p.box.x0 < q.box.x1 && q.box.x0 < p.box.x1 && p.box.y0 < q.box.y1 && q.box.y0 < p.box.y1;
          expect(hit, `${f.stage} ${f.marks?.[i]?.text}`).toBe(false);
        }
      });
    }
  }, 30000);
});

describe('clipTangent(T316)', () => {
  const frame = { t0: 0, t1: 3, lo: 0, hi: 5.5 };
  const inFrame = (p: { t: number; v: number }): boolean => p.t >= frame.t0 && p.t <= frame.t1 && p.v >= frame.lo && p.v <= frame.hi;
  it('枠の上下へはみ出す接線は、枠の中で切れる', () => {
    const [a, b] = clipTangent(1, 1.97, 3.03, frame)!;
    expect(inFrame(a) && inFrame(b)).toBe(true);
    expect(a.v).toBeCloseTo(0);
    expect(b.v).toBeCloseTo(5.5);
    const m = map(3, 0, 5.5);
    for (const p of [a, b]) expect(inside({ x0: m.px(p.t), x1: m.px(p.t), y0: m.py(p.v), y1: m.py(p.v) })).toBe(true);
  });
  it('右下がり・水平は横幅いっぱい、枠に入らなければ null', () => {
    const [a, b] = clipTangent(1.5, 3, -0.5, frame)!;
    expect([a.t, b.t]).toEqual([0, 3]);
    expect(clipTangent(1, 2, 0, frame)).toEqual([{ t: 0, v: 2 }, { t: 3, v: 2 }]);
    expect(clipTangent(1, 9, 0, frame)).toBeNull();
    expect(clipTangent(1, 20, 1, frame)).toBeNull();
  });
});

describe('placeAreaText(T316)', () => {
  const m = map(3, 0, 0.55);
  const decay = Array.from({ length: 251 }, (_, k) => ({ x: m.px(0.5 + k / 100), y: m.py(0.5 * Math.exp(-k / 100)) }));
  it('塗りの中に収まるなら中に置く', () => {
    const p = placeAreaText('電気の量 Q', decay, m.py(0));
    expect(p.box.y1).toBeLessThan(m.py(0));
    for (const q of decay) if (q.x >= p.box.x0 && q.x <= p.box.x1) expect(q.y).toBeLessThan(p.box.y0);
  });
  it('細い塗りは上に置き、先の札と重ならない', () => {
    const thin = decay.slice(0, 11);
    const a = placeAreaText('電気の量 Q', thin, m.py(0));
    expect(inside(a.box)).toBe(true);
    const b = placeAreaText('電気の量 Q', thin, m.py(0), WAVE_PLOT, [a.box]);
    expect(b.box.y0).toBeGreaterThanOrEqual(a.box.y1);
  });
});

describe('目盛り', () => {
  it('3 秒は 0.5 秒刻みで 1.5 秒が読める', () => {
    const t = timeTicks(0, 3);
    expect(t.length).toBeGreaterThanOrEqual(4);
    expect(t.length).toBeLessThanOrEqual(7);
    expect(t.some((x) => x.value === 1.5)).toBe(true);
  });
  it('2〜3 秒は両端を含み、0 始まりは今までと同じ', () => {
    const t = timeTicks(2, 3).map((x) => x.value);
    expect(t.length).toBeGreaterThanOrEqual(4);
    expect(t[0]).toBeCloseTo(2);
    expect(t.at(-1)).toBeCloseTo(3);
  });
  it('数字の長い狭い窓は本数を減らし、隣の数字と重ならない(T327)', () => {
    for (const [from, to] of [[0.0055, 0.006], [0.005, 0.006]] as const) {
      const t = timeTicks(from, to);
      expect(t.length).toBeGreaterThanOrEqual(2);
      const boxes = t.map((tick) => {
        const x = WAVE_PLOT.x0 + ((tick.value - from) / (to - from)) * (WAVE_PLOT.x1 - WAVE_PLOT.x0);
        const w = textWidth(tick.label);
        return { x0: x - w / 2, x1: x + w / 2 };
      });
      for (let i = 1; i < boxes.length; i++) expect(boxes[i]!.x0).toBeGreaterThan(boxes[i - 1]!.x1);
    }
  });
  it('電流は mA の文字、値は A のまま', () => {
    const t = valueTicks(0, 0.001, 'current');
    expect(t.at(-1)?.label).toMatch(/mA$/);
    expect(t.at(-1)?.value).toBeCloseTo(0.001);
  });
  it('長い目盛りの文字(0.005 V)は枠を右へ寄せ、短いときは今までどおり', () => {
    const small = plotFor(valueTicks(-0.012, 0.012, 'voltage').map((v) => v.label));
    expect(small.x0).toBeGreaterThan(WAVE_PLOT.x0);
    expect(small.x0).toBeLessThan(WAVE_PLOT.x1 - 150);
    expect(plotFor(valueTicks(0, 9, 'voltage').map((v) => v.label)).x0).toBe(WAVE_PLOT.x0);
  });
  it('拡大図の縦軸(11.32〜11.41 V)は、目盛りの文字が隣と同じにならない', () => {
    const labels = valueTicks(11.32, 11.41, 'voltage').map((v) => v.label);
    expect(new Set(labels).size).toBe(labels.length);
    expect(labels).toContain('11.32 V');
    expect(labels).toContain('11.40 V');
    // 重ならないときは今までの文字(有効数字 3 桁)のまま
    expect(valueTicks(0, 12, 'voltage').map((v) => v.label)).toEqual(['0', '2 V', '4 V', '6 V', '8 V', '10 V', '12 V']);
  });
  it('寸法は定数どおり', () => {
    expect(WAVE_W / WAVE_H).toBeGreaterThan(1.5);
  });
});
