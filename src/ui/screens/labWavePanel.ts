// 信号源のシートの、波 1 つ分の設定のまとまり(波の形・ビット列・電圧・周波数・初期位相・AM)。主の波と合成波で同じものを使う。
import type { Wave, WaveParams } from '../../sim/types';
import { LAB_MOD_DEPTH, LAB_MOD_HZS, LAB_MOD_HZ_MAX, withMod } from '../../stages/lab';
import { h } from '../dom';
import { formatHertz } from '../format';
import { numberField } from '../sourceField';
import type { FieldSpec } from '../sourceField';
import type { SourceNotes } from '../sourceNotes';
import { AMP_MIN, DUTY_MAX, DUTY_MIN, HZ_MAX, HZ_MIN, PHASE_MAX, VOLT_MAX, highOf, lowOf, nearly, phaseDeg, samePhase, showTime, startsByRange, step125, stepLinear, withCenter, withPhase, withRange, withSize } from '../sourceModel';
import { waveGlyph } from '../waveIcons';

const WAVES: readonly { value: Wave; name: string }[] = [
  { value: 'sine', name: '正弦' },
  { value: 'square', name: '方形' },
  { value: 'triangle', name: '三角' },
  { value: 'saw', name: 'のこぎり' },
  { value: 'bits', name: 'ビット列' },
  { value: 'noise', name: '雑音' },
  { value: 'pluck', name: 'はじいた音' },
];
/** 電圧のよく使う範囲。0〜5 V はロジック用 */
const RANGES: readonly (readonly [number, number])[] = [[-1, 1], [-5, 5], [-9, 9], [0, 5], [0, 9]];
const HZ_PRESETS: readonly number[] = [1, 10, 100, 1000, 10000];
const PHASES: readonly number[] = [0, 90, 180, 270];
/** ビット列の長さの範囲(マス) */
const BITS_MIN = 2;
const BITS_MAX = 16;

const NOISE_NOTE = '雑音はほとんどが ±大きさ に入ります(実効値はその 1/3)。周波数は含まれる成分の上限の目安です';
const PLUCK_NOTE = 't = 0 に 1 回はじくと、音が鳴って小さくなって消えます(くり返しません。周波数は音の高さ、AM は付けられません)';

/** 見出しつきの枠。side は見出しの右に出すもの。 */
export const sourceGroup = (title: string, side: HTMLElement | null, ...kids: HTMLElement[]): HTMLElement =>
  h('section', { class: 'src-group', 'aria-label': title }, h('div', { class: 'src-head' }, h('span', { class: 'src-title' }, title), side), ...kids);

export interface WavePanelOptions {
  get(): WaveParams;
  put(next: WaveParams): void;
  notes: SourceNotes;
  /** 設定が変わるたびに呼ぶ再表示の一覧(ここに足す) */
  syncs: (() => void)[];
  /** 全部の再表示 */
  sync(): void;
  /** 読み上げと理由の文で欄の名前の前に付ける言葉(「合成波の」)。主の波は空 */
  whose: string;
}

/** 波 1 つ分の設定。basic は波の形〜初期位相のまとまり(並びの順)、am は AM のまとまり。 */
export function createWavePanel({ get, put, notes, syncs, sync, whose }: WavePanelOptions): { basic: HTMLElement[]; am: HTMLElement } {
  const wave = (): Wave => get().wave ?? 'sine';
  const plain = (): boolean => wave() === 'noise' || wave() === 'pluck'; // 位相・AM・中心を持たない波
  const noMod = (): boolean => plain() || wave() === 'bits'; // 位相・AM を付けない波(ビット列は中心を持てる)
  const newSeed = (): number => Math.floor(Math.random() * 2147483647);
  const group = (title: string, side: HTMLElement | null, ...kids: HTMLElement[]): HTMLElement => {
    const el = sourceGroup(title, side, ...kids);
    el.setAttribute('aria-label', `${whose}${title}`);
    return el;
  };

  /** 数の欄。note は、打った値を使えなかったときの理由の出し先(欄のすぐ下)。 */
  const field = (note: HTMLElement, spec: FieldSpec): HTMLElement => {
    const f = numberField({ ...spec, whose }, (message, stale) => (message === '' ? notes.clear() : notes.say(note, message, stale)));
    syncs.push(f.sync);
    return f.el;
  };
  /** 同じ行に並ぶボタン。押された状態は設定が変わるたびに合わせ直す。 */
  const chips = <T,>(values: readonly T[], label: (v: T) => string, on: (v: T) => boolean, pick: (v: T) => void): HTMLElement => {
    const buttons = values.map((v) => {
      const b = h('button', { class: 'lab-chip', type: 'button' }, label(v));
      b.addEventListener('click', () => pick(v));
      syncs.push(() => b.setAttribute('aria-pressed', String(on(v))));
      return b;
    });
    return h('div', { class: 'lab-chips', style: `--lab-cols: ${values.length}` }, ...buttons);
  };

  // 波の形。別の波にしたらデューティ比・ビット列は外し(開いている間は覚えておき、戻したら同じ値で始める)、雑音の種は雑音のときだけ持つ。雑音・はじいた音・ビット列には位相・AM を付けない(T247・T391)
  let byRange = startsByRange(get());
  let keptDuty: number | undefined;
  let keptBits: string | undefined;
  const pickWave = (w: Wave): void => {
    if (w === wave()) return;
    const { seed: _seed, duty, bits, ...rest } = get();
    if (wave() === 'square') keptDuty = duty;
    if (wave() === 'bits') keptBits = bits;
    let next: WaveParams = { ...rest, wave: w };
    if (w === 'square' && keptDuty !== undefined) next = { ...next, duty: keptDuty };
    if (w === 'noise') next = { ...next, seed: newSeed() };
    if (w === 'noise' || w === 'pluck' || w === 'bits') next = withMod(next, null);
    if (w === 'bits') {
      next = { ...withPhase(next, 0), bits: keptBits ?? '0101' };
      if (lowOf(next) < 0) next = withRange(next, 0, 5); // 下が負なら 0〜5 V(ロジック用)
      byRange = true;
    }
    put(next);
  };
  const waveButtons = WAVES.map(({ value, name }) => {
    const b = h('button', { class: 'lab-chip src-wave', type: 'button' }, waveGlyph(value), h('span', {}, name));
    b.addEventListener('click', () => pickWave(value));
    syncs.push(() => b.setAttribute('aria-pressed', String(wave() === value)));
    return b;
  });
  // 雑音の種と、雑音・はじいた音の説明
  const seedButton = h('button', { class: 'lab-chip', type: 'button' }, '別の雑音にする');
  seedButton.addEventListener('click', () => put({ ...get(), seed: newSeed() }));
  const seedRow = h('div', { class: 'lab-chips', style: '--lab-cols: 1' }, seedButton);
  const noiseNote = h('p', { class: 'lab-note' }, NOISE_NOTE);
  const pluckNote = h('p', { class: 'lab-note' }, PLUCK_NOTE);
  syncs.push(() => {
    seedRow.hidden = noiseNote.hidden = wave() !== 'noise';
    pluckNote.hidden = wave() !== 'pluck';
  });
  const waveGroup = group('波の形', null, h('div', { class: 'src-waves' }, ...waveButtons), noiseNote, seedRow, pluckNote);

  // ビット列(ビット列のときだけ)。マスを押すと 0・1 が入れ替わる。−・＋で 2〜16 マス(足したマスは 0)
  const bitsOf = (): string => get().bits ?? '01';
  const cells = h('div', { class: 'src-bits' });
  const cellOf = (i: number): HTMLElement => {
    const el = h('button', { class: 'src-bit', type: 'button', 'aria-label': `${i + 1} マス目` });
    el.addEventListener('click', () => put({ ...get(), bits: bitsOf().slice(0, i) + (bitsOf()[i] === '1' ? '0' : '1') + bitsOf().slice(i + 1) }));
    return el;
  };
  syncs.push(() => {
    const bits = bitsOf();
    // マスは作り直さない(キーボードで続けて押せるよう、焦点を残す)
    while (cells.children.length > bits.length) cells.lastElementChild?.remove();
    while (cells.children.length < bits.length) cells.append(cellOf(cells.children.length));
    [...cells.children].forEach((el, i) => {
      el.textContent = bits[i];
      el.setAttribute('aria-pressed', String(bits[i] === '1'));
    });
  });
  const count = h('span', { class: 'src-side' });
  syncs.push(() => (count.textContent = `${bitsOf().length} マス`));
  const len = h('div', { class: 'src-len' });
  for (const dir of [-1, 1] as const) {
    const b = h('button', { class: 'src-step', type: 'button', 'aria-label': dir > 0 ? 'マスを足す' : 'マスを減らす' }, dir > 0 ? '＋' : '−');
    b.addEventListener('click', () => put({ ...get(), bits: dir > 0 ? `${bitsOf()}0` : bitsOf().slice(0, -1) }));
    syncs.push(() => (b.disabled = dir > 0 ? bitsOf().length >= BITS_MAX : bitsOf().length <= BITS_MIN));
    len.append(b);
    if (dir < 0) len.append(count);
  }
  const bitsGroup = group('ビット列(押すと入れ替わる)', len, cells);
  syncs.push(() => (bitsGroup.hidden = wave() !== 'bits'));

  // 電圧: 下と上 / 中心と大きさ(見せ方だけ。波は変わらない)。雑音・はじいた音は大きさだけ
  const voltNote = notes.slot();
  const seg = h('div', { class: 'src-seg' }, ...([[true, '下と上'], [false, '中心と大きさ']] as const).map(([value, text]) => {
    const b = h('button', { type: 'button' }, text);
    b.addEventListener('click', () => {
      byRange = value;
      notes.clear();
      sync();
    });
    syncs.push(() => b.setAttribute('aria-pressed', String(byRange === value)));
    return b;
  }));
  const volt = (v: number, dir: 1 | -1): number => stepLinear(v, dir, 1);
  const sizeSpec: FieldSpec = { label: '大きさ(±)', unit: 'V', get: () => Math.abs(get().amplitude), set: (v) => put(withSize(get(), v)), step: step125, min: () => AMP_MIN, max: () => VOLT_MAX };
  const rangeFields = h('div', { class: 'src-pair' },
    field(voltNote, { label: '下', unit: 'V', signed: true, get: () => lowOf(get()), set: (v) => put(withRange(get(), v, highOf(get()))), step: volt, min: () => -VOLT_MAX, max: () => highOf(get()) }),
    field(voltNote, { label: '上', unit: 'V', signed: true, get: () => highOf(get()), set: (v) => put(withRange(get(), lowOf(get()), v)), step: volt, min: () => lowOf(get()), max: () => VOLT_MAX }));
  const centerFields = h('div', { class: 'src-pair' },
    field(voltNote, { label: '中心', unit: 'V', signed: true, get: () => get().offset ?? 0, set: (v) => put(withCenter(get(), v)), step: (v, dir) => stepLinear(v, dir, 0.5), min: () => -VOLT_MAX, max: () => VOLT_MAX }),
    field(voltNote, sizeSpec));
  const sizeOnly = h('div', { class: 'src-pair src-one' }, field(voltNote, sizeSpec));
  const rangeChips = chips(RANGES, ([lo, hi]) => (lo < 0 ? `±${hi} V` : `0〜${hi} V`), ([lo, hi]) => nearly(lowOf(get()), lo) && nearly(highOf(get()), hi), ([lo, hi]) => {
    if (lo === 0) byRange = true; // 「0〜5 V」は、押した値がそのまま見えるように「下と上」で見せる
    put(withRange(get(), lo, hi));
  });
  syncs.push(() => {
    seg.hidden = rangeChips.hidden = plain();
    rangeFields.hidden = plain() || !byRange;
    centerFields.hidden = plain() || byRange;
    sizeOnly.hidden = !plain();
  });
  const voltGroup = group('電圧', seg, rangeFields, centerFields, sizeOnly, voltNote, rangeChips);

  // 周波数(方形波は隣にデューティ比)
  const hzNote = notes.slot();
  const period = h('span', { class: 'src-side' });
  syncs.push(() => {
    const { hz, duty = 0.5 } = get();
    period.textContent = plain() ? '' : wave() === 'bits' ? `1 マス ${showTime(1 / hz)}` : `1 周期 ${showTime(1 / hz)}${wave() === 'square' ? `・上は ${showTime(duty / hz)}` : ''}`;
  });
  const setDuty = (pct: number): void => {
    const { duty: _duty, ...rest } = get();
    put(nearly(pct, 50) ? rest : { ...rest, duty: pct / 100 }); // 50% は持たない
  };
  const setHz = (hz: number): void => put({ ...get(), hz });
  const dutyField = field(hzNote, { label: 'デューティ比', unit: '%', get: () => (get().duty ?? 0.5) * 100, set: setDuty, step: (v, dir) => stepLinear(v, dir, 5), min: () => DUTY_MIN, max: () => DUTY_MAX });
  const hzPair = h('div', { class: 'src-pair' }, field(hzNote, { label: '周波数', unit: 'Hz', kilo: true, get: () => get().hz, set: setHz, step: step125, min: () => HZ_MIN, max: () => HZ_MAX }), dutyField);
  syncs.push(() => {
    dutyField.hidden = wave() !== 'square';
    hzPair.classList.toggle('src-one', wave() !== 'square');
  });
  const hzGroup = group('周波数', period, hzPair, hzNote, chips(HZ_PRESETS, formatHertz, (v) => nearly(get().hz, v), setHz));

  // 初期位相。−90° と 270° は同じ向きなので、同じボタンが押された印になる
  const phaseNote = notes.slot();
  const setPhase = (deg: number): void => put(withPhase(get(), deg));
  const phaseField = field(phaseNote, { label: '初期位相', unit: '°', signed: true, get: () => phaseDeg(get()), set: setPhase, step: (v, dir) => stepLinear(v, dir, 15), min: () => -PHASE_MAX, max: () => PHASE_MAX });
  const phaseGroup = group('初期位相', null, h('div', { class: 'src-pair src-one' }, phaseField), phaseNote, chips(PHASES, (v) => `${v}°`, (v) => samePhase(phaseDeg(get()), v), setPhase));
  syncs.push(() => (phaseGroup.hidden = noMod()));

  // AM。変調の周波数 0 Hz は「なし」。深さは、なしの間も覚えておく
  const modNote = notes.slot();
  let keptDepth = get().mod?.depth ?? LAB_MOD_DEPTH;
  const setMod = (hz: number | null): void => put(withMod(get(), hz === 0 ? null : hz, keptDepth));
  const setDepth = (pct: number): void => {
    keptDepth = pct / 100;
    setMod(get().mod?.hz ?? null);
  };
  const modFields = h('div', { class: 'src-pair' },
    field(modNote, { label: '変調の周波数', unit: 'Hz', get: () => get().mod?.hz ?? 0, set: setMod, step: (v, dir) => stepLinear(v, dir, 10), min: () => 0, max: () => LAB_MOD_HZ_MAX }),
    field(modNote, { label: '変調の深さ', unit: '%', get: () => (get().mod?.depth ?? keptDepth) * 100, set: setDepth, step: (v, dir) => stepLinear(v, dir, 10), min: () => 0, max: () => 100, enabled: () => get().mod !== undefined }));
  const am = group('AM(振幅変調)', null, modFields, modNote, chips([null, ...LAB_MOD_HZS], (f) => (f === null ? 'なし' : formatHertz(f)), (f) => (get().mod?.hz ?? null) === f, setMod));
  syncs.push(() => (am.hidden = noMod()));

  return { basic: [waveGroup, bitsGroup, voltGroup, hzGroup, phaseGroup], am };
}
