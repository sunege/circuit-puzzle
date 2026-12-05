// 単元の回路の図の文字の大きさ(T147・T180)。スマホ幅の図の箱で、文字が読める大きさにする。純粋。

/** スマホ幅(375 px)での図の箱の大きさの目安(CSS px。カードと図の枠の内側。高さは learnFigure.css の上限)。 */
export const PHONE_FIG_W = 325;
export const PHONE_FIG_H = 300;
/** 図を描く箱の大きさ(CSS px)。 */
export interface FigBox {
  w: number;
  h: number;
}
/** ふつうのカードの図の箱(スマホ幅)。 */
export const PHONE_BOX: FigBox = { w: PHONE_FIG_W, h: PHONE_FIG_H };
/** 波形つきの「動かす」カードの図の箱(スマホ幅。learnWave.css の .learn-tweak-wave の高さの上限 200 px)。 */
export const PHONE_TWEAK_WAVE_BOX: FigBox = { w: PHONE_FIG_W, h: 200 };
/** スマホ幅で文字をこの大きさ(CSS px)以上に見せたい(FONT_MAX まで)。 */
const MIN_SHOWN_PX = 12.5;
/** 広い図でも、文字はスマホ幅でこの大きさ(CSS px)より小さくしない(FONT_MAX を超えてでも。T180)。 */
const FLOOR_SHOWN_PX = 9.5;
/** 値の文字を縮めて配線を避けるとき(`shrinkToFit`)も、この大きさ(CSS px)より小さくしない。 */
const SHRINK_FLOOR_PX = 9.1;
const FONT_MIN = 16;
export const FONT_MAX = 22;

/** この表示範囲を箱に収めたときの倍率(ワールド座標の 1 px が何 CSS px か)。 */
export const shownScale = (view: { w: number; h: number }, box: FigBox = PHONE_BOX): number => Math.min(box.w / view.w, box.h / view.h);

/**
 * 図の中の文字(値の文字・札・吹き出し・印)の大きさ(ワールド座標の px)。スマホ幅でこの表示範囲を描いたときに
 * MIN_SHOWN_PX 以上に見える大きさ(FONT_MIN〜FONT_MAX)。ただし広い図で FONT_MAX では FLOOR_SHOWN_PX に届かないときは、
 * 届くまで大きくする(T180)。box は図を描く箱(スマホ幅)。
 */
export function figureFont(view: { w: number; h: number }, box: FigBox = PHONE_BOX): number {
  const scale = shownScale(view, box);
  const preferred = Math.min(FONT_MAX, Math.max(FONT_MIN, Math.ceil(MIN_SHOWN_PX / scale)));
  return Math.max(preferred, Math.ceil(FLOOR_SHOWN_PX / scale));
}

/** 値の文字を縮めてよい下限(ワールド座標の px): スマホ幅でこの表示範囲を描いたときに SHRINK_FLOOR_PX に見える大きさ。 */
export const minShrinkFont = (view: { w: number; h: number }, box: FigBox = PHONE_BOX): number => SHRINK_FLOOR_PX / shownScale(view, box);

/**
 * 文字の大きさを決める: 文字を大きくすると表示の範囲(値の文字・札が広げる)も広がって図が縮むので、
 * figureFont が今の大きさ以下になるまで(4 回まで)大きくし直す。viewOf はその大きさで描いたときの表示の範囲。
 */
export function settleFont(viewOf: (font: number) => { w: number; h: number }, start: number, box: FigBox = PHONE_BOX): number {
  let font = start;
  for (let i = 0; i < 4; i++) {
    const need = figureFont(viewOf(font), box);
    if (need <= font) return font;
    font = need;
  }
  return font;
}
