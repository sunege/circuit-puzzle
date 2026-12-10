// 鍵盤のパネルの純粋なモデル(T285): 鍵の並び・パソコンのキー・オクターブ・つまみの並び・知らせの文・小さな波形の点。DOM に触れない。
import { formatValue } from '../board/items';
import type { BoardState, PartType, PlacedPart } from '../board/model';

// ---- 鍵の並び ----

export interface KeyCell {
  midi: number;
  black: boolean;
  /** 左端の位置(白鍵 1 本の幅 = 1) */
  x: number;
  /** 幅(白鍵 = 1、黒鍵 = BLACK_KEY_W) */
  w: number;
}

export const BLACK_KEY_W = 0.6;
/** ドからの半音の数で、黒鍵になるもの */
const BLACK_PITCH_CLASSES: ReadonlySet<number> = new Set([1, 3, 6, 8, 10]);

/** lowMidi から count 鍵ぶんの並び。白鍵は等間隔、黒鍵は前の白鍵との境目をまたぐ */
export function keyLayout(lowMidi: number, count: number): KeyCell[] {
  const cells: KeyCell[] = [];
  let whites = 0;
  for (let i = 0; i < count; i++) {
    const midi = lowMidi + i;
    if (BLACK_PITCH_CLASSES.has(((midi % 12) + 12) % 12)) {
      cells.push({ midi, black: true, x: whites - BLACK_KEY_W / 2, w: BLACK_KEY_W });
    } else {
      cells.push({ midi, black: false, x: whites, w: 1 });
      whites++;
    }
  }
  return cells;
}

/** 白鍵の数(並びの全幅) */
export const whiteCount = (cells: readonly KeyCell[]): number => cells.filter((c) => !c.black).length;

/** 白鍵に付ける音名。ドだけ「C4」(MIDI 60 = C4) */
export const keyLabel = (midi: number): string => (midi % 12 === 0 ? `C${midi / 12 - 1}` : '');

// ---- 範囲・オクターブ ----

/** いちばん下の鍵の範囲(C2〜C5) */
export const LOW_MIN = 36;
export const LOW_MAX = 72;
/** 狭い画面(13 鍵)・広い画面(25 鍵)の鍵の数と、初めのいちばん下の鍵(C4・C3) */
export const NARROW_KEYS = { count: 13, low: 60 } as const;
export const WIDE_KEYS = { count: 25, low: 48 } as const;
/** 狭い画面の条件(CSS と同じ文字列) */
export const NARROW_QUERY = '(max-width: 559px)';

/** オクターブをずらしたいちばん下の鍵(C2〜C5 で止まる) */
export const shiftLow = (low: number, octaves: number): number => Math.min(LOW_MAX, Math.max(LOW_MIN, low + 12 * octaves));

// ---- ホールド ----

/** ホールド中に鍵 midi を押したあとの、押さえている鍵。同じ鍵なら離す(null)、違えばその鍵へ移る(単音) */
export const holdToggle = (held: number | null, midi: number): number | null => (held === midi ? null : midi);

// ---- パソコンのキー ----

const KEY_OFFSETS: Readonly<Record<string, number>> = {
  KeyA: 0, KeyW: 1, KeyS: 2, KeyE: 3, KeyD: 4, KeyF: 5, KeyT: 6, KeyG: 7, KeyY: 8, KeyH: 9, KeyU: 10, KeyJ: 11, KeyK: 12,
};

/** パソコンのキー(`KeyboardEvent.code`)→ いちばん下のドからの半音の数。鍵でなければ null */
export const keyToOffset = (code: string): number | null => KEY_OFFSETS[code] ?? null;

/** Z・X のオクターブ操作(−1・+1)。それ以外は null */
export const keyToOctave = (code: string): -1 | 1 | null => (code === 'KeyZ' ? -1 : code === 'KeyX' ? 1 : null);

// ---- つまみ ----

export interface Knob {
  id: string;
  type: PartType;
  /** 「つまみ 1(10 kΩ)」 */
  label: string;
  /** 0〜1 */
  setting: number;
}

const isKnobPart = (p: PlacedPart): boolean => (p.type === 'pot' || p.type === 'varcap') && !p.fixed;

/** 盤の可変抵抗・可変コンデンサを、上から下・左から右の順に並べる */
export function knobsOf(board: BoardState): Knob[] {
  const parts = board.parts.filter(isKnobPart).sort((a, b) => a.y - b.y || a.x - b.x);
  return parts.map((p, i) => ({ id: p.id, type: p.type, label: `つまみ ${i + 1}(${formatValue(p.type, p.value)})`, setting: p.setting ?? 0.5 }));
}

/** 盤の鍵盤(1 個まで) */
export const keyboardOf = (board: BoardState): PlacedPart | null => board.parts.find((p) => p.type === 'keyboard') ?? null;

// ---- 知らせ ----

/** 1 秒にこの回数以上途切れたら「追いつかない」 */
export const UNDERRUN_SLOW_PER_S = 3;
/** 「追いつかない」を出したあと、消すまで待つ時間 [ms] */
export const UNDERRUN_HOLD_MS = 4000;

export const NOTICE_NO_TAP = 'スピーカーか測定点 1 を置くと鳴ります';
export const NOTICE_INVALID = '盤に誤りがあるので鳴らせません(⏚ やショートを確かめてください)';
export const NOTICE_SLOW = '計算が追いつかず音が途切れています(部品を減らすと直ります)';
export const TIP_PC_KEYS = 'パソコンなら A〜K のキーでも弾けます';

/** 知らせの文。音にする所がない・盤に誤り > 追いつかない > なし */
export function liveNotice(state: { tap: 'ok' | 'noTap' | 'invalid'; slow: boolean }): string | null {
  if (state.tap === 'noTap') return NOTICE_NO_TAP;
  if (state.tap === 'invalid') return NOTICE_INVALID;
  return state.slow ? NOTICE_SLOW : null;
}

export interface UnderrunMeter {
  /** 累計(Worker の数え方)と今の時刻 [ms] を渡し、直近 1 秒の途切れた回数を返す。累計が減ったら(作り直し)数え直す */
  push(total: number, nowMs: number): number;
}

export function createUnderrunMeter(): UnderrunMeter {
  let last = 0;
  const times: number[] = [];
  return {
    push(total, nowMs) {
      if (total < last) {
        last = 0;
        times.length = 0;
      }
      for (let i = last; i < total; i++) times.push(nowMs);
      last = total;
      while (times.length > 0 && (times[0] ?? 0) <= nowMs - 1000) times.shift();
      return times.length;
    },
  };
}

// ---- 小さな波形 ----

export const SCOPE_W = 160;
export const SCOPE_H = 48;

/** 直近の出力(±1)を polyline の points にする。空なら中央の横線 */
export function scopePoints(scope: ArrayLike<number>, width = SCOPE_W, height = SCOPE_H): string {
  const n = scope.length;
  const mid = height / 2;
  if (n < 2) return `0,${mid} ${width},${mid}`;
  const amp = mid - 2;
  const pts: string[] = [];
  for (let i = 0; i < n; i++) {
    const v = Math.max(-1, Math.min(1, scope[i] ?? 0));
    pts.push(`${((i / (n - 1)) * width).toFixed(1)},${(mid - v * amp).toFixed(1)}`);
  }
  return pts.join(' ');
}
