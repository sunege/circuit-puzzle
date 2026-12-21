import { describe, expect, it } from 'vitest';
import { allStages } from '../stages';
import { evaluateBoard } from '../stages/evaluate';
import { allExplains, explainOf, explainStage, loadAllExplains } from './explain';
import { figureBoard } from './figure';
import { figureStage } from './figureStage';
import { spectrumFigureData } from './spectrum';
import { getLessonStage } from './stages';
import { cardFigures } from './validateExplain';
import { waveFigureData } from './wave';

await loadAllExplains();

// フェーズ 3.72 で足した面のうち、解説をまだ書いていないもの。T367・T368 が減らし、T368 で一覧ごと消す。
const EXPLAIN_PENDING = [134, 135, 136, 137, 138, 139, 140, 141, 142, 143, 144, 145];

describe('登録した解説', () => {
  it('全部の面に解説がある(まだ書いていない面を除く)', () => {
    expect(allStages().map((s) => s.id).filter((id) => !EXPLAIN_PENDING.includes(id) && !explainOf(id))).toEqual([]);
    expect(EXPLAIN_PENDING.filter((id) => explainOf(id))).toEqual([]);
    expect(allExplains()).toHaveLength(allStages().length - EXPLAIN_PENDING.length);
  });

  it.each(allExplains().map((d) => [d.stage, d] as const))('id %i の図は全部計算できる', (_id, def) => {
    for (const card of def.cards) {
      for (const fig of cardFigures(card)) {
        if (fig.kind === 'wave') waveFigureData(figureStage(fig), fig);
        else if (fig.kind === 'spectrum') spectrumFigureData(figureStage(fig), fig);
        else if (fig.kind === 'circuit') {
          const stage = figureStage(fig);
          const ev = evaluateBoard(stage, figureBoard(stage, fig));
          expect(ev.issues, card.title).toEqual([]);
          expect(ev.sim, card.title).not.toBeNull();
        }
      }
    }
  });
});

describe('図の面の引き方', () => {
  it('点の名前は波形だけに足し、単元の面はそのまま', () => {
    const labels = (kind: 'circuit' | 'wave'): string[] => figureStage({ kind, stage: 124, show: 'reference' }).markers.map((m) => m.label);
    expect(labels('wave')).toEqual(['OUT', '入力']);
    expect(labels('circuit')).toEqual(['OUT']);
    expect(explainStage(124)).toBe(explainStage(124));
    expect(figureStage({ kind: 'circuit', stage: 839, show: 'reference' })).toBe(getLessonStage(839));
  });

  it('単元の面を引く関数は、パズルの面を返さない', () => {
    expect(() => getLessonStage(124)).toThrow('ありません');
    expect(explainOf(839)).toBeUndefined(); // 単元の面には解説がない
  });
});
