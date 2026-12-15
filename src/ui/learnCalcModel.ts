// 「学ぶ」の数値カードの電卓(ゲート 71)の入力と計算。DOM に触れない。式の計算は learn/expr.ts を使う。
import { evalExpr, parseExpr } from '../learn/expr';

export type CalcOp = '+' | '-' | '*' | '/';
export type CalcKey =
  | '0' | '1' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9' | '.' | CalcOp | '(' | ')'
  | 'sq' | 'sqrt' | 'inv' | 'pi' | 'e' | 'exp' // exp は ×10ⁿ
  | 'back' | 'clear' | '=';

type Token =
  | { kind: 'num'; text: string; exp: string | null } // exp は ×10 の指数の文字('' と '-' は書きかけ。null なら無し)
  | { kind: 'const'; name: 'pi' | 'e' }
  | { kind: 'ans'; value: number } // 前の計算の結果(丸めない値)
  | { kind: 'op'; op: CalcOp }
  | { kind: 'open'; root: boolean } // root なら √(
  | { kind: 'close' }
  | { kind: 'post'; post: 'sq' | 'inv' };

export interface CalcState {
  tokens: readonly Token[];
  /** = を押したあとの結果。式を打っている間は null */
  result: number | null;
  error: string | null;
}

export const EMPTY_CALC: CalcState = { tokens: [], result: null, error: null };

const MAX_DIGITS = 12;
const MAX_EXP_DIGITS = 2;
const MUL: Token = { kind: 'op', op: '*' };

/** ここで値が終わっているか(次に演算子・x²・「)」を置ける) */
function endsValue(t: Token | undefined): boolean {
  if (!t || t.kind === 'op' || t.kind === 'open') return false;
  return t.kind !== 'num' || (t.exp !== '' && t.exp !== '-');
}

function unfinishedExp(t: Token | undefined): boolean {
  return t?.kind === 'num' && (t.exp === '' || t.exp === '-');
}

function openCount(tokens: readonly Token[]): number {
  return tokens.reduce((n, t) => n + (t.kind === 'open' ? 1 : t.kind === 'close' ? -1 : 0), 0);
}

/** 値を足す。前が値で終わっていれば × をはさむ(2π は「2 × π」と見せる) */
function pushValue(tokens: readonly Token[], ...add: Token[]): readonly Token[] {
  if (unfinishedExp(tokens.at(-1))) return tokens;
  return endsValue(tokens.at(-1)) ? [...tokens, MUL, ...add] : [...tokens, ...add];
}

function typeDigit(tokens: readonly Token[], key: string): readonly Token[] {
  const last = tokens.at(-1);
  if (last?.kind !== 'num') return pushValue(tokens, { kind: 'num', text: key === '.' ? '0.' : key, exp: null });
  const replace = (t: Token): readonly Token[] => [...tokens.slice(0, -1), t];
  if (last.exp !== null) {
    if (key === '.' || last.exp.replace('-', '').length >= MAX_EXP_DIGITS) return tokens;
    return replace({ ...last, exp: last.exp + key });
  }
  if (key === '.') return last.text.includes('.') ? tokens : replace({ ...last, text: `${last.text}.` });
  if (last.text === '0') return replace({ ...last, text: key });
  return last.text.replace('.', '').length >= MAX_DIGITS ? tokens : replace({ ...last, text: last.text + key });
}

function typeOp(tokens: readonly Token[], op: CalcOp): readonly Token[] {
  const last = tokens.at(-1);
  if (last?.kind === 'num' && unfinishedExp(last)) {
    // 指数の符号
    return op === '-' ? [...tokens.slice(0, -1), { ...last, exp: last.exp === '-' ? '' : '-' }] : tokens;
  }
  if (endsValue(last)) return [...tokens, { kind: 'op', op }];
  // 負の数: 頭・「(」のあと・× ÷ のあと
  if (op === '-' && (!last || last.kind === 'open' || (last.kind === 'op' && (last.op === '*' || last.op === '/')))) {
    return [...tokens, { kind: 'op', op }];
  }
  // 演算子の打ち直し
  let n = tokens.length;
  while (n > 0 && tokens[n - 1]?.kind === 'op') n--;
  const base = tokens.slice(0, n);
  return endsValue(base.at(-1)) ? [...base, { kind: 'op', op }] : tokens;
}

function typeExp(tokens: readonly Token[]): readonly Token[] {
  const last = tokens.at(-1);
  if (last?.kind === 'num') return last.exp === null ? [...tokens.slice(0, -1), { ...last, exp: '' }] : tokens;
  return pushValue(tokens, { kind: 'num', text: '1', exp: '' });
}

function typeBack(tokens: readonly Token[]): readonly Token[] {
  const last = tokens.at(-1);
  const rest = tokens.slice(0, -1);
  if (last?.kind !== 'num') return rest;
  if (last.exp !== null) return [...rest, { ...last, exp: last.exp === '' ? null : last.exp.slice(0, -1) }];
  return last.text.length > 1 ? [...rest, { ...last, text: last.text.slice(0, -1) }] : rest;
}

/** expr.ts の式にする。x² と 1/x は直前の値だけに掛かる。閉じていない「(」は終わりで閉じる */
function toSource(tokens: readonly Token[]): string {
  const stack: { root: boolean; parts: string[] }[] = [{ root: false, parts: [] }];
  const top = (): string[] => stack[stack.length - 1]!.parts;
  const close = (): void => {
    const g = stack.pop()!;
    top().push(`${g.root ? 'sqrt' : ''}(${g.parts.join('')})`);
  };
  for (const t of tokens) {
    if (t.kind === 'num') top().push(t.exp === null ? t.text : `${t.text}e${t.exp}`);
    else if (t.kind === 'const') top().push(t.name);
    else if (t.kind === 'ans') top().push(`(${t.value})`);
    else if (t.kind === 'op') top().push(t.op);
    else if (t.kind === 'open') stack.push({ root: t.root, parts: [] });
    else if (t.kind === 'close') close();
    else top().push(`(${top().pop() ?? ''}^${t.post === 'sq' ? '2' : '(-1)'})`);
  }
  while (stack.length > 1) close();
  return top().join('');
}

function evaluate(s: CalcState): CalcState {
  if (s.tokens.length === 0) return s;
  if (!endsValue(s.tokens.at(-1))) return { ...s, error: '式が途中です' };
  const v = evalExpr(parseExpr(toSource(s.tokens)), {});
  if (!Number.isFinite(v)) return { ...s, error: '計算できません(0 で割る・負の数の √ など)' };
  return { tokens: s.tokens, result: v === 0 ? 0 : v, error: null };
}

/** キーを 1 つ押したあとの状態 */
export function pressCalc(s: CalcState, key: CalcKey): CalcState {
  if (key === 'clear') return EMPTY_CALC;
  if (key === '=') return s.result === null ? evaluate(s) : s;
  let tokens = s.tokens;
  if (s.result !== null && key !== 'back') {
    // = のあと: 計算の続きなら結果から、値なら新しい式から始める。1 文字消すは式の打ち直し
    const ans: Token = { kind: 'ans', value: s.result };
    if (key === ')') return s;
    if (key === 'sqrt') return { tokens: [{ kind: 'open', root: true }, ans, { kind: 'close' }], result: null, error: null };
    const goOn = key === '+' || key === '-' || key === '*' || key === '/' || key === 'sq' || key === 'inv' || key === 'exp';
    tokens = goOn ? [ans] : [];
  }
  const next = (t: readonly Token[]): CalcState => ({ tokens: t, result: null, error: null });
  switch (key) {
    case '+':
    case '-':
    case '*':
    case '/':
      return next(typeOp(tokens, key));
    case '(':
    case 'sqrt':
      return next(pushValue(tokens, { kind: 'open', root: key === 'sqrt' }));
    case ')':
      return next(openCount(tokens) > 0 && endsValue(tokens.at(-1)) ? [...tokens, { kind: 'close' }] : tokens);
    case 'sq':
    case 'inv':
      return next(endsValue(tokens.at(-1)) ? [...tokens, { kind: 'post', post: key }] : tokens);
    case 'pi':
    case 'e':
      return next(pushValue(tokens, { kind: 'const', name: key }));
    case 'exp':
      return next(typeExp(tokens));
    case 'back':
      return next(typeBack(tokens));
    default:
      return next(typeDigit(tokens, key));
  }
}

// ---- 表示 ----

const SUP: Readonly<Record<string, string>> = { '-': '⁻', '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹' };
const sup = (s: string): string => [...s].map((c) => SUP[c] ?? c).join('');
const OP_TEXT: Readonly<Record<CalcOp, string>> = { '+': '+', '-': '−', '*': '×', '/': '÷' };

const trimZeros = (s: string): string => (s.includes('.') ? s.replace(/\.?0+$/, '') : s);

/** 結果の表示(有効数字 10 桁まで。とても大きい・小さい数は a×10ⁿ) */
export function formatCalc(v: number): string {
  if (v === 0) return '0';
  const [mant = '0', exp = '0'] = Math.abs(v).toExponential(9).split('e');
  const n = Number(exp);
  const body = n >= 10 || n < -4 ? `${trimZeros(mant)}×10${sup(String(n))}` : trimZeros(Math.abs(v).toFixed(9 - n));
  return (v < 0 ? '−' : '') + body;
}

/** 答えの欄へ入れる文字(有効数字 6 桁。指数を使わない) */
export function answerInput(v: number): string {
  if (v === 0) return '0';
  const n = Math.floor(Math.log10(Math.abs(v)));
  return trimZeros(Number(v.toPrecision(6)).toFixed(Math.min(100, Math.max(0, 5 - n))));
}

/** 打った式。演算子の前後は空ける(「100×10⁻⁶」は 1 つの数、「2 × 3」は掛け算) */
export function calcExprText(tokens: readonly Token[]): string {
  let out = '';
  tokens.forEach((t, i) => {
    if (t.kind === 'num') out += t.text + (t.exp === null ? '' : `×10${t.exp === '' || t.exp === '-' ? `${sup(t.exp)}ⁿ` : sup(t.exp)}`);
    else if (t.kind === 'const') out += t.name === 'pi' ? 'π' : 'e';
    else if (t.kind === 'ans') {
      const s = formatCalc(t.value);
      out += /[−×]/.test(s) ? `(${s})` : s;
    } else if (t.kind === 'op') out += endsValue(tokens[i - 1]) ? ` ${OP_TEXT[t.op]} ` : OP_TEXT[t.op];
    else if (t.kind === 'open') out += t.root ? '√(' : '(';
    else if (t.kind === 'close') out += ')';
    else out += t.post === 'sq' ? '²' : '⁻¹';
  });
  return out.trimEnd();
}
