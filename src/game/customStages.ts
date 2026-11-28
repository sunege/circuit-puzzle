// 自作の問題の保存(T108)。SaveData を書き換えず新しいものを返す純粋ロジック。報酬・コインは付けない。
import type { StageDef } from '../stages/types';
import { validateStage } from '../stages/validate';
import { canPlayLab } from './progress';
import type { CustomEntry, SaveData, StageStars } from './progress';
import { customKeyOf } from './stageFile';

export function customEntriesOf(save: SaveData): CustomEntry[] {
  return save.custom ?? [];
}

/** 自作の問題を末尾に足す。同じ key がもうあれば増やさない(同じ save を返す)。 */
export function addCustomStage(save: SaveData, stage: StageDef, now: number): { save: SaveData; key: string; added: boolean } {
  const key = customKeyOf(stage);
  const list = customEntriesOf(save);
  if (list.some((e) => e.key === key)) return { save, key, added: false };
  return { save: { ...save, custom: [...list, { key, stage: { ...stage, id: 0 }, addedAt: now }] }, key, added: true };
}

/** 自作の問題を消す(なければ同じ save)。最後の 1 つを消したら `custom` ごと省く。 */
export function removeCustomStage(save: SaveData, key: string): SaveData {
  const list = customEntriesOf(save);
  if (!list.some((e) => e.key === key)) return save;
  const rest = list.filter((e) => e.key !== key);
  if (rest.length > 0) return { ...save, custom: rest };
  const { custom: _c, ...without } = save;
  void _c;
  return without;
}

/** 遊んだ結果を記録する(星は論理和。クリアの星があれば cleared)。コインは変えない。key がなければ同じ save。 */
export function recordCustomResult(save: SaveData, key: string, stars: StageStars): SaveData {
  const list = customEntriesOf(save);
  const i = list.findIndex((e) => e.key === key);
  if (i < 0) return save;
  const old = list[i];
  const prev = old.best ?? { clear: false, precision: false, cost: false };
  const best: StageStars = { clear: prev.clear || stars.clear, precision: prev.precision || stars.precision, cost: prev.cost || stars.cost };
  const next: CustomEntry = { ...old, best };
  if (old.cleared || stars.clear) next.cleared = true;
  const custom = [...list];
  custom[i] = next;
  return { ...save, custom };
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/** セーブの `custom` を読む(parseSave が使う)。壊れた項目・同じ key の 2 つ目は捨てる。 */
export function parseCustomEntries(v: unknown): CustomEntry[] {
  if (!Array.isArray(v)) return [];
  const out: CustomEntry[] = [];
  for (const raw of v) {
    if (!isObj(raw) || typeof raw.key !== 'string' || !/^[0-9a-f]{8}$/.test(raw.key)) continue;
    if (typeof raw.addedAt !== 'number' || !Number.isFinite(raw.addedAt) || !isObj(raw.stage) || raw.stage.custom !== true) continue;
    if (out.some((e) => e.key === raw.key)) continue;
    let stage: StageDef;
    try {
      stage = validateStage({ ...raw.stage, id: 0 });
    } catch {
      continue;
    }
    const entry: CustomEntry = { key: raw.key, stage, addedAt: raw.addedAt };
    if (raw.cleared === true) entry.cleared = true;
    const b = raw.best;
    if (isObj(b) && typeof b.clear === 'boolean' && typeof b.precision === 'boolean' && typeof b.cost === 'boolean') {
      entry.best = { clear: b.clear, precision: b.precision, cost: b.cost };
    }
    out.push(entry);
  }
  return out;
}

/** 一覧の「自作の問題」の欄を出すか(T110): 問題が 1 つ以上ある、実験室が開いている、授業モード。 */
export function customSectionVisible(save: SaveData): boolean {
  return customEntriesOf(save).length > 0 || canPlayLab(save) || save.classroom === true;
}

/** 遊んでいる自作の問題の key(id から。なければ null)。 */
export function customKeyAt(save: SaveData, index: number): string | null {
  return customEntriesOf(save)[index]?.key ?? null;
}
