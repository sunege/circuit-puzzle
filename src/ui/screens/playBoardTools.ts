import { h } from '../dom';
import type { BoardInteraction } from '../board/interaction';
import { toolButton } from '../toolIcons';
import { SHORTCUTS } from './playKeys';

export interface BoardToolButtons {
  tester: HTMLButtonElement;
  /** テスターの真上の「外す」(ピンがあるときだけ出す。T123)。 */
  testerClear: HTMLButtonElement;
  /** テスター・オシロと、それぞれの「外す」の入れ物(再生の行にはこれごと移す)。 */
  testerGroup: HTMLElement;
  /** オシロの面だけ(T257): 「オシロ」とその真上の「外す」(ピンがあるときだけ出す)。 */
  scope?: HTMLButtonElement;
  scopeClear?: HTMLButtonElement;
  select: HTMLButtonElement;
  erase: HTMLButtonElement;
  /** 「範囲」「消す」「貼り付け」の入れ物(道具の行に置く。故障の面では丸ごと隠す)。 */
  editGroup: HTMLElement;
  /** 「貼り付け」(T254)。コピーしたものがなければ disabled。故障の面では隠す。 */
  paste: HTMLButtonElement;
  /** 実験室だけ: 「測定点」(T90)。 */
  probe?: HTMLButtonElement;
}

/** 盤の右下に並べるテスター・範囲・消すのボタン。実験室は「測定点」も。 */
/** locked: 盤を編集できない面(故障の面。T104)。「範囲」「消す」を隠す。scope: 「オシロ」を出す面(T257)。 */
export function createBoardToolButtons(lab = false, locked = false, withScope = false): BoardToolButtons {
  const tester = toolButton('board-tester', 'measure', 'tester', 'テスター', {
    'aria-pressed': 'false',
    'aria-label': 'テスター(点の電圧を測る)',
    title: `テスター (${SHORTCUTS.tester})`,
  });
  const testerClear = createClearButton('tester-clear', 'テスターのピンを全部外す');
  const scope = withScope ? createScopeButtons() : null;
  // 「外す」はそれぞれのボタンの真上に浮かせる(375 px の道具の行に入らないため)
  // 実験室だけ: 「測定点」(T90)。テスター・オシロと同じ大きさのボタンで、その横に並べる
  const probe = lab
    ? toolButton('board-probe', 'measure', 'probe', '測定点', {
        'aria-pressed': 'false',
        'aria-label': '測定点を足す(ボードをタップして置く)',
        title: '測定点を足す(3 つまで)',
      })
    : undefined;
  const testerGroup = h('span', { class: 'tester-group tool-group' }, pinSlot(tester, testerClear), ...(scope ? [pinSlot(scope.button, scope.clear)] : []), ...(probe ? [probe] : []));
  const select = toolButton('board-select', 'edit', 'select', '範囲', {
    'aria-pressed': 'false',
    'aria-label': '範囲選択(囲んだ部品と配線をまとめて選ぶ)',
    title: '範囲選択 (Shift+ドラッグ)',
  });
  const erase = toolButton('board-erase', 'edit', 'erase', '消す', {
    'aria-pressed': 'false',
    'aria-label': '消しゴム(なぞった配線と部品を消す)',
    title: '消しゴム(なぞった配線と部品を消す)',
  });
  const paste = toolButton('board-paste', 'edit', 'paste', '貼り付け', {
    'aria-label': 'コピーした部品と配線を貼り付ける',
    title: `貼り付け (${SHORTCUTS.paste}。何もない所を右クリックでその場所に)`,
    disabled: '',
  });
  if (locked) select.hidden = erase.hidden = paste.hidden = true;
  const editGroup = h('span', { class: 'tool-group edit-group' }, select, erase, paste);
  editGroup.hidden = locked;
  return { tester, testerClear, testerGroup, select, erase, paste, editGroup, scope: scope?.button, scopeClear: scope?.clear, probe };
}

/** ピンを全部外す「外す」ボタン(どのピンかは真下のボタンで分かるので、文字は短くする)。 */
function createClearButton(cls: string, label: string): HTMLButtonElement {
  return h('button', { class: `btn pin-clear ${cls}`, type: 'button', 'aria-label': label, title: label, hidden: '' }, '外す');
}

/** 道具のボタンと、その真上に浮かせる「外す」の組。 */
function pinSlot(button: HTMLButtonElement, clear: HTMLButtonElement): HTMLElement {
  return h('span', { class: 'pin-slot' }, button, clear);
}

/** 「オシロ」とその「外す」。 */
function createScopeButtons(): { button: HTMLButtonElement; clear: HTMLButtonElement } {
  const button = toolButton('board-scope', 'measure', 'scope', 'オシロ', {
    'aria-pressed': 'false',
    'aria-label': 'オシロ(点の電圧の波形をグラフに重ねる)',
    title: 'オシロ(点の電圧の波形をグラフに重ねる。2 本まで)',
  });
  const clear = createClearButton('scope-clear', 'オシロのピンを外す');
  return { button, clear };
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
 * setTesterRow(show, diff): 状態の行のテスターの文字。onTesterOn: 道具の行でピンを立てる状態(テスター・オシロ)にしたとき。
 * onSync: ボタンの見た目を直したあとに毎回(オシロの状態の行の案内 T257・「道具」の字 T374)。
 */
export function attachBoardTools(
  buttons: BoardToolButtons,
  interaction: BoardInteraction,
  setTesterRow: (show: boolean, diff: string | null) => void,
  onTesterOn?: () => void,
  onSync?: () => void,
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
    if (buttons.scope && buttons.scopeClear) {
      const n = interaction.scopePins().ch.filter((p) => p !== null).length;
      buttons.scope.classList.toggle('has-pins', !interaction.isScope() && n > 0);
      buttons.scopeClear.hidden = n === 0;
    }
    const tool = interaction.getTool();
    for (const [button, on] of [
      [buttons.tester, interaction.isTester()],
      ...(buttons.scope ? [[buttons.scope, interaction.isScope()] as const] : []),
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
    onSync?.();
  };
  const setTester = (on: boolean): void => {
    if (on) interaction.setTool(null);
    if (on) interaction.setProbeArmed(false);
    interaction.setTester(on);
    if (on) onTesterOn?.();
    sync();
  };
  const setScope = (on: boolean): void => {
    if (on) interaction.setTool(null);
    interaction.setScope(on); // テスターの立てる状態は切れる(ピンは残る)
    if (on) onTesterOn?.();
    sync();
  };
  const toggleTool = (tool: 'select' | 'erase'): void => {
    const on = interaction.getTool() !== tool;
    if (on && interaction.isTester()) setTester(false);
    if (on && interaction.isScope()) setScope(false);
    interaction.setTool(on ? tool : null);
    sync();
  };
  buttons.tester.addEventListener('click', () => setTester(!interaction.isTester()));
  buttons.testerClear.addEventListener('click', () => {
    interaction.clearTesterPins();
    sync();
  });
  buttons.scope?.addEventListener('click', () => setScope(!interaction.isScope()));
  buttons.scopeClear?.addEventListener('click', () => {
    interaction.clearScopePins();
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
    if (interaction.isScope()) setScope(false);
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
