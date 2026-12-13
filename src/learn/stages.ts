// 単元の面(id 800〜899 は基本、700〜799 は応用編。T141・T317)。allStages() には入れない。
import { validateStage } from '../stages/validate';
import type { StageDef } from '../stages/types';
import lesson700 from './data/lesson700.json';
import lesson701 from './data/lesson701.json';
import lesson702 from './data/lesson702.json';
import lesson703 from './data/lesson703.json';
import lesson710 from './data/lesson710.json';
import lesson711 from './data/lesson711.json';
import lesson712 from './data/lesson712.json';
import lesson713 from './data/lesson713.json';
import lesson714 from './data/lesson714.json';
import lesson715 from './data/lesson715.json';
import lesson716 from './data/lesson716.json';
import lesson717 from './data/lesson717.json';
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
import lesson815 from './data/lesson815.json';
import lesson816 from './data/lesson816.json';
import lesson817 from './data/lesson817.json';
import lesson818 from './data/lesson818.json';
import lesson819 from './data/lesson819.json';
import lesson820 from './data/lesson820.json';
import lesson821 from './data/lesson821.json';
import lesson822 from './data/lesson822.json';
import lesson823 from './data/lesson823.json';
import lesson824 from './data/lesson824.json';
import lesson825 from './data/lesson825.json';
import lesson826 from './data/lesson826.json';
import lesson827 from './data/lesson827.json';
import lesson828 from './data/lesson828.json';
import lesson829 from './data/lesson829.json';
import lesson830 from './data/lesson830.json';
import lesson831 from './data/lesson831.json';
import lesson832 from './data/lesson832.json';
import lesson833 from './data/lesson833.json';
import lesson834 from './data/lesson834.json';
import lesson835 from './data/lesson835.json';
import lesson836 from './data/lesson836.json';
import lesson837 from './data/lesson837.json';
import lesson838 from './data/lesson838.json';
import lesson840 from './data/lesson840.json';
import lesson841 from './data/lesson841.json';
import lesson842 from './data/lesson842.json';
import lesson843 from './data/lesson843.json';
import lesson844 from './data/lesson844.json';
import lesson845 from './data/lesson845.json';
import lesson846 from './data/lesson846.json';
import lesson847 from './data/lesson847.json';
import lesson850 from './data/lesson850.json';
import lesson851 from './data/lesson851.json';
import lesson852 from './data/lesson852.json';
import lesson853 from './data/lesson853.json';
import lesson854 from './data/lesson854.json';
import lesson855 from './data/lesson855.json';
import lesson856 from './data/lesson856.json';
import lesson857 from './data/lesson857.json';
import lesson860 from './data/lesson860.json';
import lesson861 from './data/lesson861.json';
import lesson862 from './data/lesson862.json';
import lesson863 from './data/lesson863.json';
import lesson864 from './data/lesson864.json';
import lesson865 from './data/lesson865.json';
import lesson866 from './data/lesson866.json';
import lesson867 from './data/lesson867.json';
import lesson868 from './data/lesson868.json';
import lesson869 from './data/lesson869.json';
import lesson870 from './data/lesson870.json';
import lesson871 from './data/lesson871.json';
import lesson872 from './data/lesson872.json';
import lesson873 from './data/lesson873.json';
import lesson874 from './data/lesson874.json';
import lesson875 from './data/lesson875.json';
import lesson876 from './data/lesson876.json';
import lesson877 from './data/lesson877.json';
import lesson878 from './data/lesson878.json';
import lesson879 from './data/lesson879.json';
import lesson880 from './data/lesson880.json';
import lesson881 from './data/lesson881.json';
import lesson882 from './data/lesson882.json';
import lesson883 from './data/lesson883.json';
import lesson884 from './data/lesson884.json';
import lesson885 from './data/lesson885.json';
import lesson886 from './data/lesson886.json';
import lesson887 from './data/lesson887.json';
import lesson888 from './data/lesson888.json';
import lesson889 from './data/lesson889.json';
import lesson890 from './data/lesson890.json';
import lesson891 from './data/lesson891.json';
import lesson892 from './data/lesson892.json';
import lesson893 from './data/lesson893.json';
import lesson894 from './data/lesson894.json';
import lesson895 from './data/lesson895.json';
import lesson896 from './data/lesson896.json';
import lesson897 from './data/lesson897.json';
import lesson898 from './data/lesson898.json';
import lesson899 from './data/lesson899.json';

export const LESSON_STAGE_ID_MIN = 800;
export const LESSON_STAGE_ID_MAX = 899;
export const APPLIED_LESSON_STAGE_ID_MIN = 700;
export const APPLIED_LESSON_STAGE_ID_MAX = 799;

export function isLessonStageId(id: number): boolean {
  if (!Number.isInteger(id)) return false;
  return (id >= LESSON_STAGE_ID_MIN && id <= LESSON_STAGE_ID_MAX) || (id >= APPLIED_LESSON_STAGE_ID_MIN && id <= APPLIED_LESSON_STAGE_ID_MAX);
}

const RAW: unknown[] = [lesson700, lesson701, lesson702, lesson703, lesson710, lesson711, lesson712, lesson713, lesson714, lesson715, lesson716, lesson717, lesson801, lesson802, lesson803, lesson804, lesson805, lesson806, lesson807, lesson808, lesson809, lesson810, lesson811, lesson812, lesson813, lesson814, lesson815, lesson816, lesson817, lesson818, lesson819, lesson820, lesson821, lesson822, lesson823, lesson824, lesson825, lesson826, lesson827, lesson828, lesson829, lesson830, lesson831, lesson832, lesson833, lesson834, lesson835, lesson836, lesson837, lesson838, lesson840, lesson841, lesson842, lesson843, lesson844, lesson845, lesson846, lesson847, lesson850, lesson851, lesson852, lesson853, lesson854, lesson855, lesson856, lesson857, lesson860, lesson861, lesson862, lesson863, lesson864, lesson865, lesson866, lesson867, lesson868, lesson869, lesson870, lesson871, lesson872, lesson873, lesson874, lesson875, lesson876, lesson877, lesson878, lesson879, lesson880, lesson881, lesson882, lesson883, lesson884, lesson885, lesson886, lesson887, lesson888, lesson889, lesson890, lesson891, lesson892, lesson893, lesson894, lesson895, lesson896, lesson897, lesson898, lesson899];

let cache: StageDef[] | null = null;

/** 検証済みの単元の面を id 昇順で返す(初回だけ検証する)。 */
export function lessonStages(): StageDef[] {
  if (!cache) cache = RAW.map((r) => validateStage(r)).sort((a, b) => a.id - b.id);
  return cache;
}

export function getLessonStage(id: number): StageDef {
  const s = lessonStages().find((x) => x.id === id);
  if (!s) throw new Error(`単元のステージ ${id} はありません`);
  return s;
}
