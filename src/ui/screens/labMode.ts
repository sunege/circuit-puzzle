// 実験室(T72)の信号源ポップアップ。波の形・大きさ・速さを選ぶと、選ぶたびに onPick を呼ぶ。
import { LAB_AMPLITUDES, LAB_HZS, LAB_MOD_HZS, withCurrentValue, withExtraAmplitude, withExtraHz, withExtraMod, withMod } from '../../stages/lab';
import type { SourceParams, Wave } from '../../sim/types';
import { h } from '../dom';
import { formatHertz } from '../format';
import { decadeLayout } from '../labSettingsModel';
import { openSheet } from '../sheet';
import type { Sheet } from '../sheet';

const WAVE_CHOICES: readonly { wave: Wave; label: string }[] = [
  { wave: 'sine', label: '正弦' },
  { wave: 'square', label: '方形' },
  { wave: 'triangle', label: '三角' },
  { wave: 'noise', label: '雑音' },
  { wave: 'pluck', label: 'はじいた音' },
];

/**
 * 1 行ぶんの選択肢(見出し + 横に並んだボタン)。選ばれているものに aria-pressed を付ける。
 * startsRow が true のボタンは、グリッドに並べるシート(実験室の設定・信号源・鍵盤)で行の先頭になる。
 * label を絵にするときは name に読み上げる名前を入れる。
 */
export function choiceRow<T>(
  title: string,
  choices: readonly { value: T; label: string | Node; name?: string }[],
  isOn: (v: T) => boolean,
  onPick: (v: T) => void,
  startsRow?: (v: T) => boolean,
): HTMLElement {
  const buttons = choices.map((c) => {
    const b = h('button', { class: startsRow?.(c.value) ? 'lab-chip lab-chip-first' : 'lab-chip', type: 'button', 'aria-pressed': String(isOn(c.value)) }, c.label);
    if (c.name) {
      b.setAttribute('aria-label', c.name);
      b.title = c.name;
    }
    b.addEventListener('click', () => {
      onPick(c.value);
      sync();
    });
    return { b, c };
  });
  const sync = (): void => buttons.forEach(({ b, c }) => b.setAttribute('aria-pressed', String(isOn(c.value))));
  return h('div', { class: 'lab-row' }, h('span', { class: 'lab-row-title' }, title), h('div', { class: 'lab-chips' }, ...buttons.map((x) => x.b)));
}

/** 信号源の設定シート。current は今の設定(offset は選べないので保つ)。 */
export function openLabSource(host: HTMLElement, current: SourceParams, onPick: (next: SourceParams) => void): Sheet {
  let cur: SourceParams = { ...current };
  const set = (patch: Partial<SourceParams>): void => {
    cur = { ...cur, ...patch };
    onPick(cur);
  };
  const newSeed = (): number => Math.floor(Math.random() * 2147483647);
  const noisy = (): boolean => cur.wave === 'noise';
  const pickWave = (wave: Wave): void => {
    if (wave === 'noise') {
      cur = withMod({ ...cur, wave, seed: cur.seed ?? newSeed() }, null);
      onPick(cur);
    } else {
      const { seed: _seed, ...rest } = cur;
      cur = { ...rest, wave };
      if (wave === 'pluck') cur = withMod(cur, null); // はじいた音には AM を付けられない(T247)
      onPick(cur);
    }
    syncNoise();
  };
  const seedBtn = h('button', { class: 'lab-chip', type: 'button' }, '別の雑音', h('wbr'), 'にする'); // 折るなら「にする」の前
  seedBtn.addEventListener('click', () => set({ seed: newSeed() }));
  const seedRow = h('div', { class: 'lab-row' }, h('span', { class: 'lab-row-title' }, '雑音の種'), h('div', { class: 'lab-chips' }, seedBtn));
  const noiseNote = h('p', { class: 'lab-note' }, '雑音はほとんどが ±大きさ に入ります(実効値はその 1/3)。速さは含まれる成分の上限の目安です');
  const pluckNote = h('p', { class: 'lab-note' }, 't = 0 に 1 回はじくと、音が鳴って小さくなって消えます(くり返しません。速さは音の高さ、AM は付けられません)');
  const syncNoise = (): void => {
    seedRow.hidden = !noisy();
    modRow.hidden = noisy() || cur.wave === 'pluck';
    noiseNote.hidden = !noisy();
    pluckNote.hidden = cur.wave !== 'pluck';
  };
  // 一覧にない今の値(回路例の 440 Hz・±9 V など)も、選ばれた項目として出す(T242)
  const hzList = withCurrentValue(LAB_HZS, current.hz);
  const extraHzList = withCurrentValue(LAB_HZS, current.extra?.hz);
  const ampList = withCurrentValue(LAB_AMPLITUDES, current.amplitude);
  const extraAmpList = withCurrentValue(LAB_AMPLITUDES, current.extra?.amplitude);
  // 速さは桁ごとに行を改める。列は 3 のまま(4 列では「はじいた音」などが折れるので、440 Hz が足された桁は 2 行になる)
  const hzStarts = decadeLayout(hzList).starts;
  const extraHzStarts = decadeLayout(extraHzList).starts;
  const modChoices = (now: number | undefined): { value: number | null; label: string }[] => [
    { value: null, label: 'なし' },
    ...withCurrentValue(LAB_MOD_HZS, now).map((f) => ({ value: f, label: `声 ${formatHertz(f)}` })),
  ];
  const modRow = choiceRow<number | null>('AM', modChoices(current.mod?.hz), (f) => (cur.mod?.hz ?? null) === f, (f) => {
    cur = withMod(cur, f);
    onPick(cur);
  });
  const extraHzRow = choiceRow('足す波の速さ', extraHzList.map((f) => ({ value: f, label: formatHertz(f) })), (f) => cur.extra?.hz === f, (hz) => {
    cur = withExtraHz(cur, hz);
    onPick(cur);
  }, (f) => extraHzStarts.has(f));
  extraHzRow.hidden = cur.extra === undefined;
  const extraRow = choiceRow<number | null>('足す波', [{ value: null, label: 'なし' }, ...extraAmpList.map((a) => ({ value: a, label: `${a} V` }))], (a) => (cur.extra?.amplitude ?? null) === a, (a) => {
    cur = withExtraAmplitude(cur, a);
    extraHzRow.hidden = cur.extra === undefined;
    extraModRow.hidden = cur.extra === undefined;
    onPick(cur);
    syncHz();
  }, (a) => a === extraAmpList[0]); // 「なし」だけの行にして、大きさの並びを「大きさ」の行とそろえる
  const extraModRow = choiceRow<number | null>('足す波の AM', modChoices(current.extra?.mod?.hz), (f) => (cur.extra?.mod?.hz ?? null) === f, (f) => {
    cur = withExtraMod(cur, f);
    onPick(cur);
  });
  extraModRow.hidden = cur.extra === undefined;
  const syncHz = (): void => extraHzRow.querySelectorAll('button').forEach((b, i) => b.setAttribute('aria-pressed', String(cur.extra?.hz === extraHzList[i])));
  syncHz();
  const body = h(
    'div',
    { class: 'lab-source lab-grid' },
    choiceRow('波の形', WAVE_CHOICES.map((c) => ({ value: c.wave, label: c.label })), (w) => (cur.wave ?? 'sine') === w, pickWave),
    choiceRow('大きさ', ampList.map((a) => ({ value: a, label: `${a} V` })), (a) => cur.amplitude === a, (amplitude) => set({ amplitude })),
    noiseNote,
    pluckNote,
    choiceRow('速さ', hzList.map((f) => ({ value: f, label: formatHertz(f) })), (f) => cur.hz === f, (hz) => set({ hz }), (f) => hzStarts.has(f)),
    seedRow,
    modRow,
    extraRow,
    extraHzRow,
    extraModRow,
  );
  syncNoise();
  return openSheet(host, { title: '信号源', className: 'lab-sheet', body: [body], actions: [{ label: '閉じる', primary: true, onClick: () => {} }] });
}
