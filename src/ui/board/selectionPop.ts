import type { PartType, PlacedPart, SwitchTiming } from '../../board/model';
import type { Popover } from '../popover';
import type { SettingSlider } from '../valueSlider';
import type { TimingView } from './timingPopover';

/** 開いているポップアップ(交換・調整・タイミング。一度に 1 つ)と、その部品。 */
export interface OpenPop {
  kind: 'swap' | 'adjust' | 'timing';
  popover: Popover;
  partId: string;
  /** 開いたときの部品の種類(まとまりの種類を替えたら閉じる。T120)。 */
  type: PartType;
  value: number | undefined;
  setting: number | undefined;
  slider?: SettingSlider;
  /** タイミング(T70): 表示中の部品の timing(参照で比べる)と、中身。 */
  timing?: SwitchTiming | undefined;
  timingView?: TimingView;
}

export const isSwitchLike = (p: PlacedPart): boolean => p.type === 'switch' || p.type === 'spdt';
