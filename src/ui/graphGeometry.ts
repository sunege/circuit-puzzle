import type { Series, TimeWindow } from './graphRange';
import type { ChScale } from './scopeScale';

/** グラフの線の上の 1 点の値(表示の単位。V か mA)。 */
export interface GraphReading {
  value: number;
  unit: string;
}

/** オシロの 1 チャンネルの線(画面座標)。cls は描き終えたグラフの線と同じ class、ch は 1 か 2。 */
export interface ScopePath {
  ch: 1 | 2;
  cls: string;
  xy: Float64Array;
}

/** 描いたグラフの座標。演出(scope.ts)が輝点を走らせるのに使う。 */
export interface GraphGeometry {
  /** 横方向の点数(目標・出力とも)。 */
  n: number;
  /** プローブごとの出力の点(画面座標 [x0, y0, x1, y1, …])。測定がなければ空。 */
  paths: Float64Array[];
  /** 時刻 [s] → 画面の x(T83。時刻の線を重ねるのに使う)。 */
  xAt(t: number): number;
  /** グラフの種類(T130。省略は 'wave')。'xy' のとき paths[0] は時刻順の点の列(時刻の線は出さず、丸だけ)。'iv'(T293。paths は線ごとの点の列で、時刻は 0→最後の点に当てる)は時刻の線・水平カーソルなし、演出の輝点と再生の丸だけ。'spectrum'・'bode' は時刻の線・水平カーソルなし(paths は空)。'timing'(T387。実験室の段分け)は波形と同じで、水平カーソルだけなし。 */
  kind?: 'wave' | 'timing' | 'xy' | 'iv' | 'spectrum' | 'bode';
  /** 演出(scope.ts)の跡の線に足す class(paths と同じ順。I-V のトランジスタの段 `g-iv step-k`)。省略は足さない。 */
  pathClasses?: string[];
  /** 演出(scope.ts)の間、出力と一緒に左から描くオシロの線(trace が 'reserve' のときだけ。隠したチャンネルは入れない)。 */
  scopePaths?: ScopePath[];
  /** オシロの CH の線がちょうど収まる目盛りと位置(実験室の波形だけ。線がないチャンネルは null)。「表示」の CH の行が使う(T386)。 */
  scopeFit?(ch: 0 | 1): ChScale | null;
  /** 描画の枠(画面座標。y0 が下端、y1 が上端)。 */
  box: { x0: number; x1: number; y0: number; y1: number };
  /** 横軸の範囲 [s](実験室の拡大中は窓。T126)。グラフをなぞる操作はこの中の時刻を選ぶ。 */
  win?: TimeWindow;
  /** 縦軸の範囲(表示の単位)。電圧の拡大を自動から始めるときに使う(T126)。 */
  yRange?: { lo: number; hi: number };
  /** 電圧(表示の単位)→ 画面の y と、その逆(T127。水平カーソル)。XY のときは枠の中の目安だけ。 */
  yAt(v: number): number;
  vAt(y: number): number;
  /** プローブ p の出力の線の、時刻 t [s] での値(時刻の線の点に重ねる読み)。線がない・範囲の外・キャリアの面は null。実験室のタイミングでは、測定点の数 + 0・1 が CH1・CH2。 */
  valueAt?(p: number, t: number): GraphReading | null;
  /** 段に分けたグラフ(T377)で、時刻の線の値(valueAt)を書く場所。text の左端と縦の中央。p は valueAt の番号(省略は並びの順)、cls は色の class(省略は `probe-p`)。省略は書かない。 */
  readouts?: { x: number; y: number; p?: number; cls?: string }[];
}

/** 等間隔の点列の、時刻 t での値(隣の点の間は直線で補う)。範囲の外・空は null。 */
export function seriesValueAt(series: Series, t: number): number | null {
  const n = series.values.length;
  if (n === 0) return null;
  const span = series.t1 - series.t0;
  const eps = Math.abs(span) * 1e-6 + 1e-12;
  if (t < series.t0 - eps || t > series.t1 + eps) return null;
  if (n === 1 || span <= 0) return series.values[0];
  const pos = Math.min(n - 1, Math.max(0, ((t - series.t0) / span) * (n - 1)));
  const i = Math.min(n - 2, Math.floor(pos));
  const a = series.values[i];
  return a + (series.values[i + 1] - a) * (pos - i);
}
