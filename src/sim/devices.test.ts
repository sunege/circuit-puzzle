import { describe, expect, it } from 'vitest';
import { DeviceBank, MAX_DEVICE_ITERATIONS, diodeModel } from './devices';
import type { StatefulModel } from './devices';
import { simulate } from './transient';
import type { ElementSpec } from './types';

type DiodeSpec = Extract<ElementSpec, { kind: 'diode' }>;
const diode = (id: string, anode: number, cathode: number): ElementSpec => ({ kind: 'diode', id, anode, cathode });

describe('diodeModel', () => {
  const el = { kind: 'diode' as const, id: 'D', anode: 1, cathode: 0 };
  const volts = (v1: number) => (node: number) => (node === 1 ? v1 : 0);

  it('初期はオフで、いっせいに切り替える', () => {
    expect(diodeModel.initial).toBe('off');
    expect(diodeModel.flip).toBe('all');
  });

  it('オフ: 0.7 V を超えたらオン。オン: 電流が負(0.7 V 未満)ならオフ', () => {
    expect(diodeModel.next(el, 'off', volts(0.71), ['off'])).toBe('on');
    expect(diodeModel.next(el, 'off', volts(0.7), ['off'])).toBe('off');
    expect(diodeModel.next(el, 'on', volts(0.69), ['on'])).toBe('off');
    expect(diodeModel.next(el, 'on', volts(0.7), ['on'])).toBe('on');
  });
});

describe('DeviceBank', () => {
  it('状態を持つ素子だけを集め、初期状態から始める', () => {
    const bank = new DeviceBank([
      { kind: 'resistor', id: 'R', a: 1, b: 0, ohms: 1 },
      diode('D1', 1, 2),
      diode('D2', 2, 0),
    ]);
    expect(bank.size).toBe(2);
    expect(bank.states()).toEqual({ D1: 'off', D2: 'off' });
  });

  it("'all' のモデルは矛盾したものを全部いっせいに切り替える", () => {
    const bank = new DeviceBank([diode('D1', 1, 0), diode('D2', 2, 0), diode('D3', 3, 0)]);
    const v = (node: number) => [0, 1, 0, 2][node];
    const changes = bank.propose(v);
    expect(changes).toEqual([
      { index: 0, to: 'on' },
      { index: 2, to: 'on' },
    ]);
    bank.apply(changes);
    expect(bank.states()).toEqual({ D1: 'on', D2: 'off', D3: 'on' });
  });

  it("'one' のモデルは、優先度のいちばん小さい 1 個だけを切り替える", () => {
    // 試しのモデル: 電圧 > 0 なら 'on'、そうでなければ 'off'。オフへの切り替えを優先する
    const oneAtATime: StatefulModel<DiodeSpec, string> = {
      initial: 'off',
      flip: 'one',
      stamp() {},
      next: (el, _state, v) => (v(el.anode) > 0 ? 'on' : 'off'),
      priority: (_from, to) => (to === 'off' ? 0 : 1),
    };
    const bank = new DeviceBank([diode('D1', 1, 0), diode('D2', 2, 0), diode('D3', 3, 0)], { diode: oneAtATime });
    // D1・D3 がオンへ。並び順で先の D1 だけ
    expect(bank.propose((n) => [0, 1, 0, 1][n])).toEqual([{ index: 0, to: 'on' }]);
    bank.apply([{ index: 0, to: 'on' }, { index: 2, to: 'on' }]);
    // D1 はオフへ、D2 はオンへ → オフへの切り替えが先
    expect(bank.propose((n) => [0, 0, 1, 1][n])).toEqual([{ index: 0, to: 'off' }]);
  });

  it('next に、そのステップで通った状態の履歴を渡す(ステップの始めでリセット)', () => {
    const seen: string[][] = [];
    const flipFlop: StatefulModel<DiodeSpec, string> = {
      initial: 'a',
      flip: 'all',
      stamp() {},
      next: (_el, state, _v, history) => {
        seen.push([...history]);
        return state === 'a' ? 'b' : 'a';
      },
    };
    const bank = new DeviceBank([diode('D', 1, 0)], { diode: flipFlop });
    const v = () => 0;
    bank.beginStep();
    bank.apply(bank.propose(v));
    bank.apply(bank.propose(v));
    bank.propose(v);
    bank.beginStep();
    bank.propose(v);
    expect(seen).toEqual([['a'], ['a', 'b'], ['a', 'b', 'a'], ['a']]);
  });

  it('反復の上限: ふつうは 40、ゲートが多ければ 1 個あたり 3 回', () => {
    const gates = (n: number): ElementSpec[] => Array.from({ length: n }, (_, i) => ({ kind: 'gate', id: `g${i}`, op: 'not', inputs: [1], out: i + 2 }));
    expect(new DeviceBank([]).maxIterations).toBe(40);
    expect(new DeviceBank(gates(13)).maxIterations).toBe(40);
    expect(new DeviceBank(gates(72)).maxIterations).toBe(216);
  });

  it('MAX_DEVICE_ITERATIONS は 40', () => {
    expect(MAX_DEVICE_ITERATIONS).toBe(40);
  });
});

describe('simulate の時間刻み', () => {
  it('dt を細かくすると、RC の充電が式の値に近づく', () => {
    // 5 V(内部 0.1 Ω)→ 1 kΩ → C 1 mF。τ ≈ 1 s。t = 1 s の値を 5(1 − e⁻¹) と比べる
    const netlist = {
      nodeCount: 3,
      elements: [
        { kind: 'battery', id: 'B', pos: 1, neg: 0, volts: 5 },
        { kind: 'resistor', id: 'R', a: 1, b: 2, ohms: 1000 },
        { kind: 'capacitor', id: 'C', a: 2, b: 0, farads: 1e-3 },
      ] satisfies ElementSpec[],
    };
    const exact = 5 * (1 - Math.exp(-1 / 1.0001));
    const at1 = (dt: number): number => {
      const r = simulate(netlist, { duration: 1, dt });
      expect(r.times[r.times.length - 1]).toBeCloseTo(1, 9);
      return r.voltages[2][r.times.length - 1];
    };
    const coarse = Math.abs(at1(1e-3) - exact);
    const fine = Math.abs(at1(1e-4) - exact);
    expect(fine).toBeLessThan(coarse / 5);
  });
});
