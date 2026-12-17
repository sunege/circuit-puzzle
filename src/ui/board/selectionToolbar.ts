// 選択中の部品・配線のそばのツールバー(回転・交換・調整・タイミング・削除・説明・信号源)の中身。
// 動かせる固定部品(T88)は「回転」「? 説明」だけ。実験室の信号源は「設定」(T89)。故障の面の固定部品は「新品に交換」(交換済みは「元の部品に戻す」)「? 説明」(T104・T245)。
import { CATALOG } from '../../board/catalog';
import { formatValue, hasItemValue } from '../../board/items';
import type { PlacedPart } from '../../board/model';
import { isSwitchLike } from './selectionPop';
import { createPartToolbar } from './toolbar';
import type { PartToolbar, ToolbarTarget } from './toolbar';

export interface SelectionToolbarHandlers {
  rotate(): void;
  swap(): void;
  /** 種類を選べるまとまりの部品か(T120。使える仲間が 2 種類以上)。値のない部品でも「交換」を出す。 */
  canSwapType(part: PlacedPart): boolean;
  /** 隣の値へ(T253)。 */
  step(dir: 1 | -1): void;
  /** その向きに動かせない理由(動かせるなら null)。 */
  stepReason(part: PlacedPart, dir: 1 | -1): string | null;
  adjust(): void;
  /** 選んだものをコピー(T254)。コピーできない面(故障の面)では undefined でボタンを出さない。 */
  copy?: () => void;
  timing(): void;
  delete(): void;
  /** 動かせる固定部品の部品カード(T88)。 */
  info(): void;
  /** 実験室の信号源の設定(T89)。実験室でなければ undefined。 */
  source?: () => void;
  /** 故障の面の「新品に交換」(T104)。故障の面でなければ undefined(回転も出さない)。 */
  repair?: () => void;
  isRepaired?: (partId: string) => boolean;
  /** あと何回交換できるか(T245)。 */
  repairsLeft?: () => number;
}

const playerPart = (t: ToolbarTarget): boolean => t.kind === 'part' && !t.part.fixed;
// 遅延の IC は値の格子で遅延の時間を選ぶが、部品を取り替える感じではないので「⚙ 調整」と書く(ゲート 55 の要望)
const tunesTime = (t: ToolbarTarget): boolean => t.kind === 'part' && t.part.type === 'delay';
const repairedOf = (on: SelectionToolbarHandlers, t: ToolbarTarget): boolean => t.kind === 'part' && (on.isRepaired?.(t.part.id) ?? false);

export function createSelectionToolbar(on: SelectionToolbarHandlers): PartToolbar {
  return createPartToolbar([
    // 上段: 値と設定。右端は交換(故障の面では新品に交換)
    ...([-1, 1] as const).map((dir) => ({
      id: dir === -1 ? 'step-down' : 'step-up',
      row: 'value' as const,
      icon: dir === -1 ? '◀' : '▶',
      label: dir === -1 ? '小さい値へ' : '大きい値へ',
      short: dir === -1 ? '小さく' : '大きく',
      visible: (t: ToolbarTarget) => playerPart(t) && t.kind === 'part' && hasItemValue(t.part.type) && t.part.value !== undefined,
      disabledReason: (t: ToolbarTarget) => (t.kind === 'part' ? on.stepReason(t.part, dir) : null),
      quiet: true, // 説明がボタンのすぐ下の値の文字に重なるため
      // 「◀」と「▶」の間に今の値を出す(盤の値が指や説明に隠れても分かるように)
      ...(dir === -1 ? { readout: (t: ToolbarTarget) => (t.kind === 'part' ? formatValue(t.part.type, t.part.value) : null) } : {}),
      onClick: () => on.step(dir),
    })),
    {
      id: 'adjust',
      row: 'value',
      icon: '⚙',
      label: '調整',
      visible: (t) => playerPart(t) && t.kind === 'part' && CATALOG[t.part.type].adjustable,
      onClick: on.adjust,
    },
    {
      id: 'timing',
      row: 'value',
      icon: '⏱',
      label: 'タイミング',
      visible: (t) => playerPart(t) && t.kind === 'part' && isSwitchLike(t.part),
      onClick: on.timing,
    },
    { id: 'source', row: 'value', icon: '∿', label: '設定', visible: (t) => on.source !== undefined && t.kind === 'part' && (t.part.type === 'acSource' || t.part.type === 'keyboard' || t.part.type === 'tracer' || t.part.type === 'pen'), onClick: () => on.source?.() },
    {
      id: 'repair',
      row: 'value',
      main: true,
      icon: '🔧',
      label: '新品に交換',
      text: (t) => (repairedOf(on, t) ? '↩ 元の部品に戻す' : '新品に交換'),
      disabledReason: (t) => (!repairedOf(on, t) && (on.repairsLeft?.() ?? 1) <= 0 ? '交換できる回数を使い切りました(↺ 最初から でやり直せます)' : null),
      visible: (t) => on.repair !== undefined && t.kind === 'part' && t.part.fixed === true,
      onClick: () => on.repair?.(),
    },
    {
      id: 'swap',
      row: 'value',
      main: true,
      icon: '⇄',
      label: '交換',
      text: (t) => (tunesTime(t) ? '調整' : '交換'),
      iconOf: (t) => (tunesTime(t) ? '⚙' : '⇄'),
      visible: (t) => playerPart(t) && t.kind === 'part' && (hasItemValue(t.part.type) || on.canSwapType(t.part)),
      onClick: on.swap,
    },
    // 下段: 部品そのものの操作。右端は回転。削除は回転から離して左端
    {
      id: 'delete',
      row: 'part',
      icon: '✕',
      label: '削除',
      text: (t) => (t.kind === 'multi' ? `削除(${t.count} ${t.wiresOnly ? '本' : '個'})` : '削除'),
      visible: (t) => t.kind !== 'part' || !t.part.fixed,
      onClick: on.delete,
    },
    {
      id: 'copy',
      row: 'part',
      icon: '⧉',
      label: 'コピー',
      visible: (t) => on.copy !== undefined && (t.kind === 'multi' || t.kind === 'wire' || playerPart(t)),
      onClick: () => on.copy?.(),
    },
    { id: 'info', row: 'part', icon: '?', label: '説明', visible: (t) => t.kind === 'part' && t.part.fixed === true, onClick: on.info },
    { id: 'rotate', row: 'part', main: true, icon: '↻', label: '回転', visible: (t) => t.kind === 'part' && on.repair === undefined, onClick: on.rotate },
  ]);
}
