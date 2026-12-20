// 画面の幅で変わる振る舞い(T34)。JS で「広い画面」かを判断する所はここだけを使う。
// CSS 側の条件は styles/wide.css の @media と同じ文字列にそろえること。

/** 広い画面(PC 向けの 2 列レイアウト)の条件。 */
export const WIDE_QUERY = '(min-aspect-ratio: 1/1) and (min-width: 640px)';

function query(): MediaQueryList | null {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return null;
  return window.matchMedia(WIDE_QUERY);
}

/** 今が広い画面なら true。 */
export function isWide(): boolean {
  return query()?.matches ?? false;
}

/** 広い画面かどうかが変わったときに呼ぶ。戻り値で購読をやめる。 */
export function onWideChange(listener: (wide: boolean) => void): () => void {
  const mq = query();
  if (!mq) return () => {};
  const handler = (e: MediaQueryListEvent): void => listener(e.matches);
  mq.addEventListener('change', handler);
  return () => mq.removeEventListener('change', handler);
}

/**
 * ホームの一覧(最大 1100 px)の両脇に作業机の棚を置ける広さの条件。
 * CSS 側は styles/desk.css の @media と同じ文字列にそろえる。
 */
export const DESK_SIDE_QUERY = '(min-width: 1320px) and (min-height: 560px)';

function deskSideQuery(): MediaQueryList | null {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return null;
  return window.matchMedia(DESK_SIDE_QUERY);
}

/** 今、作業机を一覧の両脇に置く広さなら true。 */
export function isDeskSide(): boolean {
  return deskSideQuery()?.matches ?? false;
}

/** 作業机を両脇に置くかどうかが変わったときに呼ぶ。戻り値で購読をやめる。 */
export function onDeskSideChange(listener: (side: boolean) => void): () => void {
  const mq = deskSideQuery();
  if (!mq) return () => {};
  const handler = (e: MediaQueryListEvent): void => listener(e.matches);
  mq.addEventListener('change', handler);
  return () => mq.removeEventListener('change', handler);
}

/**
 * 広い画面でシート・確認ダイアログを寄せる場所(play 画面の右の列)。
 * host の中に `.sheet-dock` があればそれ。狭い画面やドックのない画面では null。
 */
export function sheetDock(host: HTMLElement): HTMLElement | null {
  if (!isWide()) return null;
  return host.closest<HTMLElement>('.screen')?.querySelector<HTMLElement>('.sheet-dock') ?? null;
}

/**
 * 重ねて出す箱(シート・ダイアログ)を、広い画面では右の列の下部に置く。
 * 画面の大きさや幅の条件が変わるたびに置き直す。戻り値で後片づけ。
 */
export function dockOverlay(host: HTMLElement, overlay: HTMLElement, box: HTMLElement): () => void {
  const place = (): void => {
    const dock = sheetDock(host);
    overlay.classList.toggle('docked', dock !== null);
    if (!dock) {
      box.style.removeProperty('left');
      box.style.removeProperty('width');
      box.style.removeProperty('bottom');
      box.style.removeProperty('max-height');
      box.style.removeProperty('--dock-height');
      return;
    }
    const r = dock.getBoundingClientRect();
    // 解説のシートは図が大きいので、右の列より広く、画面の半分ほどにする(右端は列にそろえる)
    const width = box.classList.contains('explain') ? Math.max(r.width, Math.min(window.innerWidth * 0.5, r.right)) : r.width;
    box.style.left = `${r.right - width}px`;
    box.style.width = `${width}px`;
    box.style.bottom = `${Math.max(0, window.innerHeight - r.bottom)}px`;
    box.style.maxHeight = `${r.height}px`;
    box.style.setProperty('--dock-height', `${r.height}px`); // 列いっぱいの高さにするシート(解説)が使う
  };
  place();
  const stop = onWideChange(place);
  window.addEventListener('resize', place);
  return () => {
    stop();
    window.removeEventListener('resize', place);
  };
}
