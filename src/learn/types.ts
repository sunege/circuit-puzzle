// 「学ぶ」の型(T141)。中身は src/learn/data/chapter1.json。
import type { PartType } from '../board/model';
/** 小さな表(真理値表など)。inputs は左から何列が入力か(区切りの線)、hl は目立たせる行(0 から) */
export interface TableData {
  head: string[]; // 1〜6 個
  rows: string[][]; // 1〜8 行
  inputs?: number;
  hl?: number[];
  caption?: string;
}
export type TableFigure = { kind: 'table' } & TableData;

/** 文 1 つ(`**語**` で強調、`$…$` で式)か、ブロック */
export type LessonBlock =
  | string
  | { kind: 'formula'; text: string; caption?: string } // 式の箱(text は大きく。caption は上に小さく)
  | { kind: 'formula'; tex: string; caption?: string } // 式の箱の数式(`$` で囲まない。T314)
  | { kind: 'point'; text: string } // ポイント
  | { kind: 'warn'; text: string } // 注意
  | { kind: 'list'; items: string[] } // 箇条書き(2〜6 項目)
  | ({ kind: 'table' } & TableData); // 表

/** 吹き出し。part(部品の id)・marker(印の名前)・x と y(格子の点)のどれか 1 つ */
export interface FigureCallout {
  part?: string;
  marker?: string;
  x?: number;
  y?: number;
  text: string;
}

export interface CircuitFigure {
  kind: 'circuit';
  stage: number; // 単元の面
  show: 'fixed' | 'reference'; // 固定部品と固定の配線だけ / 想定解
  set?: Record<string, number>; // 部品の id → 値
  remove?: string[]; // 外す部品の id(配線は残す)
  removeWires?: string[]; // 外す配線の id。固定のものは描かないだけ(断線させた図)、固定でないものは計算からも外す(組みかけの回路)
  hideValue?: string[]; // 記号は描き、値の文字を出さない部品の id(値のわからない抵抗)
  readings?: true; // 面の probes の値の札
  hideReading?: string[]; // readings のうち札を出さない測定点の label(その図で要らない値)
  currents?: true; // 配線の電流の札
  potential?: true; // 電位の色
  flow?: true; // 電流の流れ
  atS?: number; // 札・電流・電位の色・流れを見せる時刻(0〜durationS。省くと最後の時刻)
  highlight?: string[]; // 目立たせる部品の id
  callouts?: FigureCallout[]; // 1〜3 個
  focus?: string[]; // この部品(id)のまわりだけを拡大して描く(端子を囲む範囲 + 1 マス。T344)。計算は回路全体
  tagOut?: string[]; // 印(OUT など)の名前。その印のタグを点から外して、引き出し線つきの札に出す(点のまわりに空きがないとき)。1〜2 個
  caption?: string;
}
/** 高さの図の、段と段の間の素子(T182) */
export type LevelPart = 'battery' | 'resistor' | 'diode' | 'led' | 'zener' | 'box';
export const LEVEL_PARTS: readonly LevelPart[] = ['battery', 'resistor', 'diode', 'led', 'zener', 'box'];
export interface LevelsFigure {
  kind: 'levels';
  points: { label: string; v: number; hide?: true }[]; // 2〜5 個。hide は値を「?」で出す
  steps?: string[]; // points.length − 1 個('' はその間に出さない)
  parts?: (LevelPart | '')[]; // points.length − 1 個。'' はその間に記号を出さない
  caption?: string;
}
export interface IllustFigure {
  kind: 'illust';
  name: string; // src/learn/illust/<name>.svg
  alt: string;
  caption?: string;
}
/** 波形の図の印。t だけ: 縦の破線 / v だけ: 横の破線 / 両方: 点と軸までの破線 */
export interface WaveMark {
  t?: number; // 時刻 [s]。0〜durationS
  v?: number; // 値。電圧は V、電流は A
  text: string; // 16 文字まで
}
/** 波形の図の接線(T316): 線 probe の時刻 t の傾き */
export interface WaveTangent {
  probe: string; // 図が描く線の名前
  t: number; // 時刻 [s]
  text?: string; // 16 文字まで
}
/** 波形の図の塗り(T316): 線 probe と 0 の横線の間の from〜to */
export interface WaveArea {
  probe: string;
  from: number; // [s]
  to: number; // [s]。from より大きい
  text?: string; // 16 文字まで
}
/** 波形の図の跳びの矢印: 時刻 t に、値 from〜to を結ぶ両矢印。札は矢印の右、上から 1/4 のあたり */
export interface WaveSpan {
  t: number; // 時刻 [s]
  from: number; // 値(下の端)
  to: number; // 値(上の端。from より大きい)
  text?: string; // 16 文字まで
}
export interface WaveFigure {
  kind: 'wave';
  stage: number; // 単元の面
  show: 'fixed' | 'reference';
  set?: Record<string, number>;
  remove?: string[];
  probes?: string[]; // 描く測定点か印(markers)の label。省くと測定点の全部(電圧と電流を混ぜない)
  marks?: WaveMark[]; // 0〜4 個
  tangents?: WaveTangent[]; // 1〜3 個
  areas?: WaveArea[]; // 1〜2 個
  spans?: WaveSpan[]; // 1〜2 個
  dtS?: number; // 図だけの時間刻み [s](ALLOWED_DT_S のどれか。省くと面の刻み。面の刻みが粗くて線が階段になるときに細かくする)
  fromS?: number; // この時刻から描く(0 より大きく durationS より小さい。省くと 0 から)
  toS?: number; // この時刻まで描く(fromS より大きく durationS 以下。省くと durationS まで。拡大図に使う)
  yFrom?: number; // 縦軸の下端(yTo と一緒に付ける。省くと値から決める。拡大図に使う。線は枠を出ないようにする)
  yTo?: number; // 縦軸の上端(yFrom より大きい)
  caption?: string;
}
/** 回路記号の図の 1 つ(T181)。part・ground・alt はちょうど 1 つ */
export type SymbolAlt = 'resistor-box' | 'gate-and-box' | 'gate-or-box' | 'gate-not-box' | 'gate-xor-box';
export interface SymbolItem {
  part?: PartType; // 盤と同じ記号
  ground?: true; // 接地記号(GND)
  alt?: SymbolAlt; // このゲームでは使わない書き方
  label: string; // 記号の下の名前(12 文字くらいまで)
  wave?: 'sine' | 'square'; // part が acSource のときの丸の中の波
  closed?: true; // part が switch のとき、閉じた形
  pins?: true; // 端子の名前を出す
}
export interface SymbolFigure {
  kind: 'symbol';
  items: SymbolItem[]; // 1〜4 個
  caption?: string;
}
/** 関数のグラフの軸(T321)。step は目盛りの間隔 */
export interface PlotAxis {
  from: number;
  to: number; // from より大きい
  label?: string;
  step?: number; // 正
}
export interface PlotCurve {
  y: string; // x の式(expr.ts)
  label?: string; // 12 文字まで。凡例に出す
  dash?: true;
}
/** 関数のグラフの印。x だけ: 縦の破線 / y だけ: 横の破線 / 両方: 点 */
export interface PlotMark {
  x?: number;
  y?: number;
  text: string; // 16 文字まで
}
export interface PlotFigure {
  kind: 'plot';
  x: PlotAxis & { pi?: true }; // pi は目盛りを π/2 ごとにする
  y?: PlotAxis; // 省くと曲線から自動
  curves: PlotCurve[]; // 1〜4 個
  params?: Record<string, number>; // 式で使える名前つきの数
  marks?: PlotMark[]; // 0〜4 個
  circle?: PlotCircle; // グラフの左に単位円(ゲート 71)
  caption?: string;
}
/** 関数のグラフの左に描く単位円(ゲート 71)。縦の縮尺と原点の高さはグラフと同じ。点の高さをグラフの点(x = angle, y = sin angle)へ破線でつなぐ */
export interface PlotCircle {
  angle: number; // 点の角 [rad]。x の範囲の中
  label?: string; // 点の名前(4 文字まで。省くと P)
}
/** フェーザ図の矢印(T323)。re・im は始点から先までの成分 */
export interface PhasorArrow {
  re: number;
  im: number;
  from?: number; // 始点をこの番号の矢印の先にする(前に並ぶ矢印だけ。省くと原点)
  label: string; // 1〜12 文字(`_` を除く)。`_` のあとは下付き
  dot?: true; // 名前の最初の字の上に点
  dash?: true; // 破線
  proj?: true; // 先から両軸へ垂線の破線
}
/** フェーザ図の角の弧。from の矢印(または正の実軸 're')から to の矢印まで */
export interface PhasorArc {
  from: number | 're';
  to: number;
  text?: string; // 8 文字まで
}
export interface PhasorFigure {
  kind: 'phasor';
  arrows: PhasorArrow[]; // 1〜4 個
  circle?: number; // 原点を中心とする円の半径
  arcs?: PhasorArc[]; // 0〜2 個
  axes?: { re?: string; im?: string }; // 軸の名前(既定「実軸」「虚軸」)
  ticks?: number; // 目盛りの間隔(省くと目盛りなし)
  caption?: string;
}
/** 周波数特性の図の曲線(T324)。係数は s の降べき。文字列は params・pi・e の式(expr.ts) */
export interface BodeCurve {
  num: (number | string)[]; // 1〜6 個
  den: (number | string)[]; // 1〜6 個。先頭は 0 でない
  label?: string; // 12 文字まで
}
export interface BodeFigure {
  kind: 'bode';
  curves: BodeCurve[]; // 1〜3 個
  params?: Record<string, number>;
  fMin: number; // [Hz]。0 より大きい
  fMax: number; // [Hz]。fMax / fMin は 1.01〜1e6(2 倍未満は拡大図で、目盛りは等間隔)
  gain?: 'db' | 'ratio'; // 縦軸: dB(既定)か倍
  phase?: true; // 下に位相のグラフ(度)も描く
  marks?: { f: number; text: string }[]; // 0〜3 個。縦の破線
  points?: { curve?: number; f: number; gain: number; text?: string }[]; // 0〜12 個。回路で測った点(gain は縦軸の単位)
  caption?: string;
}
/** 極・零点の図の系(T329)。係数の書き方は BodeCurve と同じ */
export interface PolesSystem {
  num: (number | string)[]; // 1〜5 個。全部 0 は不可
  den: (number | string)[]; // 2〜5 個。先頭は 0 でない
  label?: string; // 12 文字まで
}
/** 極・零点の図(T329): H(s) の極(×)と零点(○)を s 平面に描く */
export interface PolesFigure {
  kind: 'poles';
  systems: PolesSystem[]; // 1〜3 個
  params?: Record<string, number>;
  re?: { min: number; max: number }; // 横(σ)の範囲。省くと自動
  im?: { min: number; max: number }; // 縦(ω)の範囲。省くと自動
  circle?: { r: number | string; label?: string }; // 原点を中心の破線の円。label は 8 文字まで
  values?: true; // 極・零点の座標の札
  caption?: string;
}
/** 応答の図(T330): H(s) にステップかインパルスを入れたときの出力。曲線の書き方は BodeCurve と同じ */
export interface ResponseFigure {
  kind: 'response';
  input: 'step' | 'impulse';
  curves: BodeCurve[]; // 1〜3 個。den は 2〜5 個、num は den 以下(インパルスは den より少ない)
  params?: Record<string, number>;
  tMax: number; // [s]。0 から tMax まで描く
  marks?: { t: number; text: string }[]; // 0〜3 個。縦の破線(0 < t ≤ tMax)
  points?: { curve?: number; t: number; y: number; text?: string }[]; // 0〜12 個。回路で測った値(丸)
  caption?: string;
}
/** スペクトルの図(T331): 単元の面の波を、基本の周波数の何倍かごとの振幅に分けた棒 */
export interface SpectrumFigure {
  kind: 'spectrum';
  stage: number; // 単元の面
  show: 'fixed' | 'reference';
  set?: Record<string, number>;
  remove?: string[];
  probe: string; // 測定点か印の label(電圧)
  fundamental: number; // 基本の周波数 [Hz]
  harmonics: number; // 何倍まで描くか(2〜16)
  fromS: number; // この時刻から面の終わりまでを使う(周期の整数倍)
  expect?: number[]; // 理論の振幅 [V]。1 倍から順に harmonics 個以下
  caption?: string;
}
/** ブロック線図の箱 1 つ(ゲート 71) */
export interface BlockItem {
  label: string; // 箱の中(10 文字まで)
  sub?: string; // 箱の下(10 文字まで)
  input?: string; // 箱に上から入るもう 1 つの入力の名前(10 文字まで)
}
/** ブロック線図(ゲート 71): 左から右へ箱を矢印でつなぐ。signals は矢印の上の名前(blocks.length + 1 個。'' はその矢印に出さない) */
export interface BlocksFigure {
  kind: 'blocks';
  blocks: BlockItem[]; // 1〜4 個
  signals?: string[];
  caption?: string;
}
/** 1 つの図 */
export type SingleFigure = CircuitFigure | LevelsFigure | IllustFigure | WaveFigure | TableFigure | SymbolFigure | PlotFigure | PhasorFigure | BodeFigure | PolesFigure | ResponseFigure | SpectrumFigure | BlocksFigure;
/** 2 つの図を横に並べる(ゲート 71。狭い画面では縦に積む)。caption は 2 つの下に 1 つ */
export interface PairFigure {
  kind: 'pair';
  figures: [SingleFigure, SingleFigure];
  caption?: string;
}
export type LessonFigure = SingleFigure | PairFigure;

/** value・remove・flips・hz・setting のどれか 1 つ。setting は可変抵抗・可変コンデンサのつまみ 0〜1。flips はスイッチ・切替スイッチの切り替える時刻(timing は { start: 0, flips })。hz は交流電源の周波数 */
export interface TweakOption {
  label: string;
  value?: number;
  remove?: true;
  flips?: number[];
  hz?: number;
  setting?: number;
}

export type LessonCard =
  | { kind: 'text'; title: string; body: LessonBlock[]; figure?: LessonFigure }
  | {
      kind: 'choice';
      title: string;
      question: string;
      figure?: LessonFigure;
      answerFigure?: LessonFigure; // 正解を選んだあとに出す図(T167)
      options: { label: string; correct?: true; why: string; figure?: LessonFigure }[]; // figure は全部の選択肢にあるか、どれにもないか
    }
  | { kind: 'number'; title: string; question: string; figure?: LessonFigure; answerFigure?: LessonFigure; unit: string; answer: number; tolerance?: number; hint: string; explain: string } // unit は '' なら単位なし。answerFigure は答えたあとに出す(ゲート 71)
  | { kind: 'tweak'; title: string; stage: number; part: string; prompt: string; options: TweakOption[]; view?: 'readings' | 'wave'; probe?: string; fromS?: number }
  | { kind: 'build'; title: string; stage: number; prompt: string };

export interface LessonDef {
  id: string; // "c1-ohm"(全章で重ならない。セーブの learned に入る)
  title: string;
  lead: string;
  cards: LessonCard[];
  summary: string[]; // まとめ(1〜4 行)
  stages: number[]; // 「これで解ける」面の id(空でもよい)
  prereq?: string[]; // 先に読むとわかりやすい単元(前に並ぶ単元の id。1〜3 個。鍵はかけない。T317)
}

export interface ChapterDef {
  id: number; // 1 から
  title: string;
  lead: string;
  worlds: number[]; // 見出しに「学ぶ」を出すワールドの id(T145)。応用編の章だけは空でよい
  applied?: true; // 応用編の章(第 11 章〜。T317)
  lessons: LessonDef[];
}
