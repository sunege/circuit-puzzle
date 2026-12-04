import type { ItemKey } from '../../board/items';
import type { BoardState, PartType, Rot } from '../../board/model';
import type { Rect } from './geometry';
import type { InteractionOptions } from './interaction';
import type { MultiSelection } from './multiSelect';
import type { MoveGhost } from './selectionDrag';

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
  /** まとめて選んだ部品と配線(範囲選択・つながった配線)。 */
  multi: MultiSelection | null;
  /** 「範囲」「消す」の入り切り(テスターとは別。同時にはオンにならない)。 */
  tool: 'select' | 'erase' | null;
  /** 範囲選択の長方形を引いている間の、その長方形(ワールド座標)。 */
  rect: Rect | null;
  /** 消しゴムでなぞっている間に、指が通った部品と配線の id。 */
  erasing: MultiSelection | null;
  /** トレイで選んだ品物。 */
  armed: ItemKey | null;
  /** 実験室の「＋ 測定点」を押して、盤のタップで測定点を置く状態(T90)。 */
  probeArmed: boolean;
  /** 選んだ測定点のラベル(実験室。ツールバーに「削除」だけ出す。T90)。 */
  selectedMarker: string | null;
  /** 移動中・スライダ操作中の仮の盤面(履歴には積まない)。 */
  override: BoardState | null;
  ghost: Ghost | null;
  /** まとめて選んだものを置けない位置へドラッグ中の赤い影(T211)。置ける位置では仮の盤面(override)で動く。 */
  moveGhost: MoveGhost | null;
  /** OUT のタグをドラッグ中に、置けない位置へ出す赤い影(T88)。置ける位置では仮の盤面(override)で OUT 自体が動く。 */
  markerGhost: { label: string; x: number; y: number } | null;
  /** 再生の行を出していて一時停止の間の時刻 [s](それ以外は null)。テスターがこの時刻の電圧を読む(T86)。 */
  pausedAt: number | null;
}
