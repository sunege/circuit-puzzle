import type { PartType, Rot } from '../../board/model';
import type { SwitchState } from '../../board/switchState';
import type { SourceParams, Wave } from '../../sim/types';
import { s } from './svg';

/** 信号源の丸の中の波の印(局所 x 28〜52、中心の高さ cy、振れ幅 a)。 */
function wavePath(wave: Wave, cy: number, a: number, duty = 0.5): string {
  switch (wave) {
    case 'sine':
      return `M28 ${cy} q6 ${-2 * a} 12 0 t12 0`;
    case 'square':
      return `M28 ${cy} v${-a} h${24 * duty} v${2 * a} h${24 * (1 - duty)} v${-a}`;
    case 'triangle':
      return `M28 ${cy} l6 ${-a} l12 ${2 * a} l6 ${-a}`;
    case 'saw':
      return `M28 ${cy} l12 ${-a} v${2 * a} l12 ${-a}`;
    case 'bits':
      // 0 1 1 0 1 のような階段(専用の印。T391)
      return `M28 ${cy + a} h5 v${-2 * a} h10 v${2 * a} h5 v${-2 * a} h4`;
    case 'pluck':
      return `M28 ${cy} l2 ${-a} l4 ${1.8 * a} l4 ${-1.5 * a} l4 ${1.2 * a} l4 ${-0.9 * a} l4 ${0.6 * a} l6 ${-0.3 * a}`;
    case 'noise':
      return `M28 ${cy} l3 ${-a} l3 ${1.6 * a} l3 ${-1.2 * a} l3 ${0.8 * a} l3 ${-1.4 * a} l3 ${1.8 * a} l3 ${-1.1 * a} l3 ${0.5 * a}`;
  }
}

/** AM の印: ふくらんだりしぼんだりする正弦波(x 28〜52、真ん中がいちばん大きい)。 */
function amPath(): string {
  const pts: string[] = [];
  for (let i = 0; i <= 48; i++) {
    const u = i / 2; // 0〜24
    const y = -7 * (0.25 + 0.75 * Math.sin((Math.PI * u) / 24)) * Math.sin((2 * Math.PI * u) / 4);
    pts.push(`${i === 0 ? 'M' : 'L'}${(28 + u).toFixed(1)} ${y.toFixed(1)}`);
  }
  return pts.join(' ');
}

/**
 * 信号源の印。合成波があれば、元の波の下に小さく重ねる。
 * 部品を回しても波が横向き(時間が右へ進む向き)に見えるよう、丸の中心で -rot だけ回し戻す。
 */
function waveGlyph(params: SourceParams | undefined, rot: Rot): SVGElement {
  const wave = params?.wave ?? 'sine';
  const am = params?.mod !== undefined || params?.extra?.mod !== undefined;
  const paths = am
    ? [amPath()]
    : params?.extra
      ? [wavePath(wave, -5, 4), wavePath(params.extra.wave ?? 'sine', 6, 3, params.extra.duty)]
      : [wavePath(wave, 0, 6, params?.duty)];
  const attrs: Record<string, string> = rot === 0 ? {} : { transform: `rotate(${-rot} 40 0)` };
  return s('g', attrs, ...paths.map((d) => s('path', { d, class: 'thin' })));
}

/** オペアンプの − と + の印。部品を回しても − が横棒に見えるよう、印の中心 (cx, cy) で -rot だけ回し戻す。 */
function signGlyph(d: string, cx: number, cy: number, rot: Rot): SVGElement {
  const attrs: Record<string, string> = { d, class: 'thin' };
  if (rot !== 0) attrs.transform = `rotate(${-rot} ${cx} ${cy})`;
  return s('path', attrs);
}

/**
 * 回路図記号。端子 a(基準点)を原点、端子 b を (80, 0) とした rot 0 の局所座標で描く
 * (spdt だけ common が原点、a が (80, -40)、b が (80, 40)。npn はベースが原点、コレクタが (80, -40)、
 * エミッタが (80, 40)。pnp は npn の上下が逆でエミッタが (80, -40)、コレクタが (80, 40)。nmos はゲートが原点、ドレインが (80, -40)、ソースが (80, 40)、pmos はソースとドレインが逆。pot は中点 w が (40, -40)。opamp・multiplier(x・y・out)は基準点が端子でなく、− が (0, -40)、+ が (0, 40)、
 * out が (120, 0)。論理ゲートも同じ位置で a・b・y。NOT だけ a が (0, 0)。transformer は基準点が端子でなく、p1 (0, -40)・p2 (0, 40)・s1 (120, -40)・s2 (120, 40))。1 マス = 40 px。
 * 回転は呼び出し側が <g transform="rotate()"> でかける。文字は回らないよう、ここでは描かない。
 * params と rot は acSource の波の印に使う(params 省略は正弦波。rot は印を回し戻す角度)。
 * rot はオペアンプの − と + の印を回し戻すのにも使う。
 * state(T71)はスイッチの閉じ具合・切替スイッチの倒れ先。省略は開・a(トレイ・ドラッグの影)。
 */
export function symbolShapes(type: PartType, params?: SourceParams, rot: Rot = 0, state?: SwitchState): SVGElement[] {
  const line = (x1: number, y1: number, x2: number, y2: number): SVGElement => s('line', { x1, y1, x2, y2 });
  const poly = (points: string, cls = ''): SVGElement => s('polygon', { points, class: cls });
  const dot = (cx: number, cy: number): SVGElement => s('circle', { cx, cy, r: 3, class: 'fill' });

  switch (type) {
    case 'battery':
      // 長い線(+ 側)が端子 pos 寄り、短い太い線(− 側)が neg 寄り
      return [
        line(0, 0, 34, 0),
        line(34, -13, 34, 13),
        line(46, -7, 46, 7),
        line(46, 0, 80, 0),
        s('path', { d: 'M20 -9 h8 M24 -13 v8', class: 'thin' }), // +
      ];
    case 'resistor':
      return [s('polyline', { points: '0,0 16,0 20,-9 28,9 36,-9 44,9 52,-9 60,9 64,0 80,0' })];
    case 'capacitor':
      return [line(0, 0, 35, 0), line(35, -13, 35, 13), line(45, -13, 45, 13), line(45, 0, 80, 0)];
    case 'varcap':
      // コンデンサに斜めの矢印
      return [
        line(0, 0, 35, 0),
        line(35, -13, 35, 13),
        line(45, -13, 45, 13),
        line(45, 0, 80, 0),
        line(24, 16, 50, -10),
        poly('56,-16 52.8,-6.4 46.4,-12.8', 'fill'),
      ];
    case 'pot':
      // 抵抗に、中点 w から本体へ向かう矢印
      return [
        s('polyline', { points: '0,0 16,0 20,-9 28,9 36,-9 44,9 52,-9 60,9 64,0 80,0' }),
        line(40, -40, 40, -20),
        poly('34,-21 46,-21 40,-11', 'fill'),
      ];
    case 'inductor':
      // コイル: 半円を 4 つ(16〜64 を 12 px ずつ、上に膨らむ)
      return [s('path', { d: 'M0 0 H16 a6 6 0 0 1 12 0 a6 6 0 0 1 12 0 a6 6 0 0 1 12 0 a6 6 0 0 1 12 0 H80' })];
    case 'switch':
      return [
        line(0, 0, 20, 0),
        dot(20, 0),
        state?.closed ? line(20, 0, 60, 0) : line(20, 0, 56, -16),
        dot(60, 0),
        line(60, 0, 80, 0),
      ];
    case 'spdt':
      return [
        line(0, 0, 18, 0),
        dot(18, 0),
        state?.to === 'b' ? line(18, 0, 56, 34) : line(18, 0, 56, -34), // 既定は a 側へ倒れている
        dot(60, -40),
        line(60, -40, 80, -40),
        dot(60, 40),
        line(60, 40, 80, 40),
      ];
    case 'diode':
      return [line(0, 0, 28, 0), poly('28,-13 28,13 52,0', 'fill'), line(52, -13, 52, 13), line(52, 0, 80, 0)];
    case 'led':
      // ダイオードに、外へ向かう矢印 2 本(光)
      return [
        line(0, 0, 28, 0),
        poly('28,-13 28,13 52,0', 'fill'),
        line(52, -13, 52, 13),
        line(52, 0, 80, 0),
        s('line', { x1: 36, y1: -14, x2: 44, y2: -23, class: 'thin' }),
        poly('48,-27 45.9,-20.6 41.6,-24.9', 'fill'),
        s('line', { x1: 46, y1: -14, x2: 54, y2: -23, class: 'thin' }),
        poly('58,-27 55.9,-20.6 51.6,-24.9', 'fill'),
      ];
    case 'zener':
      // ダイオードの、カソードの線の両端を逆向きに曲げる
      return [
        line(0, 0, 28, 0),
        poly('28,-13 28,13 52,0', 'fill'),
        s('path', { d: 'M45 -18 L52 -13 L52 13 L59 18' }),
        line(52, 0, 80, 0),
      ];
    case 'npn':
      // 丸の中にベースの縦線、そこからコレクタ・エミッタへの斜線。エミッタに外向きの矢印
      return [
        s('circle', { cx: 52, cy: 0, r: 24 }),
        line(0, 0, 36, 0),
        line(36, -14, 36, 14),
        line(36, -7, 80, -40),
        line(36, 7, 80, 40),
        poly('64,28 53,26 59,18', 'fill'),
      ];
    case 'pnp':
      // NPN と同じ形で、エミッタ(上)の矢印がベースへ向く(内向き)
      return [
        s('circle', { cx: 52, cy: 0, r: 24 }),
        line(0, 0, 36, 0),
        line(36, -14, 36, 14),
        line(36, -7, 80, -40),
        line(36, 7, 80, 40),
        poly('51,-18.5 62.4,-20.5 56.4,-28.5', 'fill'),
      ];
    case 'nmos':
    case 'pmos': {
      // MOSFET(T101): ゲートの線(x = 30)とチャネルの線(x = 40。3 つに切れた線 = エンハンスメント形)が離れている。
      // ドレイン・ソースはチャネルの上下から。真ん中の線(基板)はソースへつなぎ、矢印は N が内向き・P が外向き
      const sourceY = type === 'nmos' ? 14 : -14;
      return [
        s('circle', { cx: 50, cy: 0, r: 26 }),
        line(0, 0, 30, 0),
        line(30, -16, 30, 16),
        line(40, -20, 40, -9),
        line(40, -6, 40, 6),
        line(40, 9, 40, 20),
        s('polyline', { points: '40,-14 64,-14 64,-40 80,-40' }),
        s('polyline', { points: '40,14 64,14 64,40 80,40' }),
        line(40, 0, 64, 0),
        line(64, 0, 64, sourceY),
        type === 'nmos' ? poly('42,0 52,-5 52,5', 'fill') : poly('62,0 52,-5 52,5', 'fill'),
      ];
    }
    case 'opamp':
      // 右向きの三角形。入力は − が上・+ が下、出力は右の頂点から
      return [
        line(0, -40, 20, -40),
        line(0, 40, 20, 40),
        poly('20,-56 20,56 106,0'),
        line(106, 0, 120, 0),
        signGlyph('M27 -40 h10', 32, -40, rot), // −
        signGlyph('M27 40 h10 M32 35 v10', 32, 40, rot), // +
      ];
    case 'gateAnd':
      // AND(T121): D 字形。出力は右の端から
      return [
        line(0, -40, 24, -40),
        line(0, 40, 24, 40),
        s('path', { d: 'M24 -44 H62 A44 44 0 0 1 62 44 H24 Z' }),
        line(106, 0, 120, 0),
      ];
    case 'gateOr':
    case 'gateNor': {
      // OR・NOR(T121): 後ろがへこんだ盾形(NOR は出力の丸つき)
      const nor = type === 'gateNor';
      const tip = nor ? 100 : 108;
      return [
        line(0, -40, 25, -40),
        line(0, 40, 25, 40),
        s('path', { d: `M22 -44 Q40 0 22 44 Q80 44 ${tip} 0 Q80 -44 22 -44 Z` }),
        ...(nor ? [s('circle', { cx: 105, cy: 0, r: 5 })] : []),
        line(nor ? 110 : 108, 0, 120, 0),
      ];
    }
    case 'gateNot':
      // NOT(T121): 三角と出力の丸。入力は (0, 0) から
      return [
        line(0, 0, 24, 0),
        poly('24,-24 24,24 96,0'),
        s('circle', { cx: 101, cy: 0, r: 5 }),
        line(106, 0, 120, 0),
      ];
    case 'gateNand':
      // NAND(T116): D 字形と出力の丸。電源の線は描かない(内蔵)
      return [
        line(0, -40, 24, -40),
        line(0, 40, 24, 40),
        s('path', { d: 'M24 -44 H62 A44 44 0 0 1 62 44 H24 Z' }),
        s('circle', { cx: 111, cy: 0, r: 5 }),
        line(116, 0, 120, 0),
      ];
    case 'gateXor':
      // XOR(T116): OR の形(後ろがへこんだ盾形)の後ろに、もう 1 本の弧
      return [
        line(0, -40, 25, -40),
        line(0, 40, 25, 40),
        s('path', { d: 'M22 -44 Q40 0 22 44 Q80 44 108 0 Q80 -44 22 -44 Z' }),
        s('path', { d: 'M11 -44 Q29 0 11 44' }),
        line(108, 0, 120, 0),
      ];
    case 'srLatch':
    case 'dLatch':
    case 'dFlipFlop':
      // ラッチの集積回路(T382): 四角い箱。入力 2 本が左、Q が右上・Q̄ が右下。CK は外側に ○(立ち下がり)、内側に ▷(箱と一緒に回す)。
      // 端子の名前と上線は `terminalMarks.ts` が回さずに描く
      return [
        line(0, -40, 24, -40),
        ...(type === 'dFlipFlop'
          ? [line(0, 40, 14, 40), s('circle', { cx: 19, cy: 40, r: 5 }), s('path', { d: 'M24 33 L35 40 L24 47' })]
          : [line(0, 40, 24, 40)]),
        s('rect', { x: 24, y: -56, width: 72, height: 112 }),
        line(96, -40, 120, -40),
        line(96, 40, 120, 40),
      ];
    case 'multiplier':
      // 乗算器(T231): 四角い箱の中に丸と ×。入力は X が上・Y が下(印は回しても読める向きに回し戻す)。出力は右の端から
      return [
        line(0, -40, 24, -40),
        line(0, 40, 24, 40),
        s('rect', { x: 24, y: -48, width: 72, height: 96 }),
        s('circle', { cx: 62, cy: 0, r: 20 }),
        s('path', { d: 'M54 -8 l16 16 M70 -8 l-16 16' }),
        signGlyph('M33 -37 l8 10 M41 -37 l-8 10', 37, -32, rot), // X
        signGlyph('M33 27 l4 5 l4 -5 M37 32 v6', 37, 32, rot), // Y
        line(96, 0, 120, 0),
      ];
    case 'delay':
      // 遅延の IC(T247): 四角い箱の中に時計(丸と 2 本の針)。入力は左の端 (0, 0) から、出力は右の端から。針は回しても読める向きに回し戻す。
      // 箱は左右対称なので、入力と出力の線に信号の向きの矢印(>)を描く(矢印は部品と一緒に回す)
      return [
        line(0, 0, 24, 0),
        s('path', { d: 'M8 -6 l8 6 l-8 6' }),
        s('rect', { x: 24, y: -36, width: 72, height: 72 }),
        s('circle', { cx: 60, cy: 0, r: 22 }),
        signGlyph('M60 0 v-14 M60 0 h10', 60, 0, rot),
        line(96, 0, 120, 0),
        s('path', { d: 'M104 -6 l8 6 l-8 6' }),
      ];
    case 'keyboard':
      // 鍵盤(T283): 乗算器を左右に反転した形。共通(com)は左の端 (0, 0)、音 out は右上 (120, -40)、ゲート gate は右下 (120, 40)。
      // 箱の左に白鍵 3 本と黒鍵 2 本(絵は部品と一緒に回る)。端子の印「音」「ゲート」は文字なので `terminalMarks.ts` が回さずに描く
      return [
        line(0, 0, 24, 0),
        line(96, -40, 120, -40),
        line(96, 40, 120, 40),
        s('rect', { x: 24, y: -48, width: 72, height: 96 }),
        s('rect', { x: 30, y: -22, width: 11, height: 44 }),
        s('rect', { x: 41, y: -22, width: 11, height: 44 }),
        s('rect', { x: 52, y: -22, width: 11, height: 44 }),
        s('rect', { x: 37, y: -22, width: 8, height: 26, class: 'fill' }),
        s('rect', { x: 48, y: -22, width: 8, height: 26, class: 'fill' }),
      ];
    case 'tracer':
      // カーブトレーサー(T292): 鍵盤と同じ形の箱。共通(−)は左の端 (0, 0)、+ は右上 (120, -40)、B は右下 (120, 40)。
      // 箱の中に小さな画面と曲線(ダイオードの I-V)。端子の印「−」「+」「B」は文字なので `terminalMarks.ts` が回さずに描く
      return [
        line(0, 0, 24, 0),
        line(96, -40, 120, -40),
        line(96, 40, 120, 40),
        s('rect', { x: 24, y: -48, width: 72, height: 96 }),
        s('rect', { x: 30, y: -24, width: 42, height: 48 }),
        line(33, 6, 69, 6),
        line(48, -21, 48, 21),
        s('path', { d: 'M33 6 H50 Q60 6 64 -4 L68 -18' }),
      ];
    case 'pen':
      // お絵かきペン(T297): トレーサーと同じ形の箱。− は左の端 (0, 0)、X は右上 (120, -40)、Y は右下 (120, 40)。箱の中に小さな星の線。
      // 端子の印「−」「X」「Y」は文字なので `terminalMarks.ts` が回さずに描く
      return [
        line(0, 0, 24, 0),
        line(96, -40, 120, -40),
        line(96, 40, 120, 40),
        s('rect', { x: 24, y: -48, width: 72, height: 96 }),
        s('path', { d: 'M60 -28 L76.5 22.7 L33.4 -8.7 L86.6 -8.7 L43.5 22.7 Z' }),
      ];
    case 'acSource':
      return [
        line(0, 0, 22, 0),
        s('circle', { cx: 40, cy: 0, r: 18 }),
        line(58, 0, 80, 0),
        waveGlyph(params, rot),
      ];
    case 'ammeter':
      return [line(0, 0, 22, 0), s('circle', { cx: 40, cy: 0, r: 18 }), line(58, 0, 80, 0)];
    case 'speaker':
      // スピーカー(T194): 左の小さな四角(磁石)と、右へ開く台形(コーン)。端子の線は横
      return [line(0, 0, 22, 0), s('rect', { x: 22, y: -8, width: 12, height: 16 }), poly('34,-8 58,-20 58,20 34,8'), line(58, 0, 80, 0)];
    case 'transformer': {
      // トランス(T189): 左に一次のコイル(山は右向き)、右に二次のコイル(山は左向き。向かい合う)、間に鉄心の縦線 2 本。
      // 端子は p1 (0,-40)・p2 (0,40)・s1 (120,-40)・s2 (120,40)。巻き始めの点は p1・s1 の側(上)のコイルの端の外側
      const coil = (x: number, sweep: 0 | 1): string => `M${x} -40` + ` a10 10 0 0 ${sweep} 0 20`.repeat(4);
      return [
        line(0, -40, 40, -40),
        line(0, 40, 40, 40),
        s('path', { d: coil(40, 1) }),
        line(56, -40, 56, 40),
        line(64, -40, 64, 40),
        s('path', { d: coil(80, 0) }),
        line(80, -40, 120, -40),
        line(80, 40, 120, 40),
        dot(31, -27),
        dot(89, -27),
      ];
    }
  }
}

/** 固定部品の鍵の印(南京錠)。原点が中心。 */
export function lockShape(): SVGElement {
  return s(
    'g',
    { class: 'lock' },
    s('path', { d: 'M-3.5 -1 v-3 a3.5 3.5 0 0 1 7 0 v3', class: 'lock-arc' }),
    s('rect', { x: -5.5, y: -1, width: 11, height: 8, rx: 1.5, class: 'lock-body' }),
  );
}

/** 記号の中に重ねる文字(回さない)。ammeter の "A"。 */
export const SYMBOL_LETTER: Partial<Record<PartType, string>> = { ammeter: 'A' };
