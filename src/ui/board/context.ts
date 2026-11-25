import type { ItemKey } from '../../board/items';
import type { BoardState, PartType, Rot } from '../../board/model';
import type { InteractionOptions } from './interaction';

/** 置く位置・移動先の影(置けない位置では赤)。 */
export interface Ghost {
  type: PartType;
  x: number;
  y: number;
  rot: Rot;
  valid: boolean;
}

/** interaction の各部(gesture・selection・testerMode・overlay)が共有する可変の状態。 */
export interface InteractionCtx {
  readonly opts: InteractionOptions;
  /** 履歴の現在値(固定部品込み)。 */
  present(): BoardState;
  /** 盤面と重ね描きを描き直す。 */
  render(): void;
  /** 選択中の部品の id。 */
  selected: string | null;
  /** 選択中の配線の id。 */
  selectedWire: string | null;
  /** トレイで選んだ品物。 */
  armed: ItemKey | null;
  /** 移動中・スライダ操作中の仮の盤面(履歴には積まない)。 */
  override: BoardState | null;
  ghost: Ghost | null;
}
