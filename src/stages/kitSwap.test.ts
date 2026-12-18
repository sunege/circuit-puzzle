// 部品セットの面の「別の値に替えたら合格しない」(T259・T264)。想定解の値のある固定でない部品を、部品セットの
// 同じ種類の別の値(values)に 1 つ替えた盤は、どれも合格しない。例外は面 id → 「部品 id:品物のキー」の一覧に書く。
import { describe, expect, it } from 'vitest';
import { itemKey } from '../board/items';
import { setPartValue, withFixedParts } from '../board/model';
import { evaluateBoard } from './evaluate';
import { allStages } from './index';
import { kitTypeValues } from './kit';

/** 合格してしまう置き換えの例外(面 id → `部品 id:品物のキー`)。id 10 の p6 は 1000 µF を 2 個並べる、より強い平滑の別解。 */
const KIT_SWAP_EXCEPTIONS: Record<number, string[]> = {
  10: ['p6:capacitor:0.001'],
  23: ['p1:resistor:1000', 'p3:resistor:10000', 'p3:resistor:100000'], // 飽和すれば同じ方形波(スイッチとして使う面の別解。ベース 100 kΩ は電流不足で不合格)
  54: ['p7:resistor:4700'], // 2 段目のエミッタの下の抵抗はコンデンサで交流を素通りさせるので、4.7 kΩ でも倍率は変わらない(筋の通った別解)
  // 論理の面は出力を 0 / 1 の高さで判定するので、飽和すればベース・コレクタの抵抗は広く選べる(筋の通った別解)
  62: ['p1:resistor:1000', 'p3:resistor:10000'],
  63: ['p3:resistor:10000'],
  64: ['p1:resistor:10000', 'p2:resistor:1000', 'p3:resistor:1000'],
  // ラジオの面は判定の幅が広く(許容 0.25)、響きの面は櫛を 4 本重ねるので 1 本の戻す量の差が目立たない(想定解の中の値どうしの入れ替え)
  90: ['p2:resistor:1000', 'p2:resistor:4700', 'p3:resistor:2000', 'p3:resistor:4700', 'p4:resistor:1000', 'p4:resistor:2000'],
  91: ['p6:resistor:1000', 'p6:resistor:10000'],
  111: ['p6:resistor:10000', 'p9:resistor:4700', 'p9:resistor:10000'],
  127: ['p3:resistor:47000'], // 戻しの抵抗は 47 kΩ でも飽和して同じ時間になる(筋の通った別解)
  120: ['p3:resistor:4700'], // ボスの積分の抵抗は 4.7 kΩ でも 5 V に保てる(筋の通った別解)
  57: ['p3:resistor:100', 'p3:resistor:1000'], // 出力を取らない側のコレクタの抵抗は OUT の波形にほとんど効かない(筋の通った別解)
};

describe('部品セットの面: 想定解の値を別の値に替えると合格しない', () => {
  // 箱の面(blackBox)は答えを選ぶ面で、想定解は測るための回路(波形で合否を決めない)ので除く。
  for (const stage of allStages().filter((s) => s.kit && !s.blackBox)) {
    it(`面 id ${stage.id}: ${stage.title}`, () => {
      const kit = stage.kit ?? {};
      const passing: string[] = [];
      let tried = 0;
      for (const part of stage.reference.parts) {
        if (part.fixed || part.value === undefined) continue;
        for (const value of kitTypeValues(kit, part.type)) {
          if (value === part.value) continue;
          const board = withFixedParts(stage.fixedParts, setPartValue(stage.reference, part.id, value), stage.fixedWires);
          const ev = evaluateBoard(stage, board);
          tried++;
          if (ev.judge?.passed !== false) passing.push(`${part.id}:${itemKey(part.type, value)}`);
        }
      }
      const allowed = KIT_SWAP_EXCEPTIONS[stage.id] ?? [];
      expect(passing.filter((k) => !allowed.includes(k)), `面 id ${stage.id}(試した ${tried} 通り)`).toEqual([]);
    }, 120_000); // 響きの面は替える組が多く既定の 5 秒を超える
  }
});
