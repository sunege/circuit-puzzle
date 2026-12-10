import { describe, expect, it } from 'vitest';
import { labInitialBoard } from '../stages/lab';
import { displayNo } from '../stages/worlds';
import { pinnedGroups, pushRecent, toggleFavorite, favoritesOf, recentOf } from './labExamplePins';
import { filterExamples, filterGroups, NO_QUERY, usedPartTypes } from './labExamplesFilter';
import { labExampleGroups, openLabExample, sampleKey, stageKey } from './labExamples';
import { kitKey } from '../stages/kitSamples';
import { createInitialSave, saveLabBoard } from './progress';
import type { SaveData } from './progress';
import { exportSave, parseSave } from './save';
import { LAB_SAMPLES } from '../stages/labSamples';

const all: SaveData = { ...createInitialSave(), debugUnlockAll: true };
const flat = (save = all) => labExampleGroups(save).flatMap((g) => g.items);
const keys = (q: Partial<typeof NO_QUERY>, save = all): string[] => filterExamples(flat(save), { ...NO_QUERY, ...q }).map((i) => i.key);

describe('filterExamples', () => {
  it('面番号(全角・「面」付き・空白つき)で探せる', () => {
    expect(displayNo(30)).toBe(39);
    for (const text of ['39', '３９', '面 39', ' 面39 ']) expect(keys({ text })).toContain(stageKey(30));
    expect(keys({ text: '39' })).not.toContain(stageKey(31 + 20));
  });
  it('名前で探せる(ラジオで面 88 の高一ラジオ)', () => {
    const ks = keys({ text: 'ラジオ' });
    expect(ks).toContain(stageKey(91));
    expect(flat().find((i) => i.key === stageKey(91))?.name).toContain('ラジオ');
  });
  it('開けない面は題名で探せて錠前のまま残る', () => {
    const locked = flat(createInitialSave());
    const target = locked.find((i) => i.kind === 'stage');
    expect(target?.open).toBe(false);
    const hit = filterExamples(locked, { ...NO_QUERY, text: target?.name ?? '' });
    expect(hit.map((i) => i.key)).toContain(target?.key);
    expect(hit.every((i) => i.kind === 'sample' || !i.open)).toBe(true);
  });
  it('部品はすべて使う回路だけ(AND)', () => {
    const one = keys({ parts: ['opamp'] });
    const two = keys({ parts: ['opamp', 'capacitor'] });
    expect(two.length).toBeGreaterThan(0);
    expect(two.length).toBeLessThan(one.length);
    expect(two.every((k) => one.includes(k))).toBe(true);
    expect(keys({ parts: ['opamp', 'multiplier'] })).toEqual([kitKey('フィルタのシンセ'), kitKey('フルセットのシンセ')]); // 両方を使う回路はシンセのキットの 2・3 だけ(T286・T287)
  });
  it('音の面だけ', () => {
    const s = filterExamples(flat(), { ...NO_QUERY, sound: true });
    expect(s.length).toBeGreaterThan(0);
    expect(s.every((i) => i.sound)).toBe(true);
  });
  it('見本は部品・音で絞ると合うものだけ残る', () => {
    const samples = labExampleGroups(all).find((g) => g.id === 0)?.items ?? [];
    const withSound = filterExamples(samples, { ...NO_QUERY, sound: true });
    expect(withSound).toHaveLength(0);
  });
  it('filterGroups は 0 件の欄を出さない', () => {
    const gs = filterGroups(labExampleGroups(all), { ...NO_QUERY, text: '39' });
    expect(gs.every((g) => g.items.length > 0)).toBe(true);
    expect(gs.length).toBeLessThan(labExampleGroups(all).length);
    expect(filterGroups(labExampleGroups(all), { ...NO_QUERY, text: 'ないないない' })).toEqual([]);
  });
  it('条件なしは全部、使う部品の和は空ではない', () => {
    expect(filterGroups(labExampleGroups(all), NO_QUERY)).toHaveLength(labExampleGroups(all).length);
    expect(usedPartTypes(labExampleGroups(all))).toContain('opamp');
  });
});

describe('お気に入りと最近', () => {
  it('お気に入りは入れた順で出し入れできる', () => {
    let s = toggleFavorite(all, stageKey(30));
    s = toggleFavorite(s, sampleKey(LAB_SAMPLES[0].title));
    expect(favoritesOf(s)).toEqual([stageKey(30), sampleKey(LAB_SAMPLES[0].title)]);
    expect(pinnedGroups(labExampleGroups(s), s)[0].items.map((i) => i.key)).toEqual(favoritesOf(s));
    s = toggleFavorite(toggleFavorite(s, stageKey(30)), sampleKey(LAB_SAMPLES[0].title));
    expect(s.lab).not.toHaveProperty('favorites');
    expect(pinnedGroups(labExampleGroups(s), s)).toEqual([]);
  });
  it('開くと最近の先頭に入り、同じ鍵は前から消え、5 つまで', () => {
    let s = all;
    for (const id of [30, 31, 32, 33, 34, 35]) s = openLabExample(s, stageKey(id), id);
    expect(recentOf(s)).toEqual([35, 34, 33, 32, 31].map(stageKey));
    s = openLabExample(s, stageKey(33), 9);
    expect(recentOf(s)).toEqual([33, 35, 34, 32, 31].map(stageKey));
    expect(pinnedGroups(labExampleGroups(s), s)[0].title).toBe('最近開いた');
  });
  it('盤や設定を変えても消えない・知らない鍵は出さない', () => {
    let s = toggleFavorite(openLabExample(all, stageKey(30), 1), stageKey(30));
    s = saveLabBoard(s, labInitialBoard());
    expect(favoritesOf(s)).toHaveLength(1);
    expect(recentOf(s)).toHaveLength(1);
    const odd = { ...s, lab: { ...s.lab, favorites: ['stage:9999', stageKey(30)] } };
    expect(pinnedGroups(labExampleGroups(odd), odd)[0].items).toHaveLength(1);
  });
  it('セーブに書き出して読み直せる', () => {
    const s = pushRecent(toggleFavorite(all, stageKey(30)), stageKey(31));
    const back = parseSave(JSON.parse(exportSave(s)));
    expect(back?.lab?.favorites).toEqual([stageKey(30)]);
    expect(back?.lab?.recent).toEqual([stageKey(31)]);
  });
  it('parseSave は配列でない項目を捨て、重複と 6 つ目以降を除く', () => {
    const lab = (extra: Record<string, unknown>) => parseSave({ ...createInitialSave(), lab: { board: labInitialBoard(), ...extra } })?.lab;
    expect(lab({ favorites: 'x', recent: 5 })).not.toHaveProperty('favorites');
    expect(lab({ favorites: 'x', recent: 5 })).not.toHaveProperty('recent');
    expect(lab({ favorites: ['a', 'a', 3, 'b'] })?.favorites).toEqual(['a', 'b']);
    expect(lab({ recent: ['1', '2', '3', '4', '5', '6', '1'] })?.recent).toEqual(['1', '2', '3', '4', '5']);
    expect(parseSave({ ...createInitialSave(), lab: { favorites: ['a'] } })?.lab?.favorites).toEqual(['a']);
  });
});
