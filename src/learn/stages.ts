// 単元の面(id 800〜899。T141)。allStages() には入れない。
import { validateStage } from '../stages/validate';
import type { StageDef } from '../stages/types';
import lesson801 from './data/lesson801.json';
import lesson802 from './data/lesson802.json';
import lesson803 from './data/lesson803.json';
import lesson804 from './data/lesson804.json';
import lesson805 from './data/lesson805.json';
import lesson806 from './data/lesson806.json';
import lesson807 from './data/lesson807.json';
import lesson808 from './data/lesson808.json';
import lesson809 from './data/lesson809.json';
import lesson810 from './data/lesson810.json';
import lesson811 from './data/lesson811.json';
import lesson812 from './data/lesson812.json';
import lesson813 from './data/lesson813.json';
import lesson814 from './data/lesson814.json';

export const LESSON_STAGE_ID_MIN = 800;
export const LESSON_STAGE_ID_MAX = 899;

export function isLessonStageId(id: number): boolean {
  return Number.isInteger(id) && id >= LESSON_STAGE_ID_MIN && id <= LESSON_STAGE_ID_MAX;
}

const RAW: unknown[] = [lesson801, lesson802, lesson803, lesson804, lesson805, lesson806, lesson807, lesson808, lesson809, lesson810, lesson811, lesson812, lesson813, lesson814];

let cache: StageDef[] | null = null;

/** 検証済みの単元の面を id 昇順で返す(初回だけ検証する)。 */
export function lessonStages(): StageDef[] {
  if (!cache) cache = RAW.map((r) => validateStage(r)).sort((a, b) => a.id - b.id);
  return cache;
}

export function getLessonStage(id: number): StageDef {
  const s = lessonStages().find((x) => x.id === id);
  if (!s) throw new Error(`単元の面 ${id} はありません`);
  return s;
}
