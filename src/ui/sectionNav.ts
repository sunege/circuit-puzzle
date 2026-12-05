// 一覧の目次(ワールド・章。T235・T236)の共通の純粋な部分。

/** 目次の 1 項目。 */
export interface SectionNavItem {
  id: number;
  /** 番号の欄に出す文字(省くと id)。 */
  no?: string;
  title: string;
  /** 題の下の短い文(「面 1〜8」「単元 9」)。 */
  sub: string;
  got: number;
  total: number;
  /** 全部取った・全部修了した。 */
  complete: boolean;
  /** まだ開いていない(学ぶはいつも false)。 */
  locked: boolean;
}

/** 全項目の got・total の和。 */
export function sumItems(items: readonly SectionNavItem[]): { got: number; total: number } {
  return items.reduce((a, it) => ({ got: a.got + it.got, total: a.total + it.total }), { got: 0, total: 0 });
}

/**
 * いま見ている項目。`tops` は見出しの位置(スクロールの箱の中身の座標、並び順)。
 * 見出しが `scrollTop + threshold` 以上に上にある(ちょうどの位置を含む)最後の項目。どれもなければ最初の項目。
 */
export function activeSectionId(tops: readonly { id: number; top: number }[], scrollTop: number, threshold: number): number | undefined {
  let active = tops[0]?.id;
  for (const t of tops) {
    if (t.top <= scrollTop + threshold) active = t.id;
  }
  return active;
}
