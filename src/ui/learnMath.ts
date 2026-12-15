// 「学ぶ」の数式(T315): learn/math.ts の式の木を MathML にする。
import { MathError, parseMath } from '../learn/math';
import type { MathNode } from '../learn/math';

const NS = 'http://www.w3.org/1998/Math/MathML';

/** 作る要素 1 つ分(DOM を使わない形。テストもこれで確かめる) */
export interface MathSpec {
  tag: string;
  attrs?: Record<string, string>;
  text?: string;
  children?: MathSpec[];
}

const el = (tag: string, children: MathSpec[], attrs?: Record<string, string>): MathSpec => ({ tag, ...(attrs ? { attrs } : {}), children });
const token = (tag: string, text: string, attrs?: Record<string, string>): MathSpec => ({ tag, ...(attrs ? { attrs } : {}), text });

const APPLY = '⁡'; // math.ts が関数名のあとに入れる、見えない関数適用
/** 点の飾りの位置(lspace で右へ、height と voffset で字との間を空ける) */
const DOT_PAD = { lspace: '0.1em', depth: '0', height: '0.2em', voffset: '-0.35em' };

/**
 * 斜体の大文字の右上が、字の送り幅からはみ出す量(em。STIX Two Math の実測)。
 * ブラウザは右上の字を送り幅の位置に置くので、はみ出す字は 2 乗の 2 が食い込む。
 */
const OVERHANG: Record<string, number> = {
  C: 0.02, E: 0.02, F: 0.05, H: 0.05, I: 0.05, J: 0.06, K: 0.06, M: 0.05, N: 0.07, P: 0.01,
  T: 0.05, U: 0.07, V: 0.1, W: 0.1, X: 0.08, Y: 0.11, Z: 0.03,
};
/** はみ出しのほかに空ける量(em) */
const SUP_GAP = 0.04;
/** 右上の字の大きさ(もとの字に対する比) */
const SUP_SCALE = 0.7;

/** 右上の字。はみ出す大文字のあとは、その分だけ右へ離す(右下の字は動かさない) */
function supSpec(base: MathNode, sup: MathNode): MathSpec {
  const over = base.t === 'mi' && !base.upright ? OVERHANG[base.v] : undefined;
  if (over === undefined) return mathSpec(sup);
  const width = `${((over + SUP_GAP) / SUP_SCALE).toFixed(2)}em`;
  return el('mrow', [{ tag: 'mspace', attrs: { width } }, mathSpec(sup)]);
}

/** 並び。関数名と引数の間は TeX と同じく細く空ける(すぐ後がかっこなら空けない) */
function rowSpecs(nodes: MathNode[]): MathSpec[] {
  return nodes.map((n, i) => {
    const next = nodes[i + 1];
    if (n.t !== 'mo' || n.v !== APPLY || !next || (next.t === 'mo' && (next.v === '(' || next.v === '['))) return mathSpec(n);
    return token('mo', n.v, { rspace: '0.17em' });
  });
}

/** 式の木 → MathML のタグと属性 */
export function mathSpec(node: MathNode): MathSpec {
  switch (node.t) {
    case 'mi':
      // 2 字以上の名前は、何も付けなくても立体になる
      return token('mi', node.v, node.upright && [...node.v].length === 1 ? { mathvariant: 'normal' } : undefined);
    case 'mn':
      return token('mn', node.v);
    case 'mo':
      return token('mo', node.v, node.stretchy === false ? { stretchy: 'false' } : undefined);
    case 'mtext':
      // 前後の空白は消えてしまうので、改行しない空白にする
      return token('mtext', node.v.replace(/^ | $/g, ' '));
    case 'space':
      return { tag: 'mspace', attrs: { width: `${node.em}em` } };
    case 'row':
      return el('mrow', rowSpecs(node.c));
    case 'frac':
      return el('mfrac', [mathSpec(node.num), mathSpec(node.den)]);
    case 'sqrt':
      return node.index ? el('mroot', [mathSpec(node.c), mathSpec(node.index)]) : el('msqrt', [mathSpec(node.c)]);
    case 'script': {
      const { sub, sup } = node;
      const base = mathSpec(node.base);
      if (sub && sup) return el('msubsup', [base, mathSpec(sub), supSpec(node.base, sup)]);
      if (sub) return el('msub', [base, mathSpec(sub)]);
      return el('msup', sup ? [base, supSpec(node.base, sup)] : [base]);
    }
    case 'limits': {
      const { under, over } = node;
      // 本文の中では右下・右上に出る
      const op = mathSpec(node.base);
      const base: MathSpec = { ...op, attrs: { ...op.attrs, movablelimits: 'true' } };
      if (under && over) return el('munderover', [base, mathSpec(under), mathSpec(over)]);
      if (under) return el('munder', [base, mathSpec(under)]);
      return el('mover', over ? [base, mathSpec(over)] : [base]);
    }
    case 'accent': {
      const mark = token('mo', node.mark, node.stretchy ? { stretchy: 'true' } : undefined);
      // 点(\dot・\ddot)はそのままだと字に重なり、斜体の字の左に寄る。少し上げて右へずらす(ゲート 71)
      const over = node.mark === '˙' || node.mark === '¨' ? el('mpadded', [mark], DOT_PAD) : mark;
      return el('mover', [mathSpec(node.base), over], { accent: 'true' });
    }
  }
}

/** Firefox は根号の重ね描きを確かめていないので、ブラウザの msqrt のまま出す */
const NATIVE_SQRT = typeof CSS !== 'undefined' && CSS.supports('-moz-appearance', 'none');

/**
 * 根号を自分で描く。ブラウザの msqrt は記号(字形)と上の棒を別々に描き、字形の寸法と画素への丸めで段差が出る。
 * 記号から棒までを 1 本の線にして、棒は右へ長く伸ばし、中身の幅で切る(高さは中身に合わせて縦だけ伸びる)。
 */
function sqrtEl(children: MathSpec[]): MathMLElement {
  const svg = svgEl('svg', { viewBox: '0 0 72 100', preserveAspectRatio: 'none', role: 'img', 'aria-label': 'ルート' });
  svg.append(svgEl('path', { d: 'M2 56 L15 48 L35 100 L62 0 H99999' }), svgEl('path', { class: 'learn-sqrt-thick', d: 'M16.5 52 L34 97' }));
  const clip = document.createElement('span');
  clip.append(svg);
  const sign = document.createElementNS(NS, 'mtext');
  sign.setAttribute('class', 'learn-sqrt-sign');
  sign.append(clip);
  const row = document.createElementNS(NS, 'mrow') as MathMLElement;
  row.setAttribute('class', 'learn-sqrt');
  row.append(sign, ...children.map(build));
  return row;
}

function svgEl(tag: string, attrs: Record<string, string>): SVGElement {
  const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
  return node;
}

function build(spec: MathSpec): MathMLElement {
  if (spec.tag === 'msqrt' && !NATIVE_SQRT) return sqrtEl(spec.children ?? []);
  const node = document.createElementNS(NS, spec.tag) as MathMLElement;
  for (const [k, v] of Object.entries(spec.attrs ?? {})) node.setAttribute(k, v);
  if (spec.text !== undefined) node.textContent = spec.text;
  for (const c of spec.children ?? []) node.append(build(c));
  return node;
}

/** 式(`$` で囲まない)を `<math>` にする。読めない式は文字のまま `code` で出す。 */
export function mathEl(tex: string, display: 'inline' | 'block'): MathMLElement | HTMLElement {
  let tree: MathNode;
  try {
    tree = parseMath(tex);
  } catch (e) {
    if (!(e instanceof MathError)) throw e;
    const code = document.createElement('code');
    code.textContent = tex;
    return code;
  }
  const attrs = { class: 'learn-math', ...(display === 'block' ? { display: 'block' } : {}) };
  return build(el('math', [mathSpec(tree)], attrs));
}
