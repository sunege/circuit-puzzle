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
      if (sub && sup) return el('msubsup', [base, mathSpec(sub), mathSpec(sup)]);
      if (sub) return el('msub', [base, mathSpec(sub)]);
      return el('msup', sup ? [base, mathSpec(sup)] : [base]);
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

function build(spec: MathSpec): MathMLElement {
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
