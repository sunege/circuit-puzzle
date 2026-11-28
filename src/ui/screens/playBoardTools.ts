import { h } from '../dom';
import type { BoardInteraction } from '../board/interaction';
import { SHORTCUTS } from './playKeys';

export interface BoardToolButtons {
  tester: HTMLButtonElement;
  select: HTMLButtonElement;
  erase: HTMLButtonElement;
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
  const select = h(
    'button',
    { class: 'btn board-select', type: 'button', 'aria-pressed': 'false', 'aria-label': '範囲選択(囲んだ部品と配線をまとめて選ぶ)', title: '範囲選択 (Shift+ドラッグ)' },
    '範囲',
  );
  const erase = h(
    'button',
    { class: 'btn board-erase', type: 'button', 'aria-pressed': 'false', 'aria-label': '消しゴム(なぞった配線を消す)', title: '消しゴム (なぞった配線を消す)' },
    '消す',
  );
  if (locked) select.hidden = erase.hidden = true;
  if (!lab) return { tester, select, erase };
  const probe = h(
    'button',
    { class: 'btn board-probe', type: 'button', 'aria-pressed': 'false', 'aria-label': '測定点を足す(盤面をタップして置く)', title: '測定点を足す(3 つまで)' },
    '＋ 測定点',
  );
  return { tester, select, erase, probe };
}

export interface BoardTools {
  /** interaction 側でツールが切れたとき、ボタンの見た目を合わせる。 */
  sync(): void;
  /** テスターの「2 点の差」(状態の行に出す)。 */
  setTesterDiff(text: string | null): void;
}

/**
 * テスター・範囲・消すは同時にオンにならない(1 つをオンにすると他はオフ)。
 * ボタンのクリックを interaction につなぐ。
 */
export function attachBoardTools(
  buttons: BoardToolButtons,
  interaction: BoardInteraction,
  setTesterRow: (on: boolean, diff: string | null) => void,
): BoardTools {
  let testerOn = false;
  let testerDiff: string | null = null;
  const syncTesterRow = (): void => setTesterRow(testerOn, testerDiff);
  const sync = (): void => {
    const tool = interaction.getTool();
    for (const [button, on] of [
      [buttons.tester, interaction.isTester()],
      [buttons.select, tool === 'select'],
      [buttons.erase, tool === 'erase'],
    ] as const) {
      button.classList.toggle('on', on);
      button.setAttribute('aria-pressed', String(on));
    }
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
    testerOn = on;
    interaction.setTester(on);
    syncTesterRow();
    sync();
  };
  const toggleTool = (tool: 'select' | 'erase'): void => {
    const on = interaction.getTool() !== tool;
    if (on && interaction.isTester()) setTester(false);
    interaction.setTool(on ? tool : null);
    sync();
  };
  buttons.tester.addEventListener('click', () => setTester(!interaction.isTester()));
  buttons.select.addEventListener('click', () => toggleTool('select'));
  buttons.erase.addEventListener('click', () => toggleTool('erase'));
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
