import { describe, expect, it } from 'vitest';
import {
  DEFAULT_LAB_GRAPH_LAYOUT,
  clampGraphHeight,
  clampSideWidth,
  fitLabGraphLayout,
  parseLabGraphLayout,
  serializeLabGraphLayout,
} from './labGraphLayout';

describe('labGraphLayout', () => {
  it('右の列の幅は 320 px 〜 画面の幅の 70%', () => {
    expect(clampSideWidth(100, 1280)).toBe(320);
    expect(clampSideWidth(500, 1280)).toBe(500);
    expect(clampSideWidth(2000, 1280)).toBe(896);
    expect(clampSideWidth(500, 400)).toBe(320); // 狭すぎるときは最小が勝つ
  });

  it('グラフの高さは 220 px 〜 画面の高さ − 160 px', () => {
    expect(clampGraphHeight(50, 800)).toBe(220);
    expect(clampGraphHeight(400, 800)).toBe(400);
    expect(clampGraphHeight(900, 800)).toBe(640);
    expect(clampGraphHeight(400, 300)).toBe(140);
    expect(clampGraphHeight(50, 500)).toBe(140);
    expect(clampGraphHeight(50, 300)).toBe(100);
  });

  it('画面が小さくなったら収め直し、null は null のまま', () => {
    expect(fitLabGraphLayout({ sideWidth: 800, graphHeight: 600 }, 1000, 600)).toEqual({ sideWidth: 700, graphHeight: 440 });
    expect(fitLabGraphLayout(DEFAULT_LAB_GRAPH_LAYOUT, 1000, 600)).toEqual(DEFAULT_LAB_GRAPH_LAYOUT);
  });

  it('保存の読み書き。読めない・範囲外は既定', () => {
    const l = { sideWidth: 600, graphHeight: 400 };
    expect(parseLabGraphLayout(serializeLabGraphLayout(l), 1280, 800)).toEqual(l);
    expect(parseLabGraphLayout(null, 1280, 800)).toEqual(DEFAULT_LAB_GRAPH_LAYOUT);
    expect(parseLabGraphLayout('{bad', 1280, 800)).toEqual(DEFAULT_LAB_GRAPH_LAYOUT);
    expect(parseLabGraphLayout('[1]', 1280, 800)).toEqual(DEFAULT_LAB_GRAPH_LAYOUT);
    expect(parseLabGraphLayout('{"sideWidth":100,"graphHeight":"x"}', 1280, 800)).toEqual(DEFAULT_LAB_GRAPH_LAYOUT);
    expect(parseLabGraphLayout('{"sideWidth":2000,"graphHeight":400}', 1280, 800)).toEqual({ sideWidth: null, graphHeight: 400 });
  });
});
