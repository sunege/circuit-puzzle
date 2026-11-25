// 「調整」のポップアップ(T45): 可変抵抗・可変コンデンサの setting のスライダ。
import { CATALOG } from '../../board/catalog';
import { formatValue } from '../../board/items';
import type { PlacedPart } from '../../board/model';
import { openPopover } from '../popover';
import type { AnchorRect, Popover, PopoverOptions } from '../popover';
import { createSettingSlider } from '../valueSlider';
import type { SettingSlider, SettingSliderHandlers } from '../valueSlider';

export interface AdjustPopoverOptions
  extends Pick<PopoverOptions, 'prefer' | 'onPlace' | 'ignoreOutside' | 'onClose'>,
    SettingSliderHandlers {
  host: HTMLElement;
  anchor(): AnchorRect | null;
  /** 調整する部品(開いたときのもの)。 */
  part: PlacedPart;
}

export interface AdjustPopover {
  popover: Popover;
  slider: SettingSlider;
}

export function openAdjustPopover(o: AdjustPopoverOptions): AdjustPopover {
  const slider = createSettingSlider({ preview: o.preview, commit: o.commit });
  slider.show(o.part);
  const title = `${CATALOG[o.part.type].label} ${formatValue(o.part.type, o.part.value)} を調整`;
  const popover = openPopover(o.host, o.anchor, slider.el, {
    title,
    className: 'adjust-popover',
    width: 320,
    prefer: o.prefer,
    onPlace: o.onPlace,
    ignoreOutside: o.ignoreOutside,
    onClose: () => {
      slider.destroy();
      o.onClose?.();
    },
  });
  return { popover, slider };
}
