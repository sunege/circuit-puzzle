// 作業机の飾りの小さな絵(T186)。`dp-*` の class は机の動き(deskAnim)の目印。viewBox 40×40 の線と面の絵。色は styles/desk.css の .di-* が CSS の変数と飾りの色で当てる。
import { s } from './board/svg';

type Shape = SVGElement;

const line = (d: string, cls = 'di-line'): Shape => s('path', { class: cls, d });
const rect = (x: number, y: number, w: number, hh: number, cls: string, rx = 0): Shape =>
  s('rect', { class: cls, x, y, width: w, height: hh, rx });
const circle = (cx: number, cy: number, r: number, cls: string): Shape => s('circle', { class: cls, cx, cy, r });

function mug(): Shape[] {
  return [
    line('M27 16 h3 a5 5 0 0 1 0 10 h-3', 'di-line di-thick'),
    // 器(空のとき見える)と、その上の中身。中身の高さは画面(deskAnim)が 1/5 ずつ変える。満ちているときは今までの絵と同じ
    rect(9, 13, 18, 21, 'di-body di-edge', 3),
    s('rect', { class: 'di-accent di-edge dp-fill', 'data-part': 'mug-fill', x: 9, y: 13, width: 18, height: 21, rx: 3 }),
    line('M11 17 H25', 'di-line di-light dp-shine'),
    line('M14 10 q-2 -3 0 -6', 'di-line di-dim dp-steam'),
    line('M21 10 q-2 -3 0 -6', 'di-line di-dim dp-steam'),
  ];
}

/** 葉。しおれるとき、付け根(ox, oy)を中心に垂れる(styles/deskPlay.css の .dp-leaf)。 */
const leaf = (d: string, ox: number, oy: number, side: 'l' | 'r' | 'c'): Shape =>
  s('path', { class: `di-green di-edge dp-leaf dp-leaf-${side}`, d, style: `transform-origin: ${ox}px ${oy}px` });

const potShapes = (): Shape[] => [s('path', { class: 'di-pot di-edge', d: 'M11 26 H29 L27 37 H13 Z' }), rect(10, 25, 20, 4, 'di-pot di-edge', 1)];

/** 育つ段 0〜4(芽・葉 3・葉 5・つぼみ・花)の絵。段 1 が今までの絵(ショップの見本)。 */
function plantAt(stage: number): Shape[] {
  if (stage <= 0) {
    return [
      line('M20 27 V19', 'di-line di-stem'),
      leaf('M20 21 C15 21 12 17 12 15 C17 15 20 17 20 21 Z', 20, 21, 'l'),
      leaf('M20 21 C25 21 28 17 28 15 C23 15 20 17 20 21 Z', 20, 21, 'r'),
      ...potShapes(),
    ];
  }
  const shapes: Shape[] = [
    line(`M20 27 V${stage >= 4 ? 9 : 12}`, 'di-line di-stem'),
    leaf('M20 22 C12 22 8 15 8 12 C15 12 20 16 20 22 Z', 20, 22, 'l'),
    leaf('M20 18 C28 18 32 10 32 7 C25 7 20 12 20 18 Z', 20, 18, 'r'),
  ];
  if (stage >= 2) {
    shapes.push(leaf('M20 25 C27 26 32 22 33 18 C26 17 21 20 20 25 Z', 20, 25, 'r'));
    shapes.push(leaf('M20 16 C14 14 11 8 12 4 C17 6 20 10 20 16 Z', 20, 16, 'l'));
  }
  if (stage <= 2) shapes.push(leaf('M20 14 C16 10 18 4 20 3 C22 4 24 10 20 14 Z', 20, 14, 'c'));
  else if (stage === 3) shapes.push(s('path', { class: 'di-bud di-edge dp-bloom', d: 'M20 14 C15 10 17 4 20 2 C23 4 25 10 20 14 Z', style: 'transform-origin: 20px 14px' }));
  else {
    const petals = [0, 1, 2, 3, 4].map((i) => {
      const a = (i * 2 * Math.PI) / 5 - Math.PI / 2;
      return circle(+(20 + 3.8 * Math.cos(a)).toFixed(2), +(7 + 3.8 * Math.sin(a)).toFixed(2), 2.7, 'di-petal di-edge');
    });
    shapes.push(s('g', { class: 'dp-bloom', style: 'transform-origin: 20px 9px' }, ...petals, circle(20, 7, 2.2, 'di-yellow di-edge')));
  }
  return [...shapes, ...potShapes()];
}

const plant = (): Shape[] => plantAt(1);

function tester(): Shape[] {
  return [
    rect(9, 3, 22, 34, 'di-yellow di-edge', 4),
    rect(12, 7, 16, 9, 'di-lcd di-edge', 1.5),
    line('M15 13 v-3 h3 v3 h-3 M21 10 v3 M24 10 h2 v3 h-2', 'di-line di-lcd-digit'),
    circle(20, 24, 5, 'di-body di-edge'),
    line('M20 24 L23 20.5', 'di-line di-thick dp-needle'),
    circle(15, 33, 1.6, 'di-hole'),
    circle(25, 33, 1.6, 'di-red'),
  ];
}

function iron(): Shape[] {
  return [
    // 先は左下、持ち手は右上(-40° 回す)。コードは持ち手の端から
    line('M33 9 C38 5 39 15 35 18 S30 24 34 28', 'di-line di-dim'),
    circle(6, 32, 3.5, 'di-hot-glow dp-glow'),
    s(
      'g',
      { transform: 'rotate(-40 20 20)' },
      s('path', { class: 'di-metal di-edge dp-tip', d: 'M1 20 L8 18.5 V21.5 Z' }),
      rect(8, 18.5, 10, 3, 'di-metal di-edge dp-tip'),
      rect(18, 14.5, 18, 11, 'di-accent di-edge', 4),
      line('M22.5 17.5 V22.5 M26 17.5 V22.5 M29.5 17.5 V22.5', 'di-line di-light'),
    ),
  ];
}

function breadboard(): Shape[] {
  const holes: Shape[] = [];
  for (let i = 0; i < 7; i++) {
    const x = 7.5 + i * 4;
    for (const y of [10, 13.5, 17, 23, 26.5, 30]) holes.push(rect(x, y, 1.8, 1.8, 'di-hole'));
  }
  return [
    rect(4, 6, 32, 28, 'di-board di-edge', 2),
    line('M5 21 H35', 'di-line di-dim'),
    ...holes,
    line('M12.4 14.4 C12.4 2 20.4 2 20.4 14.4', 'di-line di-wire-red'),
    line('M24.4 27.4 C24.4 38 32.4 38 32.4 24', 'di-line di-wire-blue'),
    // LED を差す穴 5 つ(上の段の左から。机で押すと順にささる。ふだんは見えない)
    ...[0, 1, 2, 3, 4].map((i) =>
      s('g', { class: 'dp-led', 'data-slot': i, style: `--i: ${i}` }, line(`M${8.4 + i * 4} 9.6 V11.4`, 'di-line di-dim'), circle(8.4 + i * 4, 7.6, 2.3, 'dp-led-dome di-edge')),
    ),
  ];
}

function tube(): Shape[] {
  return [
    circle(20, 25, 7, 'di-hot-glow dp-tube-glow'),
    s('path', { class: 'di-glass di-edge dp-glass', d: 'M12 32 V13 a8 8 0 0 1 16 0 V32 Z' }),
    rect(15.5, 12, 9, 8, 'di-none di-plate'),
    line('M16 28 l1.3 -4 l1.3 4 l1.4 -4 l1.4 4 l1.3 -4 l1.3 4', 'di-line di-heater dp-heater'),
    rect(10, 32, 20, 4, 'di-metal di-edge', 1),
    line('M15 36 V39 M20 36 V39 M25 36 V39', 'di-line di-dim'),
  ];
}

function scope(): Shape[] {
  return [
    rect(3, 7, 34, 27, 'di-body di-edge', 3),
    rect(6, 10, 21, 18, 'di-crt', 1.5),
    line('M8 14 H25 M8 19 H25 M8 24 H25 M11 12 V26 M16.5 12 V26 M22 12 V26', 'di-line di-crt-grid'),
    line('M7 19 C10 11 13 11 16.5 19 S23 27 26 19', 'di-line di-crt-wave dp-wave'),
    line('', 'di-line di-crt-wave dp-liss'), // 回るリサジュー(机で押したときだけ描く)
    circle(32, 14, 2.6, 'di-metal di-edge'),
    circle(32, 22, 2.6, 'di-metal di-edge'),
    rect(29.5, 27, 5, 2.5, 'di-accent', 0.8),
    rect(6, 34, 5, 2.5, 'di-metal'),
    rect(29, 34, 5, 2.5, 'di-metal'),
  ];
}

function trophy(): Shape[] {
  return [
    line('M12 9 H7 a5 5 0 0 0 6 8', 'di-line di-gold-line'),
    line('M28 9 H33 a5 5 0 0 1 -6 8', 'di-line di-gold-line'),
    s('path', { class: 'di-gold di-edge', d: 'M11 5 H29 V13 a9 9 0 0 1 -18 0 Z' }),
    rect(18, 21, 4, 7, 'di-gold di-edge'),
    rect(13, 27, 14, 4, 'di-gold di-edge', 1),
    rect(10, 31, 20, 6, 'di-wood di-edge', 1.5),
    line('M15 9 C15 13 16 16 18 18', 'di-line di-shine'),
    s('path', { class: 'dp-spark', d: 'M31 1 L32.3 5.2 L36.5 6.5 L32.3 7.8 L31 12 L29.7 7.8 L25.5 6.5 L29.7 5.2 Z' }),
  ];
}

/** シンセサイザー(キットを持っているときだけ机に出る。飾りの品物ではないので ICONS には入れない。次の 2 つも同じ)。 */
function synth(): Shape[] {
  const keys: Shape[] = [];
  for (let i = 0; i < 7; i++) keys.push(rect(5 + i * 4.3, 20, 4.3, 10, 'di-board di-edge'));
  for (const i of [0, 1, 3, 4, 5]) keys.push(rect(5 + (i + 1) * 4.3 - 1.4, 20, 2.8, 6, 'di-hole'));
  return [
    rect(2, 9, 36, 24, 'di-body di-edge', 3),
    circle(8, 14.5, 2, 'di-metal di-edge'),
    circle(14.5, 14.5, 2, 'di-metal di-edge'),
    line('M21 14.5 H27', 'di-line di-dim'),
    circle(24, 14.5, 1.4, 'di-accent di-edge'),
    circle(32, 14.5, 1.6, 'di-red'),
    ...keys,
  ];
}

/** I-V カーブトレーサー: 立ち上がって平らになる曲線の束。 */
function tracer(): Shape[] {
  return [
    rect(3, 6, 34, 28, 'di-body di-edge', 3),
    rect(6, 9, 22, 22, 'di-crt', 1.5),
    line('M8 28 H26 M8 28 V11', 'di-line di-crt-grid'),
    line('M8 28 C9 24 10 23 13 22.6 L26 21.5', 'di-line di-crt-wave'),
    line('M8 28 C9 20 10 18 13 17.4 L26 16', 'di-line di-crt-wave'),
    line('M8 28 C9 15 10 13 13 12.2 L26 11', 'di-line di-crt-wave'),
    circle(32.5, 14, 2.6, 'di-metal di-edge'),
    circle(32.5, 22, 2.6, 'di-metal di-edge'),
    circle(32.5, 29, 1.6, 'di-red'),
  ];
}

/** お絵かきペン: 星を描いている画面と、斜めのペン。 */
function pen(): Shape[] {
  return [
    rect(2, 9, 28, 28, 'di-crt di-edge', 3),
    line('M14 14 L19 30 L6 20 H22 L9 30 Z', 'di-line di-crt-wave'),
    s(
      'g',
      { transform: 'translate(22 21) rotate(-45)' },
      s('path', { class: 'di-metal di-edge', d: 'M0 0 L6 -3 V3 Z' }),
      rect(6, -3, 12, 6, 'di-yellow di-edge'),
      rect(18, -3, 4, 6, 'di-red di-edge', 1),
    ),
  ];
}

/*
 * ホームの行き先の 4 つの絵(T370。塗りの絵。机の品ではない)。形は docs/spec/3.73-mock の NAV。
 */
const fill = (d: string, cls: string): Shape => s('path', { class: `${cls} di-edge`, d });

/** パズル: 緑のジグソーの 1 片。 */
function jigsaw(): Shape[] {
  return [fill('M5 12 H14 C12 5 22 5 20 12 H28 V20 C36 18 36 28 28 26 V35 H5 V27 C12 29 12 19 5 21 Z', 'di-green')];
}

/** 学ぶ: 開いた本。左右のページに字の線。 */
function openBook(): Shape[] {
  return [
    fill('M3 10 H17 L20 12 L23 10 H37 V34 H23 L20 36 L17 34 H3 Z', 'di-accent'),
    fill('M6 7 Q13 5 20 10 V32 Q13 28 6 30 Z', 'di-board'),
    fill('M34 7 Q27 5 20 10 V32 Q27 28 34 30 Z', 'di-board'),
    line('M10 13 L16 14.5 M10 18 L16 19.5 M10 23 L16 24.5 M30 13 L24 14.5 M30 18 L24 19.5', 'di-line di-ink'),
  ];
}

/** 実験室: LED と、そこから下へ出る配線。 */
function ledLamp(): Shape[] {
  return [
    line('M20 27 V31 H29 V27 M11 27 V34 H33 V24', 'di-line di-wire-red'),
    fill('M12 22 V14 a8 8 0 0 1 16 0 V22 Z', 'di-yellow'),
    rect(10, 22, 20, 5, 'di-metal di-edge', 1.5),
    line('M16 14 a4 4 0 0 1 4 -4', 'di-line di-shine'),
  ];
}

/** ショップ: 赤と白の縞のひさしの店。 */
function awningShop(): Shape[] {
  return [
    rect(6, 17, 28, 19, 'di-board di-edge', 1),
    rect(10, 23, 8, 13, 'di-wood di-edge', 1),
    rect(22, 23, 9, 7, 'di-accent di-edge', 1),
    fill('M7 5 H33 L37 15 a4.25 4.25 0 0 1 -8.5 0 a4.25 4.25 0 0 1 -8.5 0 a4.25 4.25 0 0 1 -8.5 0 a4.25 4.25 0 0 1 -8.5 0 Z', 'di-board'),
    fill('M13.5 5 H20 V15 a4.25 4.25 0 0 1 -8.5 0 Z M26.5 5 H33 L37 15 a4.25 4.25 0 0 1 -8.5 0 Z', 'di-red'),
  ];
}

/** 電卓: 液晶の画面とキー(右下の = だけ色を変える)。実験室・面のヘッダーの電卓のボタンの絵。 */
function calculator(): Shape[] {
  const key = (x: number, y: number, cls = 'di-metal'): Shape => rect(x, y, 6, 5, `${cls} di-edge`, 1);
  return [
    rect(6, 3, 28, 34, 'di-body di-edge', 4),
    rect(10, 7, 20, 9, 'di-lcd di-edge', 1.5),
    line('M22 11.5 H26.5', 'di-line di-lcd-digit'),
    ...[10, 17, 24].flatMap((x) => [key(x, 20), key(x, 28, x === 24 ? 'di-accent' : 'di-metal')]),
  ];
}

/** 開いた本: 左右のページに回路の見本の波と抵抗。回路例のボタンの絵。 */
function exampleBook(): Shape[] {
  return [
    s('path', { class: 'di-accent di-edge', d: 'M2 10 H17 L20 12 L23 10 H38 V34 H24 L20 36 L16 34 H2 Z' }),
    s('path', { class: 'di-board di-edge', d: 'M5 7 Q13 5 20 10 V32 Q13 28 5 30 Z' }),
    s('path', { class: 'di-board di-edge', d: 'M35 7 Q27 5 20 10 V32 Q27 28 35 30 Z' }),
    line('M7.5 18 Q10 12 12.5 17 T17.5 19', 'di-line di-wire-blue'),
    line('M22.5 19 L24 19 L25 16 L27 21 L29 14 L31 19 L32.5 16.5', 'di-line di-wire-red'),
  ];
}

/** フォルダ: 後ろの板に回路の紙を差し、手前の板をかぶせる。回路(保存と読み込み)のボタンの絵。 */
function circuitFolder(): Shape[] {
  return [
    s('path', { class: 'di-wood di-edge', d: 'M3 9 Q3 6 6 6 H15 L19 10 H34 Q37 10 37 13 V33 H3 Z' }),
    rect(8, 12, 24, 14, 'di-board di-edge', 1),
    line('M11 16.5 H17 L18.5 14.5 L21 18.5 L22.5 16.5 H29', 'di-line di-wire-blue'),
    s('path', { class: 'di-gold di-edge', d: 'M3 19 H37 L35.5 34 Q35.3 36 33 36 H7 Q4.7 36 4.5 34 Z' }),
  ];
}

/** 歯車: 8 枚の歯と軸の穴。実験室の設定のボタンの絵。 */
function gear(): Shape[] {
  const points: string[] = [];
  for (let i = 0; i < 8; i++) {
    // 1 枚の歯: 根元 → 先の 2 点 → 根元(角度は度)
    for (const [deg, r] of [[-15, 13], [-9, 18], [9, 18], [15, 13]] as const) {
      const t = ((i * 45 + deg) * Math.PI) / 180;
      points.push(`${(20 + r * Math.cos(t)).toFixed(2)} ${(20 + r * Math.sin(t)).toFixed(2)}`);
    }
  }
  return [s('path', { class: 'di-metal di-edge', d: `M${points.join(' L')} Z` }), circle(20, 20, 5.5, 'di-body di-edge')];
}

/** スピーカー: 磁石の箱と開いた振動板。鳴るときは音波 2 本、消しているときは赤い ×。机の品ではなく、効果音の ON/OFF ボタンの絵。 */
function speaker(muted: boolean): Shape[] {
  return [
    rect(3, 13, 9, 14, 'di-metal di-edge', 1.5),
    s('path', { class: 'di-accent di-edge', d: 'M12 13 L22 5 V35 L12 27 Z' }),
    ...(muted
      ? [line('M27 15 L37 25 M37 15 L27 25', 'di-line di-cross')]
      : [line('M27 14 Q31 20 27 26', 'di-line di-thick'), line('M31.5 9 Q39.5 20 31.5 31', 'di-line di-thick')]),
  ];
}

const KIT_ICONS: Record<string, () => Shape[]> = {
  'desk-synth': synth,
  'desk-tracer': tracer,
  'desk-pen': pen,
};

const ICONS: Record<string, () => Shape[]> = {
  'desk-mug': mug,
  'desk-plant': plant,
  'desk-tester': tester,
  'desk-iron': iron,
  'desk-breadboard': breadboard,
  'desk-tube': tube,
  'desk-scope': scope,
  'desk-trophy': trophy,
};

const svgOf = (id: string, draw: () => Shape[]): SVGSVGElement =>
  s('svg', { class: 'desk-icon', 'data-desk': id, viewBox: '0 0 40 40', 'aria-hidden': 'true' }, ...draw());

/** 飾りの id の絵。知らない id は例外。 */
export function deskIcon(id: string): SVGSVGElement {
  const draw = ICONS[id];
  if (!draw) throw new Error(`${id} の絵はありません`);
  return svgOf(id, draw);
}

/** 育つ段(0〜4)の観葉植物の絵。机の植物は、クリアした面の数で段が変わる。 */
export function deskPlantIcon(stage: number): SVGSVGElement {
  return svgOf('desk-plant', () => plantAt(stage));
}

/** 机のキットの絵(`data-desk` は id)。知らない id は例外。 */
export function deskKitIcon(id: string): SVGSVGElement {
  const draw = KIT_ICONS[id];
  if (!draw) throw new Error(`${id} の絵はありません`);
  return svgOf(id, draw);
}

/** ホームの行き先。 */
export type NavIconName = 'puzzle' | 'learn' | 'lab' | 'shop';

const NAV_ICONS: Readonly<Record<NavIconName, () => Shape[]>> = {
  puzzle: jigsaw,
  learn: openBook,
  lab: ledLamp,
  shop: awningShop,
};

/** ホームの行き先のボタンの絵。 */
export function navIcon(name: NavIconName): SVGSVGElement {
  return svgOf(`nav-${name}`, NAV_ICONS[name]);
}

/** ヘッダーの電卓・回路例・回路・設定のボタンの絵。 */
export type HeaderIconName = 'calc' | 'examples' | 'files' | 'settings';

const HEADER_ICONS: Readonly<Record<HeaderIconName, () => Shape[]>> = {
  calc: calculator,
  examples: exampleBook,
  files: circuitFolder,
  settings: gear,
};

export function headerIcon(name: HeaderIconName): SVGSVGElement {
  return svgOf(`header-${name}`, HEADER_ICONS[name]);
}

/** 効果音の ON/OFF ボタンのスピーカーの絵。 */
export function speakerIcon(muted: boolean): SVGSVGElement {
  return svgOf(muted ? 'speaker-off' : 'speaker-on', () => speaker(muted));
}

/** オシロの画面(中心 16.5, 19)に描くリサジュー図形の path。横の周波数 a・縦の周波数 b・位相のずれ phase(rad)。 */
export function lissajousPath(a: number, b: number, phase: number): string {
  const steps = 72;
  let d = '';
  for (let i = 0; i <= steps; i++) {
    const t = (i / steps) * 2 * Math.PI;
    const x = 16.5 + 8.5 * Math.sin(a * t + phase);
    const y = 19 - 7 * Math.sin(b * t);
    d += `${i === 0 ? 'M' : 'L'}${x.toFixed(2)} ${y.toFixed(2)}`;
  }
  return d;
}

/** 絵のある飾りの id(テスト用)。 */
export const DESK_ICON_IDS: readonly string[] = Object.keys(ICONS);
