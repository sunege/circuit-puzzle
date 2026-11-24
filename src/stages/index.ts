import stage01 from './data/stage01.json';
import stage02 from './data/stage02.json';
import stage03 from './data/stage03.json';
import stage04 from './data/stage04.json';
import stage05 from './data/stage05.json';
import stage06 from './data/stage06.json';
import stage07 from './data/stage07.json';
import stage08 from './data/stage08.json';
import stage09 from './data/stage09.json';
import stage10 from './data/stage10.json';
import type { StageDef } from './types';
import { validateStage } from './validate';

const RAW: unknown[] = [stage01, stage02, stage03, stage04, stage05, stage06, stage07, stage08, stage09, stage10];

let cache: StageDef[] | null = null;

/** 検証済みの全ステージを面の順に返す。初回の呼び出しで検証する。 */
export function allStages(): StageDef[] {
  if (!cache) cache = RAW.map((raw) => validateStage(raw)).sort((a, b) => a.id - b.id);
  return cache;
}

export function getStage(id: number): StageDef {
  const stage = allStages().find((s) => s.id === id);
  if (!stage) throw new Error(`ステージ ${id} はありません`);
  return stage;
}
