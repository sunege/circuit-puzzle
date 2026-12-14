// 「学ぶ」の数式(T314): TeX の一部を読んで式の木にする。描くのは ui の側。

export type AccentMark = '˙' | '¨' | '¯' | '‾' | '^' | '→';

export type MathNode =
  | { t: 'mi'; v: string; upright?: true } // 変数・関数名。upright は立体
  | { t: 'mn'; v: string }
  | { t: 'mo'; v: string; stretchy?: boolean } // stretchy はかっこと | だけに付く
  | { t: 'mtext'; v: string }
  | { t: 'space'; em: number }
  | { t: 'row'; c: MathNode[] }
  | { t: 'frac'; num: MathNode; den: MathNode }
  | { t: 'sqrt'; c: MathNode; index?: MathNode }
  | { t: 'script'; base: MathNode; sub?: MathNode; sup?: MathNode } // 右下・右上
  | { t: 'limits'; base: MathNode; under?: MathNode; over?: MathNode } // \sum \prod \lim の添え字(式の箱では下と上)
  | { t: 'accent'; base: MathNode; mark: AccentMark; stretchy?: true }; // stretchy は \overline(中身の幅まで伸びる)

export class MathError extends Error {}

export type MathSegment = { math: false; text: string } | { math: true; tex: string };

const GREEK_LOWER: Record<string, string> = {
  alpha: 'α', beta: 'β', gamma: 'γ', delta: 'δ', epsilon: 'ϵ', varepsilon: 'ε', zeta: 'ζ', eta: 'η', theta: 'θ',
  lambda: 'λ', mu: 'μ', nu: 'ν', xi: 'ξ', pi: 'π', rho: 'ρ', sigma: 'σ', tau: 'τ', phi: 'ϕ', varphi: 'φ',
  chi: 'χ', psi: 'ψ', omega: 'ω',
};
const GREEK_UPPER: Record<string, string> = {
  Gamma: 'Γ', Delta: 'Δ', Theta: 'Θ', Lambda: 'Λ', Xi: 'Ξ', Pi: 'Π', Sigma: 'Σ', Phi: 'Φ', Psi: 'Ψ', Omega: 'Ω',
};
const SYMBOLS: Record<string, string> = {
  times: '×', cdot: '⋅', pm: '±', mp: '∓', div: '÷', approx: '≈', simeq: '≃', neq: '≠', le: '≤', leq: '≤',
  ge: '≥', geq: '≥', ll: '≪', gg: '≫', propto: '∝', equiv: '≡', sim: '∼', parallel: '∥', to: '→', rightarrow: '→', leftarrow: '←', Rightarrow: '⇒',
  leftrightarrow: '↔', ldots: '…', cdots: '⋯', angle: '∠', circ: '∘', prime: '′', '%': '%',
};
const SPACES: Record<string, number> = { ',': 0.17, ';': 0.28, quad: 1 };
const LIMIT_OPS: Record<string, string> = { sum: '∑', prod: '∏', lim: 'lim' };
const FUNCTIONS = ['sin', 'cos', 'tan', 'arcsin', 'arccos', 'arctan', 'exp', 'log', 'ln', 'arg', 'max', 'min', 'Re', 'Im'];
const ACCENTS: Record<string, AccentMark> = { dot: '˙', ddot: '¨', bar: '¯', hat: '^', vec: '→' };
const CHAR_OPS = "+-=<>()[]|,/!:;";
const FENCES = '()[]|';
const APPLY = '⁡'; // 見えない関数適用

/** 読み終わりの目印 */
type End = 'eof' | '}' | ']' | 'right';
/** 1 つの要素と、添え字の付き方 */
interface Atom {
  node: MathNode;
  limits?: true;
  func?: true;
}

const isDigit = (c: string | undefined): boolean => c !== undefined && c >= '0' && c <= '9';
const isLetter = (c: string | undefined): boolean => c !== undefined && /^[A-Za-z]$/.test(c);
const isSpace = (c: string | undefined): boolean => c !== undefined && /^\s$/.test(c);
/** 表の引き当て(`\constructor` などを拾わない) */
const lookup = <T>(table: Record<string, T>, key: string): T | undefined => (Object.hasOwn(table, key) ? table[key] : undefined);
const group = (c: MathNode[]): MathNode => (c.length === 1 ? c[0]! : { t: 'row', c });

/** `\mathrm` の中の続いた文字を 1 つの名前にまとめる(rms など) */
function mergeLetters(nodes: MathNode[]): MathNode[] {
  const out: MathNode[] = [];
  for (const n of nodes) {
    const prev = out[out.length - 1];
    if (n.t === 'mi' && [...n.v].length === 1 && prev?.t === 'mi') out[out.length - 1] = { ...prev, v: prev.v + n.v };
    else out.push(n);
  }
  return out;
}

class Parser {
  private readonly s: string[];
  private i = 0;
  private upright = false; // \mathrm の中

  constructor(src: string) {
    this.s = [...src];
  }

  private fail(msg: string, at: number): never {
    throw new MathError(`${msg}(${at + 1} 文字目)`);
  }

  private skip(): void {
    while (isSpace(this.s[this.i])) this.i++;
  }

  /** 今の位置の命令名(`\` のあとの英字の並びか 1 字)。位置は進めない */
  private peekCommand(): string | null {
    if (this.s[this.i] !== '\\') return null;
    let j = this.i + 1;
    if (!isLetter(this.s[j])) return this.s[j] ?? '';
    while (isLetter(this.s[j])) j++;
    return this.s.slice(this.i + 1, j).join('');
  }

  private command(): string {
    const name = this.peekCommand()!;
    if (name === '') this.fail('\\ のあとに命令がありません', this.i);
    this.i += 1 + [...name].length;
    return name;
  }

  /** end までの並びを読む。閉じの } ] は読み飛ばし、\right は残す。openAt は開きの位置 */
  sequence(end: End, openAt = 0): MathNode[] {
    const out: MathNode[] = [];
    for (;;) {
      this.skip();
      const c = this.s[this.i];
      const right = this.peekCommand() === 'right';
      if (c === undefined) {
        if (end === 'eof') return out;
        this.fail(end === '}' ? '{ が閉じていません' : end === ']' ? '\\sqrt[ が閉じていません' : '\\left に対応する \\right がありません', openAt);
      }
      if (right) {
        if (end === 'right') return out;
        this.fail('\\left がないのに \\right があります', this.i);
      }
      if (c === '}' || (c === ']' && end === ']')) {
        if (c === end) {
          this.i++;
          return out;
        }
        this.fail(c === '}' ? '対応する { がない } があります' : '] の対応がありません', this.i);
      }
      this.element(out);
    }
  }

  /** 要素 1 つと、後ろの ^ _ ' を読んで out に足す */
  private element(out: MathNode[]): void {
    const c = this.s[this.i]!;
    if (c === '^' || c === '_' || c === "'") this.fail(`${c} の前に文字がありません`, this.i);
    const atom = this.atom(false);
    let sub: MathNode | undefined;
    let sup: MathNode | undefined;
    let primes = '';
    let caret = false;
    for (;;) {
      this.skip();
      const op = this.s[this.i];
      if (op === "'") {
        if (caret) this.fail('^ が 2 回あります', this.i);
        primes += '′';
        this.i++;
      } else if (op === '^') {
        if (caret) this.fail('^ が 2 回あります', this.i);
        caret = true;
        this.i++;
        sup = this.argument('^');
      } else if (op === '_') {
        if (sub) this.fail('_ が 2 回あります', this.i);
        this.i++;
        sub = this.argument('_');
      } else break;
    }
    if (primes) {
      const mark: MathNode = { t: 'mo', v: primes };
      sup = sup ? { t: 'row', c: [mark, sup] } : mark;
    }
    let node = atom.node;
    if (sub || sup) {
      node = atom.limits
        ? { t: 'limits', base: node, ...(sub ? { under: sub } : {}), ...(sup ? { over: sup } : {}) }
        : { t: 'script', base: node, ...(sub ? { sub } : {}), ...(sup ? { sup } : {}) };
    }
    out.push(node);
    if (atom.func) out.push({ t: 'mo', v: APPLY });
  }

  /** 命令や添え字の引数。まとまりか、1 字(命令 1 つ) */
  private argument(of: string): MathNode {
    this.skip();
    const c = this.s[this.i];
    if (c === undefined || c === '}' || c === '^' || c === '_' || c === "'" || this.peekCommand() === 'right') {
      this.fail(`${of} のあとに式がありません`, this.i);
    }
    return this.atom(true).node;
  }

  /** single は引数として 1 字だけ読む(数字は 1 つずつ) */
  private atom(single: boolean): Atom {
    const at = this.i;
    const c = this.s[at]!;
    if (c === '{') {
      this.i++;
      const inner = this.sequence('}', at);
      if (inner.length === 0) this.fail('{ } の中が空です', at);
      return { node: group(inner) };
    }
    if (c === '\\') return this.commandAtom();
    if (isDigit(c) || (!single && c === '.' && isDigit(this.s[at + 1]))) return { node: this.number(single) };
    this.i++;
    if (isLetter(c)) return { node: { t: 'mi', v: c, ...(this.upright ? { upright: true as const } : {}) } };
    if (CHAR_OPS.includes(c)) {
      return { node: { t: 'mo', v: c === '-' ? '−' : c, ...(FENCES.includes(c) ? { stretchy: false } : {}) } };
    }
    if (/[　-ヿ㐀-鿿＀-￯]/.test(c)) this.fail('日本語は \\text{…} の中に書きます', at);
    this.fail(`使えない文字 ${c}`, at);
  }

  private number(single: boolean): MathNode {
    let v = this.s[this.i++]!;
    if (!single) {
      let dot = v === '.';
      for (;;) {
        const c = this.s[this.i];
        if (isDigit(c)) v += c;
        else if (!dot && c === '.' && isDigit(this.s[this.i + 1])) {
          dot = true;
          v += c;
        } else break;
        this.i++;
      }
    }
    return { t: 'mn', v };
  }

  private commandAtom(): Atom {
    const at = this.i;
    const name = this.command();
    const lower = lookup(GREEK_LOWER, name);
    if (lower) return { node: { t: 'mi', v: lower, ...(this.upright ? { upright: true as const } : {}) } };
    const upper = lookup(GREEK_UPPER, name);
    if (upper) return { node: { t: 'mi', v: upper, upright: true } };
    const sym = lookup(SYMBOLS, name);
    if (sym) return { node: { t: 'mo', v: sym } };
    const em = lookup(SPACES, name);
    if (em !== undefined) return { node: { t: 'space', em } };
    const accent = lookup(ACCENTS, name);
    if (accent) return { node: { t: 'accent', base: this.argument(`\\${name}`), mark: accent } };
    if (name === 'overline') return { node: { t: 'accent', base: this.argument('\\overline'), mark: '‾', stretchy: true } };
    const limit = lookup(LIMIT_OPS, name);
    if (limit) return { node: { t: 'mo', v: limit }, limits: true };
    if (FUNCTIONS.includes(name)) return { node: { t: 'mi', v: name, upright: true }, func: true };
    switch (name) {
      case 'int':
        return { node: { t: 'mo', v: '∫' } };
      case 'infty':
        return { node: { t: 'mi', v: '∞', upright: true } };
      case 'partial':
        return { node: { t: 'mi', v: '∂' } };
      case '{':
      case '}':
        return { node: { t: 'mo', v: name, stretchy: false } };
      case 'frac': {
        const num = this.argument('\\frac');
        return { node: { t: 'frac', num, den: this.argument('\\frac') } };
      }
      case 'sqrt':
        return { node: this.sqrt() };
      case 'left':
        return { node: this.leftRight(at) };
      case 'text':
        return { node: { t: 'mtext', v: this.raw('\\text') } };
      case 'mathrm':
        return { node: this.mathrm() };
      case 'mathcal': {
        this.skip();
        const from = this.i;
        const letter = this.s[from] === '{' ? this.raw('\\mathcal').trim() : (this.s[this.i++] ?? '');
        if (letter !== 'L' && letter !== 'F') this.fail('\\mathcal は L と F だけです', from);
        return { node: { t: 'mi', v: letter === 'L' ? 'ℒ' : 'ℱ', upright: true } };
      }
      default:
        return this.fail(`使えない命令 \\${name}`, at);
    }
  }

  /** {…} の中身を文字のまま読む({ } の入れ子は不可) */
  private raw(of: string): string {
    this.skip();
    const at = this.i;
    if (this.s[at] !== '{') this.fail(`${of} のあとに { がありません`, at);
    const close = this.s.indexOf('}', at + 1);
    if (close < 0) this.fail('{ が閉じていません', at);
    const v = this.s.slice(at + 1, close).join('');
    if (v.includes('{')) this.fail(`${of} の中に { は書けません`, at);
    if (v === '') this.fail('{ } の中が空です', at);
    this.i = close + 1;
    return v;
  }

  private mathrm(): MathNode {
    const before = this.upright;
    this.upright = true;
    const inner = this.argument('\\mathrm');
    this.upright = before;
    return inner.t === 'row' ? group(mergeLetters(inner.c)) : inner;
  }

  private sqrt(): MathNode {
    this.skip();
    let index: MathNode | undefined;
    if (this.s[this.i] === '[') {
      const at = this.i++;
      const inner = this.sequence(']', at);
      if (inner.length === 0) this.fail('\\sqrt[ ] の中が空です', at);
      index = group(inner);
    }
    const c = this.argument('\\sqrt');
    return { t: 'sqrt', c, ...(index ? { index } : {}) };
  }

  private leftRight(at: number): MathNode {
    const open = this.delimiter('\\left');
    const inner = this.sequence('right', at);
    this.command(); // \right
    const close = this.delimiter('\\right');
    return { t: 'row', c: [...open, ...inner, ...close] };
  }

  /** \left・\right のあとの記号。`.` は何も描かない */
  private delimiter(of: string): MathNode[] {
    this.skip();
    const at = this.i;
    const name = this.peekCommand();
    let v: string;
    if (name === '{' || name === '}') {
      v = name;
      this.i += 2;
    } else {
      v = this.s[at] ?? '';
      if (v === '' || !(FENCES + '.').includes(v)) this.fail(`${of} のあとには ( ) [ ] | . \\{ \\} を書きます`, at);
      this.i++;
    }
    return v === '.' ? [] : [{ t: 'mo', v, stretchy: true }];
  }
}

/** 式(`$` で囲まない)を読む。読めなければ MathError */
export function parseMath(src: string): MathNode {
  const nodes = new Parser(src).sequence('eof');
  if (nodes.length === 0) throw new MathError('空の式です');
  return group(nodes);
}

/** 本文を `$` で分ける。`\$` は文字の `$`。`$` が対でなければ MathError */
export function splitMath(text: string): MathSegment[] {
  const s = [...text];
  const out: MathSegment[] = [];
  let buf = '';
  let open = -1; // 開いている $ の位置
  for (let i = 0; i < s.length; i++) {
    const c = s[i]!;
    if (c === '\\' && i + 1 < s.length && (open >= 0 || s[i + 1] === '$')) {
      // 式の中の \x はまとめて残す(\$ で式を閉じない)
      buf += open >= 0 ? c + s[i + 1] : '$';
      i++;
    } else if (c === '$') {
      if (open >= 0) out.push({ math: true, tex: buf });
      else if (buf !== '') out.push({ math: false, text: buf });
      buf = '';
      open = open >= 0 ? -1 : i;
    } else buf += c;
  }
  if (open >= 0) throw new MathError(`$ が閉じていません(${open + 1} 文字目)`);
  if (buf !== '') out.push({ math: false, text: buf });
  return out;
}

/** 本文の `$…$` をすべて読み、最初の理由を返す(なければ null) */
export function mathError(text: string): string | null {
  try {
    for (const seg of splitMath(text)) if (seg.math) parseMath(seg.tex);
    return null;
  } catch (e) {
    if (e instanceof MathError) return e.message;
    throw e;
  }
}
