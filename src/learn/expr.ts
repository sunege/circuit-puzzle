// 図の曲線・係数を書くための小さな式(T321。純粋)。表示の数式(math.ts)とは別。

export type Expr =
  | { kind: 'num'; value: number }
  | { kind: 'name'; name: string } // 変数・定数・params(変数 t は x にそろえる)
  | { kind: 'neg'; arg: Expr }
  | { kind: 'bin'; op: BinOp; left: Expr; right: Expr }
  | { kind: 'call'; fn: FuncName; arg: Expr };

type BinOp = '+' | '-' | '*' | '/' | '^';

const FUNCS = {
  sin: Math.sin,
  cos: Math.cos,
  tan: Math.tan,
  asin: Math.asin,
  acos: Math.acos,
  atan: Math.atan,
  exp: Math.exp,
  ln: Math.log,
  log10: Math.log10,
  sqrt: Math.sqrt,
  abs: Math.abs,
  sgn: Math.sign,
  floor: Math.floor,
} as const;
type FuncName = keyof typeof FUNCS;

const CONSTS: Readonly<Record<string, number>> = { pi: Math.PI, e: Math.E };

/** params に使えない名前(変数・定数・関数) */
export const RESERVED_NAMES: readonly string[] = ['x', 't', ...Object.keys(CONSTS), ...Object.keys(FUNCS)];

export class ExprError extends Error {}

interface Token {
  kind: 'num' | 'name' | 'op';
  text: string;
  at: number; // 何文字目か(1 から)
}

function tokens(src: string): Token[] {
  const out: Token[] = [];
  const re = /(\s+)|((?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?)|([A-Za-z][A-Za-z0-9_]*)|([+\-*/^()])/y;
  while (re.lastIndex < src.length) {
    const at = re.lastIndex + 1;
    const m = re.exec(src);
    if (!m) throw new ExprError(`${at} 文字目: 使えない文字「${String.fromCodePoint(src.codePointAt(at - 1) ?? 0)}」です`);
    if (m[2] !== undefined) out.push({ kind: 'num', text: m[2], at });
    else if (m[3] !== undefined) out.push({ kind: 'name', text: m[3], at });
    else if (m[4] !== undefined) out.push({ kind: 'op', text: m[4], at });
  }
  return out;
}

function isFunc(name: string): name is FuncName {
  return Object.hasOwn(FUNCS, name);
}

/** 読めなければ ExprError。優先順位は `+ -` < `* /` < 単項の `-` < `^`(右結合) */
export function parseExpr(src: string): Expr {
  const list = tokens(src);
  let i = 0;

  const fail = (msg: string, at = list[i]?.at ?? src.length + 1): never => {
    throw new ExprError(`${at} 文字目: ${msg}`);
  };
  const eat = (...ops: string[]): string | null => {
    const t = list[i];
    if (!t || t.kind !== 'op' || !ops.includes(t.text)) return null;
    i++;
    return t.text;
  };

  const sum = (): Expr => {
    let left = product();
    for (let op = eat('+', '-'); op !== null; op = eat('+', '-')) left = { kind: 'bin', op: op as BinOp, left, right: product() };
    return left;
  };
  const product = (): Expr => {
    let left = unary();
    for (let op = eat('*', '/'); op !== null; op = eat('*', '/')) left = { kind: 'bin', op: op as BinOp, left, right: unary() };
    return left;
  };
  const unary = (): Expr => (eat('-') !== null ? { kind: 'neg', arg: unary() } : power());
  const power = (): Expr => {
    const base = atom();
    // 指数は単項の - を持てる(2^-x)。unary が power を呼ぶので右結合になる
    return eat('^') !== null ? { kind: 'bin', op: '^', left: base, right: unary() } : base;
  };
  const group = (): Expr => {
    const e = sum();
    if (eat(')') === null) fail('「)」がありません');
    return e;
  };
  const atom = (): Expr => {
    const t = list[i];
    if (!t) return fail('式が途中で終わっています');
    if (t.kind === 'num') {
      i++;
      return { kind: 'num', value: Number(t.text) };
    }
    if (t.kind === 'name') {
      i++;
      if (isFunc(t.text)) {
        if (eat('(') === null) fail(`関数は ${t.text}( … ) と書きます`);
        return { kind: 'call', fn: t.text, arg: group() };
      }
      if (list[i]?.text === '(') fail(`関数「${t.text}」はありません`, t.at);
      return { kind: 'name', name: t.text === 't' ? 'x' : t.text };
    }
    if (eat('(') !== null) return group();
    return fail(`ここに「${t.text}」は書けません`);
  };

  if (list.length === 0) throw new ExprError('1 文字目: 式が空です');
  const out = sum();
  const rest = list[i];
  if (rest) fail(rest.kind === 'op' && rest.text !== '(' ? `「${rest.text}」が余っています` : '掛け算は * で書きます');
  return out;
}

/** 変数(x・t)は env の x。計算できない点は NaN か ±Infinity のまま */
export function evalExpr(e: Expr, env: Record<string, number>): number {
  switch (e.kind) {
    case 'num':
      return e.value;
    case 'name':
      if (Object.hasOwn(CONSTS, e.name)) return CONSTS[e.name]!;
      return Object.hasOwn(env, e.name) ? env[e.name]! : Number.NaN;
    case 'neg':
      return -evalExpr(e.arg, env);
    case 'call':
      return FUNCS[e.fn](evalExpr(e.arg, env));
    case 'bin': {
      const a = evalExpr(e.left, env);
      const b = evalExpr(e.right, env);
      if (e.op === '+') return a + b;
      if (e.op === '-') return a - b;
      if (e.op === '*') return a * b;
      if (e.op === '/') return a / b;
      return a ** b;
    }
  }
}

/** 式が使う変数・params の名前(定数・関数名は含めない。t は x になる) */
export function exprNames(e: Expr): string[] {
  const names = new Set<string>();
  const walk = (n: Expr): void => {
    if (n.kind === 'name') {
      if (!Object.hasOwn(CONSTS, n.name)) names.add(n.name);
    } else if (n.kind === 'neg' || n.kind === 'call') walk(n.arg);
    else if (n.kind === 'bin') {
      walk(n.left);
      walk(n.right);
    }
  };
  walk(e);
  return [...names];
}
