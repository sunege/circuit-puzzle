// お絵かきペンの部品カード(T297)。
import type { PartCard } from './partCards';

export const PEN_CARD: PartCard = {
  lead: '描いた絵を X・Y の電圧で出す。− は GND。',
  points: [
    '設定で絵を描く(方眼の点をつなぐ一筆書き。1 マス = 1 V)と、絵をなぞる周の数を選ぶ。',
    'X と Y に回路をつなぎ、OUT1 を X・OUT2 を Y の測定点にして XY 表示で見ると、回路が信号にすることが絵の変わり方で見える。',
  ],
};
