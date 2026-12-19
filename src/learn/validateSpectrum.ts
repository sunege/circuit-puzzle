// スペクトルの図(`spectrum`)の検証(T331)。
import { stageMarkers } from '../stages/types';
import type { SpectrumFigure } from './types';
import { arr, baseBoard, editFields, fail, num, str } from './validate';
import type { StageOf } from './validate';

/** caption は呼ぶ側(validate.ts の figure)が足す */
export function spectrumFigure(o: Record<string, unknown>, path: string, stageOf: StageOf): SpectrumFigure {
  const stage = stageOf(o.stage, `${path}.stage`, 'spectrum');
  if (o.show !== 'fixed' && o.show !== 'reference') fail(`${path}.show`, "は 'fixed' か 'reference' でなければなりません");
  const show = o.show as SpectrumFigure['show'];
  const edits: { remove?: string[]; set?: Record<string, number> } = {};
  const parts = baseBoard(stage, show).parts;
  editFields(o, path, stage, parts, new Set(parts.map((p) => p.id)), edits);

  const probe = str(o.probe, `${path}.probe`);
  const def = stage.probes.find((p) => p.label === probe);
  if (def ? def.kind !== 'voltage' : !stageMarkers(stage).some((m) => m.label === probe)) {
    fail(`${path}.probe`, `の ${probe} がステージ ${stage.id} の電圧の測定点にも印にもありません`);
  }
  const fundamental = num(o.fundamental, `${path}.fundamental`);
  if (!(fundamental > 0)) fail(`${path}.fundamental`, 'は 0 より大きい数でなければなりません');
  const harmonics = num(o.harmonics, `${path}.harmonics`);
  if (!Number.isInteger(harmonics) || harmonics < 2 || harmonics > 16) fail(`${path}.harmonics`, 'は 2〜16 の整数でなければなりません');
  const fromS = num(o.fromS, `${path}.fromS`);
  if (!(fromS >= 0 && fromS < stage.durationS)) fail(`${path}.fromS`, `は 0 以上 ${stage.durationS} 秒未満でなければなりません`);
  const periods = (stage.durationS - fromS) * fundamental;
  if (Math.round(periods) < 1 || Math.abs(periods - Math.round(periods)) > 1e-6) {
    fail(`${path}.fromS`, `から終わりまでが基本の周期の整数倍ではありません(${Number(periods.toPrecision(6))} 周期)`);
  }

  const out: SpectrumFigure = { kind: 'spectrum', stage: stage.id, show, ...edits, probe, fundamental, harmonics, fromS };
  if (o.expect !== undefined) {
    const list = arr(o.expect, `${path}.expect`);
    if (list.length < 1 || list.length > harmonics) fail(`${path}.expect`, `は 1〜${harmonics} 個でなければなりません`);
    out.expect = list.map((v, i) => {
      const x = num(v, `${path}.expect[${i}]`);
      if (x < 0) fail(`${path}.expect[${i}]`, 'は 0 以上でなければなりません');
      return x;
    });
  }
  return out;
}
