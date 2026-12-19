# T338: 論理ゲートを、長く待っているものから切り替える

## 目的
ラッチを 2 つつないだ回路(id 133「2 回で 1 回」、実験室で組むフリップフロップ)が、部品を置いた順によらず正しく動くようにする。仕様は `docs/spec/3.70-more-stages.md` の「ゲートの切り替えの順」。

## 読むもの
- `docs/spec/3.70-more-stages.md` の「ゲートの切り替えの順」の節だけ
- `docs/arch/sim.md` の「状態を持つ素子の反復」
- `src/sim/devices.ts` の `StatefulModel`・`DeviceEntry`・`DeviceBank`、`src/sim/gate.ts` の `gateModel`

## 作るもの
- `src/sim/devices.ts`(いま 390 行。**400 行を超えないようにする**):
  - `StatefulModel` に省ける `oldestFirst?: true`(`'one'` のとき、同じ優先度なら長く矛盾している素子から切り替える)
  - `DeviceEntry` に `waiting: number`(続けて矛盾している反復の数)。`beginStep` で 0 にし、`propose` で `next` の結果が今の状態と同じなら 0、違えば +1
  - `rank` は `priority` があればその値、なければ `oldestFirst` のとき `-waiting`、どちらもなければ 0(同じなら今までどおり並び順)
- `src/sim/gate.ts`: `gateModel` に `oldestFirst: true`。モデルの上の説明の文に、切り替える順を足す
- テスト `src/sim/gateOrder.test.ts`(下のとおり。管理者が、直す前は「最後」の 1 件が落ち、直した後は 2 件とも通ることを確かめた):

```ts
// 論理ゲートの切り替えの順(T338): 長く待っているゲートから切り替えるので、フリップフロップが部品の並びによらず動く。
import { describe, expect, it } from 'vitest';
import { simulate } from './transient';
import type { ElementSpec } from './types';

const nand = (id: string, a: number, b: number, out: number): ElementSpec => ({ kind: 'gate', id, op: 'nand', inputs: [a, b], out });
/** D ラッチ(NAND 4 個)。節点 s・r は中の点 */
const latch = (id: string, d: number, g: number, s: number, r: number, q: number, qb: number): ElementSpec[] => [
  nand(`${id}1`, d, g, s), nand(`${id}2`, s, g, r), nand(`${id}3`, s, qb, q), nand(`${id}4`, r, q, qb),
];
// 節点: 1 = CK、2 = CK の反対、3〜6 = 左のラッチ(Q は 5)、7〜10 = 右のラッチ(Q は 9・反対は 10)
const divider = (g1: number, g2: number, inverterFirst: boolean): ElementSpec[] => {
  const inv = nand('inv', 1, 1, 2);
  const latches = [...latch('m', 10, g1, 3, 4, 5, 6), ...latch('s', 5, g2, 7, 8, 9, 10)];
  return [{ kind: 'acSource', id: 'ck', pos: 1, neg: 0, amplitude: 2.5, offset: 2.5, hz: 4, wave: 'square' }, ...(inverterFirst ? [inv, ...latches] : [...latches, inv])];
};
/** CK の半周期(0.125 s)ごとの真ん中で読んだ Q */
const read = (elements: ElementSpec[]): string => {
  const r = simulate({ nodeCount: 11, elements }, { duration: 2 });
  expect(r.warnings).toEqual([]);
  return Array.from({ length: 16 }, (_, k) => (r.voltages[9][Math.round((k + 0.5) * 125)] > 2.5 ? 1 : 0)).join('');
};

describe('論理ゲートの切り替えの順', () => {
  for (const inverterFirst of [true, false]) {
    const where = inverterFirst ? '先頭' : '最後';
    it(`分周: 反転のゲートが${where}でも、Q は CK の 2 倍の周期`, () => {
      // 左を CK・右を反対で開けると CK が下がるとき、逆なら上がるときに入れかわる
      expect(read(divider(1, 2, inverterFirst))).toMatch(/^(1001|0110)(1001|0110){3}$/);
      expect(read(divider(2, 1, inverterFirst))).toMatch(/^(1100|0011)(1100|0011){3}$/);
    });
  }
});
```

- `docs/arch/sim.md`: `StatefulModel` の一覧に `oldestFirst` を、論理ゲートの行に順番の決まりを足す

## 受け入れ基準
- [ ] `npm run check` が通る(前からあるテストの期待値は 1 つも変えない。試作では全部そのまま通った)
- [ ] `targetBaseline.json` を書き換えていない
- [ ] 触ったファイルが 400 行以下

## 対象外
- ほかの素子の切り替えの順、ゲートに本当の遅れを入れること、NOT を輪につないだ発振(今までどおり収束の警告)
- 面の登録(T340)

## 実装メモ
- `StatefulModel.oldestFirst`・`DeviceEntry.waiting` を足し、`gateModel` に `oldestFirst: true`。`rank` は priority → `-waiting` → 0 の順。devices.ts は 399 行(400 行の上限ぎりぎり。次に足すなら分ける)。
- `src/sim/gateOrder.test.ts` は指定どおり。`npm run check` は前からあるテストの期待値を変えずに全部通った(312 ファイル・3327 件)。`targetBaseline.json` は触っていない。
