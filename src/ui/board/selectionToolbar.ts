// 選択中の部品・配線のそばのツールバー(回転・交換・調整・タイミング・削除)の中身。
import { CATALOG } from '../../board/catalog';
import { hasItemValue } from '../../board/items';
import { isSwitchLike } from './selectionPop';
import { createPartToolbar } from './toolbar';
import type { PartToolbar } from './toolbar';

export interface SelectionToolbarHandlers {
  rotate(): void;
  swap(): void;
  adjust(): void;
  timing(): void;
  delete(): void;
}

export function createSelectionToolbar(on: SelectionToolbarHandlers): PartToolbar {
  return createPartToolbar([
    { id: 'rotate', icon: '↻', label: '回転', visible: (t) => t.kind === 'part', onClick: on.rotate },
    {
      id: 'swap',
      icon: '⇄',
      label: '交換',
      visible: (t) => t.kind === 'part' && hasItemValue(t.part.type),
      onClick: on.swap,
    },
    {
      id: 'adjust',
      icon: '⚙',
      label: '調整',
      visible: (t) => t.kind === 'part' && CATALOG[t.part.type].adjustable,
      onClick: on.adjust,
    },
    {
      id: 'timing',
      icon: '⏱',
      label: 'タイミング',
      visible: (t) => t.kind === 'part' && isSwitchLike(t.part),
      onClick: on.timing,
    },
    {
      id: 'delete',
      icon: '✕',
      label: '削除',
      text: (t) => (t.kind === 'multi' ? `削除(${t.count} ${t.wiresOnly ? '本' : '個'})` : '削除'),
      visible: () => true,
      onClick: on.delete,
    },
  ]);
}
