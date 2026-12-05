import { h } from '../dom';
import type { BoardInteraction } from '../board/interaction';
import { SHORTCUTS } from './playKeys';

export interface BoardToolButtons {
  tester: HTMLButtonElement;
  /** 「ピンを外す」(ピンがあるときだけ出す。T123)。 */
  testerClear: HTMLButtonElement;
  /** テスターと「ピンを外す」を並べた入れ物(再生の行にはこれごと移す。CSS は display: contents)。 */
  testerGroup: HTMLElement;
  select: HTMLButtonElement;
  erase: HTMLButtonElement;
  /** 「📋 貼り付け」(T254)。コピーしたものがなければ disabled。故障の面では隠す。 */
  paste: HTMLButtonElement;
  /** 実験室だけ: 「＋ 測定点」(T90)。 */
  probe?: HTMLButtonElement;
}

/** 盤の右下に並べるテスター・範囲・消すのボタン。実験室は「＋ 測定点」も。 */
/** locked: 盤を編集できない面(故障の面。T104)。「範囲」「消す」を隠す。 */
export function createBoardToolButtons(lab = false, locked = false): BoardToolButtons {
  const tester = h(
    'button',
    { class: 'btn board-tester', type: 'button', 'aria-pressed': 'false', 'aria-label': 'テスター(点の電圧を測る)', title: `テスター (${SHORTCUTS.tester})` },
    'テスター',
  );
  const testerClear = h(
    'button',
    { class: 'btn tester-clear', type: 'button', 'aria-label': 'テスターのピンを全部外す', title: 'テスターのピンを全部外す', hidden: '' },
    'ピンを外す',
  );
  const testerGroup = h('span', { class: 'tester-group' }, tester, testerClear);
  const select = h(
    'button',
    { class: 'btn board-select', type: 'button', 'aria-pressed': 'false', 'aria-label': '範囲選択(囲んだ部品と配線をまとめて選ぶ)', title: '範囲選択 (Shift+ドラッグ)' },
    '範囲',
  );
  const erase = h(
    'button',
    { class: 'btn board-erase', type: 'button', 'aria-pressed': 'false', 'aria-label': '消しゴム(なぞった配線と部品を消す)', title: '消しゴム(なぞった配線と部品を消す)' },
    '消す',
  );
  const paste = h(
    'button',
    { class: 'btn board-paste', type: 'button', 'aria-label': 'コピーした部品と配線を貼り付ける', title: `貼り付け (${SHORTCUTS.paste})`, disabled: '' },
    '📋',
    h('span', { class: 'wide-only' }, ' 貼り付け'), // スマホ幅では絵だけ(道具の行に収める)
  );
  if (locked) select.hidden = erase.hidden = paste.hidden = true;
  if (!lab) return { tester, testerClear, testerGroup, select, erase, paste };
  const probe = h(
    'button',
    { class: 'btn board-probe', type: 'button', 'aria-pressed': 'false', 'aria-label': '測定点を足す(盤面をタップして置く)', title: '測定点を足す(3 つまで)' },
    '＋ 測定点',
  );
  return { tester, testerClear, testerGroup, select, erase, paste, probe };
}

export interface BoardTools {
  /** interaction 側でツールが切れたとき、ボタンの見た目を合わせる。 */
  sync(): void;
  /** テスターの「2 点の差」(状態の行に出す)。 */
  setTesterDiff(text: string | null): void;
}

/**
 * テスター(ピンを立てる)・範囲・消すは同時にオンにならない(1 つをオンにすると他はオフ)。
 * ボタンのクリックを interaction につなぐ。テスターを切ってもピンは残り、
 * 「2 点の差」は刺したままの間も状態の行に出す(T123)。
 * setTesterRow(show, diff): 状態の行のテスターの文字。onTesterOn: 道具の行でピンを立てる状態にしたとき。
 */
export function attachBoardTools(
  buttons: BoardToolButtons,
  interaction: BoardInteraction,
  setTesterRow: (show: boolean, diff: string | null) => void,
  onTesterOn?: () => void,
): BoardTools {
  let testerDiff: string | null = null;
  // ピンを立てる間は案内か差を、刺したままの間は差だけを出す
  const syncTesterRow = (): void => setTesterRow(interaction.isTester() || testerDiff !== null, testerDiff);
  const sync = (): void => {
    const pins = interaction.testerPins();
    const pinned = !interaction.isTester() && pins > 0;
    buttons.tester.classList.toggle('has-pins', pinned);
    if (pinned) buttons.tester.dataset.pins = String(pins);
    else delete buttons.tester.dataset.pins;
    buttons.tester.setAttribute('aria-label', pinned ? `テスター(点の電圧を測る。ピン ${pins} 本を刺したまま)` : 'テスター(点の電圧を測る)');
    buttons.testerClear.hidden = pins === 0;
    syncTesterRow();
    const tool = interaction.getTool();
    for (const [button, on] of [
      [buttons.tester, interaction.isTester()],
      [buttons.select, tool === 'select'],
      [buttons.erase, tool === 'erase'],
    ] as const) {
      button.classList.toggle('on', on);
      button.setAttribute('aria-pressed', String(on));
    }
    buttons.paste.disabled = !interaction.canPaste();
    if (buttons.probe) {
      const on = interaction.isProbeArmed();
      buttons.probe.classList.toggle('on', on);
      buttons.probe.setAttribute('aria-pressed', String(on));
      buttons.probe.disabled = !on && !interaction.canAddProbe();
      buttons.probe.title = buttons.probe.disabled ? '測定点は 3 つまでです' : '測定点を足す(3 つまで)';
    }
  };
  const setTester = (on: boolean): void => {
    if (on) interaction.setTool(null);
    if (on) interaction.setProbeArmed(false);
    interaction.setTester(on);
    if (on) onTesterOn?.();
    sync();
  };
  const toggleTool = (tool: 'select' | 'erase'): void => {
    const on = interaction.getTool() !== tool;
    if (on && interaction.isTester()) setTester(false);
    interaction.setTool(on ? tool : null);
    sync();
  };
  buttons.tester.addEventListener('click', () => setTester(!interaction.isTester()));
  buttons.testerClear.addEventListener('click', () => {
    interaction.clearTesterPins();
    sync();
  });
  buttons.select.addEventListener('click', () => toggleTool('select'));
  buttons.erase.addEventListener('click', () => toggleTool('erase'));
  buttons.paste.addEventListener('click', () => {
    interaction.paste();
    sync(); // テスターがオフになったかもしれない
  });
  buttons.probe?.addEventListener('click', () => {
    if (interaction.isTester()) setTester(false);
    interaction.setProbeArmed(!interaction.isProbeArmed());
    sync();
  });
  sync();
  return {
    sync,
    setTesterDiff: (text) => {
      testerDiff = text;
      syncTesterRow();
    },
  };
}
