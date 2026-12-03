// 高さの図の配置(T148、純粋)。電圧を「床(GND)からの高さ」の階段で見せる。
import { PART_NAME, placePart } from './levelsParts';
import type { PlacedPart } from './levelsParts';
import type { LevelsFigure } from './types';

export const LEVELS_W = 320;
export const LEVELS_H = 220;
const MARGIN_X = 16;
const FLOOR_FROM_BOTTOM = 36;
const TOP_MARGIN = 40;
const TREAD_RATIO = 0.7;
/** steps の文字を折る幅(全角の文字数)。 */
const WRAP_EM = 8;
const STEP_FONT = 12;
const GAP = 6; // 点線と文字の間
export const LINE_H = 14;
const VALUE_CLEAR = 28; // 段の線から、値の文字の上端までの高さ
const LABEL_DROP = 17; // 段の線から、名前の文字の基準線までの距離

export interface LevelStep {
  x0: number; // 踏み面の左右
  x1: number;
  cx: number; // 列の真ん中
  y: number;
  labelY: number; // 名前の文字の基準線(床に近い段は、床の線にかからないよう床の下へ)
  label: string;
  value: string; // 「9 V」「?」
  hidden: boolean;
  fraction: number; // v ÷ 最大(0〜1)
}
export interface LevelLink {
  x: number; // 隣の段の間の縦の点線(列の境目)
  fromX: number; // 左の段の踏み面の右端
  toX: number; // 右の段の踏み面の左端
  y1: number;
  y2: number;
  arrow: 'down' | 'up' | 'flat';
  lines: string[]; // 空なら文字なし
  textX: number; // 文字の置き場所(下がる = 線の右、上がる = 線の左、同じ高さ = 段の下の真ん中)
  textY: number; // 文字ブロックの真ん中の y
  anchor: 'start' | 'middle' | 'end';
  part?: PlacedPart; // 縦の線の真ん中の素子(あるとき、つなぐ線は導線の実線)
}
export interface LevelsLayout {
  width: number;
  height: number;
  floorY: number;
  steps: LevelStep[];
  links: LevelLink[];
}

export function formatLevel(v: number): string {
  return `${Number(v.toFixed(1))} V`;
}

function emWidth(ch: string): number {
  return /[ -~]/.test(ch) ? 0.55 : 1;
}

/** 折らないかたまり: 数と単位(「2.1 V」「10 kΩ」「60%」)、英字の語(「LED」「OUT」)、空白、ほかは 1 文字ずつ。 */
const WRAP_TOKEN = /\d[\d.]*(?: ?(?:[kMmµ]?[ΩVAF]|%|Hz|s)(?![A-Za-z]))?|[A-Za-z]+| |./gsu;

/** 全角 8 文字ぶんを超えたら折る。数と単位・英字の語の途中では折らない。 */
export function wrapEm(text: string, cap = WRAP_EM): string[] {
  const lines: string[] = [];
  let cur = '';
  let w = 0;
  for (const tok of text.match(WRAP_TOKEN) ?? []) {
    const tw = [...tok].reduce((a, ch) => a + emWidth(ch), 0);
    if (w + tw > cap && cur.trim() !== '') {
      lines.push(cur.trimEnd());
      cur = '';
      w = 0;
      if (tok === ' ') continue;
    }
    cur += tok;
    w += tw;
  }
  if (cur.trim() !== '') lines.push(cur.trimEnd());
  return lines;
}

export function levelsLayout(fig: LevelsFigure): LevelsLayout {
  const n = fig.points.length;
  const floorY = LEVELS_H - FLOOR_FROM_BOTTOM;
  const span = floorY - TOP_MARGIN;
  const colW = (LEVELS_W - MARGIN_X * 2) / Math.max(1, n);
  const max = Math.max(0, ...fig.points.map((p) => p.v));
  const steps: LevelStep[] = fig.points.map((p, i) => {
    const fraction = max > 0 ? Math.min(1, Math.max(0, p.v / max)) : 0;
    const cx = MARGIN_X + colW * (i + 0.5);
    const y = floorY - fraction * span;
    return {
      x0: cx - (colW * TREAD_RATIO) / 2,
      x1: cx + (colW * TREAD_RATIO) / 2,
      cx,
      y,
      // 名前の文字(段の下 7〜20 px)が床の線をまたぐほど床に近い段は、床の下へ(GND の段と同じ)
      labelY: floorY - y <= LABEL_DROP + 5 ? floorY + LABEL_DROP : y + LABEL_DROP,
      label: p.label,
      value: p.hide ? '?' : formatLevel(p.v),
      hidden: p.hide === true,
      fraction,
    };
  });
  const links: LevelLink[] = [];
  for (let i = 0; i + 1 < steps.length; i++) {
    const a = steps[i];
    const b = steps[i + 1];
    if (!a || !b) continue;
    const text = fig.steps?.[i] ?? '';
    const x = MARGIN_X + colW * (i + 1);
    const arrow = b.y > a.y + 0.5 ? 'down' : b.y < a.y - 0.5 ? 'up' : 'flat';
    // 素子の記号があれば、文字はその幅のぶん外へずらす
    const kind = fig.parts?.[i] ?? '';
    const part = kind !== '' && arrow !== 'flat' ? placePart(kind, x, a.y, b.y) : null;
    const shift = part ? (arrow === 'down' ? part.right : part.left) : 0;
    // 置き場所の空きに合わせて折る(全角 3 文字以上)。空きに収まるうちは折らない
    const room = arrow === 'up' ? x - GAP - 4 - shift : arrow === 'flat' ? 2 * Math.min(x - 4, LEVELS_W - 4 - x) : LEVELS_W - 4 - x - GAP - shift;
    const lines = text === '' ? [] : wrapEm(text, Math.max(3, Math.floor(room / STEP_FONT)));
    const h = lines.length * LINE_H;
    // 下がる・上がるは、低い方の段の値の文字(段の上 28 px まで)にぶつからない高さへ。同じ高さのときは段の値の上
    const textY = arrow === 'flat' ? a.y - VALUE_CLEAR - h / 2 : Math.min((a.y + b.y) / 2, Math.max(a.y, b.y) - VALUE_CLEAR - h / 2);
    links.push({
      x,
      textX: arrow === 'down' ? x + GAP + shift : arrow === 'up' ? x - GAP - shift : x,
      textY,
      anchor: arrow === 'down' ? 'start' : arrow === 'up' ? 'end' : 'middle',
      fromX: a.x1,
      toX: b.x0,
      y1: a.y,
      y2: b.y,
      arrow,
      lines,
      ...(part ? { part } : {}),
    });
  }
  return { width: LEVELS_W, height: LEVELS_H, floorY, steps, links };
}

/** 読み上げ用の文。「高さの図: + 9 V、抵抗、真ん中 6 V、GND 0 V」(素子は段の間) */
export function levelsLabel(fig: LevelsFigure): string {
  const items: string[] = [];
  fig.points.forEach((p, i) => {
    items.push(`${p.label} ${p.hide ? '?' : formatLevel(p.v)}`);
    const part = fig.parts?.[i];
    if (part) items.push(PART_NAME[part]);
  });
  return `高さの図: ${items.join('、')}`;
}
