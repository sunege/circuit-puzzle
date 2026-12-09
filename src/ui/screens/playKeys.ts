import { h } from '../dom';
import { playbackKeyAction } from '../playbackKeys';
import type { PlaybackKey } from '../playbackKeys';

// play 画面のキーボード操作(T34)。Delete・R・Esc・[ ] は盤面の選択(board/selection.ts)が扱う。

export interface PlayKeyActions {
  /** true の間はどのキーも効かない(シート・ダイアログが開いている・測定の演出中)。 */
  isBlocked(): boolean;
  undo(): void;
  redo(): void;
  toggleTester(): void;
  zoomIn(): void;
  zoomOut(): void;
  fit(): void;
  /** 「出力」。押せないときは何もしない実装を渡す。 */
  run(): void;
  /** 再生の行が出ているか(T84。出ている間だけ Space・←/→・Home/End・Esc が再生の操作になる)。 */
  playbackActive(): boolean;
  playback(key: PlaybackKey): void;
  /** 選んでいるものをコピーする(T254)。コピーしたら true。 */
  copy(): boolean;
  /** コピーしたものを貼る(T254)。貼れたら true。 */
  paste(): boolean;
  /** Esc で先に外すもの(部品・配線・範囲・トレイの選択や道具)があるか。あれば Esc は再生の ✕ にしない。 */
  hasSelection(): boolean;
}

/** ボタンの title とヘルプに出すショートカットの表記。 */
export const SHORTCUTS = {
  undo: 'Ctrl/⌘+Z',
  redo: 'Ctrl/⌘+Shift+Z',
  copy: 'Ctrl/⌘+C',
  paste: 'Ctrl/⌘+V',
  tester: 'T',
  zoomIn: '+',
  zoomOut: '−',
  fit: 'F',
  run: 'Enter',
} as const;

/** 「? 操作」のシートに出す一覧。 */
const HELP_ROWS: ReadonlyArray<readonly [string, string]> = [
  ['Enter', '出力(測定する)'],
  ['T', 'テスターの切り替え'],
  ['+ / −', '拡大 / 縮小'],
  ['F', '回路に合わせる'],
  ['R', '選んだ部品を回す'],
  ['Delete / Backspace', '選んだ部品・配線(まとめて選んだものも)を消す'],
  ['[ / ]', '選んだ可変抵抗・可変コンデンサを調整(Shift で 10 段ずつ)'],
  ['Esc', '選択をやめる(再生の行が出ているときは編集に戻る)'],
  ['Space', '再生の行: 再生 / 一時停止'],
  ['← / →', '再生の行: 時刻を動かす(Shift で大きく)。Home / End で先頭 / 最後'],
  ['Ctrl/⌘+C / Ctrl/⌘+V', '選んだ部品・配線をコピー / 貼り付け'],
  ['右クリック(何もない所)', 'コピーしたものをその場所の近くに貼る(PC)'],
  ['Ctrl/⌘+Z', '元に戻す'],
  ['Ctrl/⌘+Shift+Z・Ctrl+Y', 'やり直す'],
  ['ドラッグ(何もない所)', 'ボードを動かす'],
  ['ホイール', 'ボードを動かす(Ctrl/⌘ を押しながらで拡大縮小)'],
  ['接続点からドラッグ', '配線を引く'],
  ['Shift + ドラッグ(何もない所)', '囲んだ部品と配線をまとめて選ぶ(「範囲」ボタンでも)'],
  ['配線をダブルクリック', 'つながった配線をまとめて選ぶ'],
  ['部品をダブルクリック', '回す'],
];

/** 操作の一覧(シートの本文)。 */
export function shortcutHelpBody(): Node[] {
  return [
    h(
      'dl',
      { class: 'help-list' },
      ...HELP_ROWS.flatMap(([key, what]) => [h('dt', {}, key), h('dd', {}, what)]),
    ),
  ];
}

/** 文字の入力欄か。 */
function isTextField(t: EventTarget | null): boolean {
  return t instanceof HTMLInputElement || t instanceof HTMLTextAreaElement || t instanceof HTMLSelectElement || (t instanceof HTMLElement && t.isContentEditable);
}

/** Enter をそのまま渡すべき要素(ボタン・リンク・押せる要素)にフォーカスがあるか。 */
function isPressable(t: EventTarget | null): boolean {
  return t instanceof Element && t.closest('button, a[href], [role="button"], [role="tab"], summary') !== null;
}

/** キー操作を window に登録する。戻り値で外す。 */
export function attachPlayKeys(a: PlayKeyActions): () => void {
  // 盤面の Esc(選択を外す)は先に走って選択を消すので、その前の状態を覚えておく
  let hadSelection = false;
  const onEscCapture = (e: KeyboardEvent): void => {
    if (e.key === 'Escape') hadSelection = a.hasSelection();
  };
  const onKey = (e: KeyboardEvent): void => {
    if (e.defaultPrevented || a.isBlocked() || isTextField(e.target)) return;
    const key = e.key.toLowerCase();
    if (e.ctrlKey || e.metaKey) {
      // Ctrl/⌘+Z で元に戻す、Ctrl/⌘+Shift+Z(または Ctrl+Y)でやり直す
      if (e.altKey) return;
      if (key === 'z') {
        e.preventDefault();
        if (e.shiftKey) a.redo();
        else a.undo();
      } else if (key === 'y') {
        e.preventDefault();
        a.redo();
      } else if (key === 'c' && !e.shiftKey) {
        if (a.copy()) e.preventDefault();
      } else if (key === 'v' && !e.shiftKey) {
        if (a.paste()) e.preventDefault();
      }
      return;
    }
    if (e.altKey) return;
    const pk = a.playbackActive() ? playbackKeyAction(e) : null;
    if (pk) {
      // ボタンにフォーカスがあるときの Space はそのボタンに任せる(⏯ が二重に働かないように)
      if (pk.kind === 'toggle' && (e.repeat || isPressable(e.target))) return;
      if (pk.kind === 'close' && hadSelection) return;
      if (pk.kind !== 'close') e.preventDefault();
      a.playback(pk);
      return;
    }
    if (key === 't') {
      if (!e.repeat) a.toggleTester();
    } else if (key === '+' || key === '=' || key === ';') {
      // JIS 配列の + は Shift+; 、US 配列は Shift+=(Shift なしでも拡大にする)
      e.preventDefault();
      a.zoomIn();
    } else if (key === '-' || key === '_') {
      e.preventDefault();
      a.zoomOut();
    } else if (key === 'f') {
      a.fit();
    } else if (key === 'enter') {
      if (e.repeat || isPressable(e.target)) return;
      e.preventDefault();
      a.run();
    }
  };
  window.addEventListener('keydown', onEscCapture, true);
  window.addEventListener('keydown', onKey);
  return () => {
    window.removeEventListener('keydown', onEscCapture, true);
    window.removeEventListener('keydown', onKey);
  };
}
