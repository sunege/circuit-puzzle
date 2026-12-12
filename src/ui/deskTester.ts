// テスターで、ほかの飾り・キットを測る隠し要素(T303、純粋)。測るモードの出入りと、相手の今の様子に合わせた読み。
// 読むだけで相手の状態は変えない。表は spec/3.62-desk-play.md の「隠し要素 1」。
import { IRON_TEMPS, chaining, ironLevel, mugHot, plantStage, plantWilted, tubePhase } from './deskPlay';
import type { DeskPlay, DeskProgress } from './deskPlay';

export const TESTER_ID = 'desk-tester';

/** 液晶の大きな数字と一言(一言がないときは空文字)。 */
export interface Reading {
  value: string;
  note: string;
}

type Read = (p: DeskPlay, now: number, prog: DeskProgress) => Reading;

const fixed = (value: string, note: string): Read => () => ({ value, note });

const READINGS: Record<string, Read> = {
  'desk-mug': (p, now) => {
    if (p.mug.left === 0) return { value: '0 mL', note: 'おかわりを' };
    return mugHot(p, now) ? { value: '62.4 ℃', note: '飲みごろ' } : { value: '24.8 ℃', note: '冷めています' };
  },
  'desk-plant': (p, now, prog) => {
    if (plantWilted(p, now)) return { value: 'OL', note: '水のやりすぎ' };
    return plantStage(prog.cleared, prog.total) === 4 ? { value: '1.0 MΩ', note: '元気いっぱい' } : { value: '2.2 MΩ', note: '…生きてる' };
  },
  'desk-iron': (p, now) => {
    const level = ironLevel(p, now);
    return { value: `${IRON_TEMPS[level] ?? IRON_TEMPS[0]} ℃`, note: level === 0 ? '' : 'さわらないで' };
  },
  'desk-breadboard': (p) => ({ value: `LED ${p.board.leds} 本`, note: `${p.board.leds * 20} mA` }),
  'desk-tube': (p, now) =>
    tubePhase(p, now) === 'lit' ? { value: '250 V', note: '高圧注意' } : { value: '0 V', note: 'まだ温まっていません' },
  'desk-scope': fixed('1.000 kHz', '校正信号です'),
  'desk-trophy': fixed('24 K', '本物です'),
  'desk-synth': fixed('440.0 Hz', 'ラの音'),
  'desk-tracer': fixed('???', '測る道具どうしで にらみ合い'),
  'desk-pen': fixed('∞', 'インクはなくなりません'),
};

/** 相手(飾り・キットの id)の今の読み。テスター自身や知らない id は null。 */
export function testerReading(p: DeskPlay, targetId: string, now: number, prog: DeskProgress): Reading | null {
  return READINGS[targetId]?.(p, now, prog) ?? null;
}

export type TesterResult =
  /** 測るモードに入った。 */
  | { kind: 'on' }
  /** テスターをもう一度押した(モードを抜ける)。 */
  | { kind: 'self' }
  /** 読みを出してモードを抜けた。 */
  | { kind: 'read'; reading: Reading };

/**
 * 机のボタンを押したとき、テスターの話かを決める。null ならふつうの押下(呼び出し側がそのまま扱う)。
 * 測るモードでは何を押しても 1 回で抜ける。連鎖の途中はモードに入れない。
 */
export function pressTester(p: DeskPlay, targetId: string, now: number, prog: DeskProgress): TesterResult | null {
  if (p.tester.measuring) {
    p.tester.measuring = false;
    if (targetId === TESTER_ID) return { kind: 'self' };
    const reading = testerReading(p, targetId, now, prog);
    return reading ? { kind: 'read', reading } : null;
  }
  if (targetId !== TESTER_ID || chaining(p, now)) return null;
  p.tester.measuring = true;
  return { kind: 'on' };
}

/** 外を押す・Esc・× でモードを抜ける。 */
export function cancelMeasuring(p: DeskPlay): void {
  p.tester.measuring = false;
}
