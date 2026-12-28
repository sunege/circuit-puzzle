// 実験室の信号源の設定シート(T390)。波の見本 → 波の形 → 電圧 → 速さ → くわしい設定(位相・AM・足す波)。
// 電圧・周波数・デューティ比は数の欄で好きな値にでき、よく使う値はボタンで一度に入る。開いている間の変更の履歴は呼び出し側(sourceSheet.ts)が 1 件にまとめる。
import type { SourceParams, Wave } from '../../sim/types';
import { LAB_AMPLITUDES, LAB_MOD_HZS, withCurrentValue, withExtraAmplitude, withExtraHz, withExtraMod, withMod } from '../../stages/lab';
import { h } from '../dom';
import { formatHertz } from '../format';
import { openSheet } from '../sheet';
import type { Sheet } from '../sheet';
import { numberField } from '../sourceField';
import type { FieldSpec } from '../sourceField';
import { AMP_MIN, DUTY_MAX, DUTY_MIN, HZ_MAX, HZ_MIN, VOLT_MAX, highOf, lowOf, nearly, showTime, startsByRange, step125, stepLinear, withCenter, withRange, withSize } from '../sourceModel';
import { createPreview } from '../sourcePreview';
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

const NOISE_NOTE = '雑音はほとんどが ±大きさ に入ります(実効値はその 1/3)。速さは含まれる成分の上限の目安です';
/** ビット列の長さの範囲(マス) */
const BITS_MIN = 2;
const BITS_MAX = 16;

const PLUCK_NOTE = 't = 0 に 1 回はじくと、音が鳴って小さくなって消えます(くり返しません。速さは音の高さ、AM は付けられません)';

/** 信号源の設定シート。current は今の設定。選ぶたび・打つたびに onPick を呼ぶ。 */
export function openLabSource(host: HTMLElement, current: SourceParams, onPick: (next: SourceParams) => void): Sheet {
  let cur: SourceParams = { ...current };
  const syncs: (() => void)[] = [];
  const sync = (): void => syncs.forEach((f) => f());
  const put = (next: SourceParams): void => {
    cur = next;
    onPick(cur);
    sync();
  };
  const wave = (): Wave => cur.wave ?? 'sine';
  const plain = (): boolean => wave() === 'noise' || wave() === 'pluck'; // 位相・AM・中心を持たない波
  const noMod = (): boolean => plain() || wave() === 'bits'; // 位相・AM を付けない波(ビット列は中心を持てる)
  const newSeed = (): number => Math.floor(Math.random() * 2147483647);

  const note = h('p', { class: 'lab-error', role: 'status' });
  const field = (spec: FieldSpec): HTMLElement => {
    const f = numberField(spec, (message) => (note.textContent = message));
    syncs.push(f.sync);
    return f.el;
  };
  /** 同じ行に並ぶボタン。押された状態は設定が変わるたびに合わせ直す。 */
  const chips = <T,>(values: readonly T[], label: (v: T) => string, on: (v: T) => boolean, pick: (v: T) => void, cols = values.length): HTMLElement => {
    const buttons = values.map((v) => {
      const b = h('button', { class: 'lab-chip', type: 'button' }, label(v));
      b.addEventListener('click', () => pick(v));
      syncs.push(() => b.setAttribute('aria-pressed', String(on(v))));
      return b;
    });
    return h('div', { class: 'lab-chips', style: `--lab-cols: ${cols}` }, ...buttons);
  };
  const row = (title: string, side: HTMLElement | null, ...kids: HTMLElement[]): HTMLElement =>
    h('div', { class: 'lab-row' }, h('div', { class: 'src-head' }, h('span', { class: 'lab-row-title' }, title), side), ...kids);

  // 波の見本(スクロールしても上に残る)
  const preview = createPreview();
  syncs.push(() => preview.draw(cur));

  // 波の形。別の波にしたらデューティ比・ビット列は外し、雑音の種は雑音のときだけ持つ。雑音・はじいた音・ビット列には位相・AM を付けない(T247・T391)
  const pickWave = (w: Wave): void => {
    if (w === wave()) return;
    const { seed: _seed, duty: _duty, bits, ...rest } = cur;
    let next: SourceParams = { ...rest, wave: w };
    if (w === 'noise') next = { ...next, seed: newSeed() };
    if (w === 'noise' || w === 'pluck' || w === 'bits') next = withMod(next, null);
    if (w === 'bits') {
      const { phase: _phase, ...nophase } = next;
      next = { ...nophase, bits: bits ?? '0101' };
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

  // 電圧: 下と上 / 中心と大きさ(見せ方だけ。波は変わらない)。雑音・はじいた音は大きさだけ
  let byRange = startsByRange(cur);
  const seg = h('div', { class: 'src-seg' }, ...([[true, '下と上'], [false, '中心と大きさ']] as const).map(([value, text]) => {
    const b = h('button', { type: 'button' }, text);
    b.addEventListener('click', () => {
      byRange = value;
      sync();
    });
    syncs.push(() => b.setAttribute('aria-pressed', String(byRange === value)));
    return b;
  }));
  const volt = (v: number, dir: 1 | -1): number => stepLinear(v, dir, 1);
  const sizeSpec: FieldSpec = { label: '大きさ(±)', unit: 'V', get: () => Math.abs(cur.amplitude), set: (v) => put(withSize(cur, v)), step: step125, min: () => AMP_MIN, max: () => VOLT_MAX };
  const rangeFields = h('div', { class: 'src-pair' },
    field({ label: '下', unit: 'V', signed: true, get: () => lowOf(cur), set: (v) => put(withRange(cur, v, highOf(cur))), step: volt, min: () => -VOLT_MAX, max: () => highOf(cur) }),
    field({ label: '上', unit: 'V', signed: true, get: () => highOf(cur), set: (v) => put(withRange(cur, lowOf(cur), v)), step: volt, min: () => lowOf(cur), max: () => VOLT_MAX }));
  const centerFields = h('div', { class: 'src-pair' },
    field({ label: '中心', unit: 'V', signed: true, get: () => cur.offset ?? 0, set: (v) => put(withCenter(cur, v)), step: (v, dir) => stepLinear(v, dir, 0.5), min: () => -VOLT_MAX, max: () => VOLT_MAX }),
    field(sizeSpec));
  const sizeOnly = h('div', { class: 'src-pair src-one' }, field(sizeSpec));
  const rangeChips = chips(RANGES, ([lo, hi]) => (lo < 0 ? `±${hi} V` : `0〜${hi} V`), ([lo, hi]) => nearly(lowOf(cur), lo) && nearly(highOf(cur), hi), ([lo, hi]) => put(withRange(cur, lo, hi)));
  syncs.push(() => {
    seg.hidden = rangeChips.hidden = plain();
    rangeFields.hidden = plain() || !byRange;
    centerFields.hidden = plain() || byRange;
    sizeOnly.hidden = !plain();
  });

  // 速さ(方形波は隣にデューティ比)
  const period = h('span', { class: 'src-side' });
  syncs.push(() => (period.textContent = plain() ? '' : wave() === 'bits' ? `1 マス ${showTime(1 / cur.hz)}` : `1 周期 ${showTime(1 / cur.hz)}${wave() === 'square' ? `・上は ${showTime((cur.duty ?? 0.5) / cur.hz)}` : ''}`));
  const setDuty = (pct: number): void => {
    const { duty: _duty, ...rest } = cur;
    put(nearly(pct, 50) ? rest : { ...rest, duty: pct / 100 }); // 50% は持たない
  };
  const hzField = field({ label: '周波数', unit: 'Hz', kilo: true, get: () => cur.hz, set: (hz) => put({ ...cur, hz }), step: step125, min: () => HZ_MIN, max: () => HZ_MAX });
  const dutyField = field({ label: 'デューティ比', unit: '%', get: () => (cur.duty ?? 0.5) * 100, set: setDuty, step: (v, dir) => stepLinear(v, dir, 5), min: () => DUTY_MIN, max: () => DUTY_MAX });
  const hzPair = h('div', { class: 'src-pair' }, hzField, dutyField);
  syncs.push(() => {
    dutyField.hidden = wave() !== 'square';
    hzPair.classList.toggle('src-one', wave() !== 'square');
  });
  const hzRow = row('速さ', period, hzPair, chips(HZ_PRESETS, formatHertz, (v) => nearly(cur.hz, v), (hz) => put({ ...cur, hz })));

  // ビット列(ビット列のときだけ)。マスを押すと 0・1 が入れ替わる。−・＋で 2〜16 マス(足したマスは 0)
  const bitsOf = (): string => cur.bits ?? '01';
  const cells = h('div', { class: 'src-bits' });
  syncs.push(() =>
    cells.replaceChildren(
      ...[...bitsOf()].map((b, i) => {
        const el = h('button', { class: 'src-bit', type: 'button', 'aria-pressed': String(b === '1'), 'aria-label': `${i + 1} マス目` }, b);
        el.addEventListener('click', () => put({ ...cur, bits: bitsOf().slice(0, i) + (b === '1' ? '0' : '1') + bitsOf().slice(i + 1) }));
        return el;
      }),
    ),
  );
  const count = h('span', { class: 'src-side' });
  syncs.push(() => (count.textContent = `${bitsOf().length} マス`));
  const len = h('div', { class: 'src-len' });
  for (const dir of [-1, 1] as const) {
    const b = h('button', { class: 'src-step', type: 'button', 'aria-label': dir > 0 ? 'マスを足す' : 'マスを減らす' }, dir > 0 ? '＋' : '−');
    b.addEventListener('click', () => put({ ...cur, bits: dir > 0 ? `${bitsOf()}0` : bitsOf().slice(0, -1) }));
    syncs.push(() => (b.disabled = dir > 0 ? bitsOf().length >= BITS_MAX : bitsOf().length <= BITS_MIN));
    len.append(b);
    if (dir < 0) len.append(count);
  }
  const bitsRow = row('ビット列(押すと入れ替わる)', len, cells);
  syncs.push(() => (bitsRow.hidden = wave() !== 'bits'));

  // 雑音の種と、雑音・はじいた音の説明
  const seedButton = h('button', { class: 'lab-chip', type: 'button' }, '別の雑音', h('wbr'), 'にする'); // 折るなら「にする」の前
  seedButton.addEventListener('click', () => put({ ...cur, seed: newSeed() }));
  const seedRow = h('div', { class: 'lab-row' }, h('span', { class: 'lab-row-title' }, '雑音の種'), h('div', { class: 'lab-chips' }, seedButton));
  const noiseNote = h('p', { class: 'lab-note' }, NOISE_NOTE);
  const pluckNote = h('p', { class: 'lab-note' }, PLUCK_NOTE);
  syncs.push(() => {
    seedRow.hidden = noiseNote.hidden = wave() !== 'noise';
    pluckNote.hidden = wave() !== 'pluck';
  });

  // くわしい設定。位相は 4 つのボタンにない値も、選び直すまで保つ。AM・足す波の一覧にない今の値は項目に足す(T242)
  const turn = (): number => ((((cur.phase ?? 0) % 1) + 1) % 1) * 360;
  const phaseRow = row('始まり(位相)', null, chips(PHASES, (v) => `${v}°`, (v) => nearly(turn(), v), (v) => {
    const { phase: _phase, ...rest } = cur;
    put(v === 0 ? rest : { ...rest, phase: v / 360 });
  }));
  const mods = (now: number | undefined): (number | null)[] => [null, ...withCurrentValue(LAB_MOD_HZS, now)];
  const modLabel = (f: number | null): string => (f === null ? 'なし' : `声 ${formatHertz(f)}`);
  const modRow = row('AM', null, chips(mods(current.mod?.hz), modLabel, (f) => (cur.mod?.hz ?? null) === f, (f) => put(withMod(cur, f)), 4));
  const amps = [null, ...withCurrentValue(LAB_AMPLITUDES, current.extra?.amplitude)];
  const extraRow = row('足す波', null, chips(amps, (a) => (a === null ? 'なし' : `${a} V`), (a) => (cur.extra?.amplitude ?? null) === a, (a) => put(withExtraAmplitude(cur, a)), 4));
  const extraHzRow = row('足す波の速さ', null, field({ label: '足す波の速さ', unit: 'Hz', kilo: true, get: () => cur.extra?.hz ?? 1, set: (hz) => put(withExtraHz(cur, hz)), step: step125, min: () => HZ_MIN, max: () => HZ_MAX }));
  const extraModRow = row('足す波の AM', null, chips(mods(current.extra?.mod?.hz), modLabel, (f) => (cur.extra?.mod?.hz ?? null) === f, (f) => put(withExtraMod(cur, f)), 4));
  syncs.push(() => {
    phaseRow.hidden = modRow.hidden = noMod();
    extraHzRow.hidden = extraModRow.hidden = cur.extra === undefined;
  });
  const more = h('details', { class: 'src-more' }, h('summary', {}, 'くわしい設定(位相・AM・足す波)'), h('div', { class: 'src-more-body' }, phaseRow, modRow, extraRow, extraHzRow, extraModRow));
  if (cur.phase || cur.mod || cur.extra) more.open = true;

  const body = h(
    'div',
    { class: 'lab-source lab-grid src-body' },
    h('div', { class: 'src-top' }, preview.el),
    row('波の形', null, h('div', { class: 'src-waves' }, ...waveButtons)),
    noiseNote,
    pluckNote,
    bitsRow,
    row('電圧', seg, rangeFields, centerFields, sizeOnly, rangeChips),
    hzRow,
    seedRow,
    note,
    more,
  );
  sync();
  return openSheet(host, { title: '信号源', className: 'lab-sheet src-sheet', body: [body], actions: [{ label: '閉じる', primary: true, onClick: () => {} }] });
}
