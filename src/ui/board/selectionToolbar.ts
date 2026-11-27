// 選択中の部品・配線のそばのツールバー(回転・交換・調整・タイミング・削除・説明・信号源)の中身。
// 動かせる固定部品(T88)は「回転」「? 説明」だけ(実験室の信号源は「信号源」も)。
import { CATALOG } from '../../board/catalog';
import { hasItemValue } from '../../board/items';
import { isSwitchLike } from './selectionPop';
import { createPartToolbar } from './toolbar';
import type { PartToolbar, ToolbarTarget } from './toolbar';

export interface SelectionToolbarHandlers {
  rotate(): void;
  swap(): void;
  adjust(): void;
  timing(): void;
  delete(): void;
  /** 動かせる固定部品の部品カード(T88)。 */
  info(): void;
  /** 実験室の固定の信号源の設定(T88。T89 で整理する)。実験室でなければ undefined。 */
  source?: () => void;
}

const playerPart = (t: ToolbarTarget): boolean => t.kind === 'part' && !t.part.fixed;

export function createSelectionToolbar(on: SelectionToolbarHandlers): PartToolbar {
  return createPartToolbar([
    { id: 'rotate', icon: '↻', label: '回転', visible: (t) => t.kind === 'part', onClick: on.rotate },
    {
      id: 'swap',
      icon: '⇄',
      label: '交換',
      visible: (t) => playerPart(t) && t.kind === 'part' && hasItemValue(t.part.type),
      onClick: on.swap,
    },
    {
      id: 'adjust',
      icon: '⚙',
      label: '調整',
      visible: (t) => playerPart(t) && t.kind === 'part' && CATALOG[t.part.type].adjustable,
      onClick: on.adjust,
    },
    {
      id: 'timing',
      icon: '⏱',
      label: 'タイミング',
      visible: (t) => playerPart(t) && t.kind === 'part' && isSwitchLike(t.part),
      onClick: on.timing,
    },
    {
      id: 'delete',
      icon: '✕',
      label: '削除',
      text: (t) => (t.kind === 'multi' ? `削除(${t.count} ${t.wiresOnly ? '本' : '個'})` : '削除'),
      visible: (t) => t.kind !== 'part' || !t.part.fixed,
      onClick: on.delete,
    },
    { id: 'source', icon: '∿', label: '信号源', visible: (t) => on.source !== undefined && t.kind === 'part' && t.part.type === 'acSource', onClick: () => on.source?.() },
    { id: 'info', icon: '?', label: '説明', visible: (t) => t.kind === 'part' && t.part.fixed === true, onClick: on.info },
  ]);
}
