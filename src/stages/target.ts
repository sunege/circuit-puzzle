import { boardToNetlist } from '../board/netlist';
import { ENVELOPE_BINS, logicVoltages, measureOscillation } from '../judge/judge';
import { envelopeBins } from '../judge/envelope';
import type { Target } from '../judge/judge';
import { readProbe, sampleUniform } from '../sim/probe';
import { simulate } from '../sim/transient';
import { boardCost } from './cost';
import { netlistContextOf, withStageFixtures } from './types';
import type { StageDef } from './types';

const cache = new WeakMap<StageDef, Target>();
const waveCache = new WeakMap<StageDef, ReferenceWave>();

/** 想定解のシミュレーションの生の時刻と値(間引かない。音を鳴らすときになめらかに補間するため)。 */
export interface ReferenceWave {
  times: Float64Array;
  values: Float64Array;
}

/** 想定解のプローブ 0 の生の波形。プローブがなければ null。getTarget を呼ぶと一緒に入る。 */
export function getReferenceWave(stage: StageDef): ReferenceWave | null {
  getTarget(stage);
  return waveCache.get(stage) ?? null;
}

/** 想定解(+ 固定部品)をシミュレートして目標波形を作る。ステージごとにメモ化する。 */
export function getTarget(stage: StageDef): Target {
  const hit = cache.get(stage);
  if (hit) return hit;

  const board = withStageFixtures(stage, stage.reference);
  const { netlist, probes } = boardToNetlist(board, netlistContextOf(stage, { repaired: board.repaired })); // 位置は面の定義のまま、故障は想定解の交換で(T104)
  const result = simulate(netlist, { duration: stage.durationS, dt: stage.dtS });
  const series = probes.map((p) => readProbe(result, p));

  if (series[0]) waveCache.set(stage, { times: result.times, values: series[0] });
  const target: Target = {
    samples: series.map((s) => sampleUniform(result.times, s, 200)),
    referenceCost: boardCost(board), // 固定部品は数えない(交換した固定部品だけ数える。T104)
  };
  if (stage.judge.type === 'ripple') {
    const { fromS } = stage.judge;
    let sum = 0;
    let count = 0;
    const s = series[0];
    for (let i = 0; i < s.length; i++) {
      if (result.times[i] < fromS) continue;
      sum += s[i];
      count++;
    }
    if (count === 0) throw new Error(`ステージ ${stage.id}: fromS 以降のステップがありません`);
    target.average = sum / count;
  }
  if (stage.judge.type === 'oscillation') {
    const { fromS } = stage.judge;
    target.oscillation = series.map((s, k) => {
      const st = measureOscillation(result.times, s, fromS);
      if (st.hz === null) throw new Error(`ステージ ${stage.id}: 想定解のプローブ ${k} が判定区間で発振していません`);
      return { hz: st.hz, pp: st.pp };
    });
  }
  if (stage.judge.type === 'envelope') {
    const totalS = result.times[result.times.length - 1] ?? stage.durationS;
    target.envelope = series.map((s) => envelopeBins(result.times, s, totalS, ENVELOPE_BINS));
  }
  if (stage.judge.type === 'logic') target.logicLevels = logicVoltages(result.times, series, stage.judge.rows);
  cache.set(stage, target);
  return target;
}
