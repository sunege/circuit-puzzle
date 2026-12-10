// 仮のボタン「🎹 試し」(T284。T285 の鍵盤のパネルができたら消す): 押している間 A4 が鳴る。確かめる用で、`?debug`(開発時は常に)のときだけ。
import type { BoardState } from '../../board/model';
import type { StageDef } from '../../stages/types';
import { h } from '../dom';
import { noteHz } from './liveEngine';
import { createLivePlayer } from './livePlayer';

export interface LiveTrialOptions {
  stage: StageDef;
  getBoard(): BoardState;
  toast(text: string): void;
  /** 盤などが変わったときに呼ばれる(解除を返す) */
  subscribe(fn: () => void): () => void;
  /** デバッグの欄を出すか */
  enabled: boolean;
}

const A4 = 69;

export function createLiveTrialButton(o: LiveTrialOptions): { el: HTMLButtonElement; destroy(): void } {
  const el = h('button', { class: 'btn graph-live-trial', type: 'button', 'data-action': 'live-trial', title: '押している間 A4 が鳴ります(確かめる用)', hidden: '' }, '🎹 試し') as HTMLButtonElement;
  const player = createLivePlayer();
  player.onStatus((st) => {
    // 確かめる用: 直近 20 ms の最大と、追いつかなかった回数
    el.dataset.peak = Math.max(0, ...Array.from(st.scope, Math.abs)).toFixed(3);
    el.dataset.underruns = String(st.underruns);
  });
  let seen: BoardState | null = null;
  let held: string | null = null;
  const keyboardId = (): string | null => o.getBoard().parts.find((p) => p.type === 'keyboard')?.id ?? null;

  const sync = (): void => {
    const board = o.getBoard();
    el.hidden = !o.enabled || keyboardId() === null;
    if (el.hidden) {
      if (player.running()) player.stop();
      seen = null;
      return;
    }
    if (player.running() && board !== seen) player.update(board);
    seen = board;
  };
  const release = (): void => {
    if (held !== null) player.key(held, null);
    held = null;
  };
  el.addEventListener('pointerdown', (e) => {
    const id = keyboardId();
    if (!id) return;
    e.preventDefault();
    el.setPointerCapture?.(e.pointerId);
    held = id;
    if (!player.running()) {
      seen = o.getBoard();
      void player.start(seen, o.stage).then((r) => {
        if (r === 'noTap') o.toast('スピーカーか測定点 1 を置くと鳴ります');
        else if (r === 'invalid') o.toast('盤に誤りがあるので鳴らせません');
        else if (r !== 'ok') o.toast(`音を出せませんでした(${r.error})`);
      });
    }
    player.key(id, noteHz(A4));
  });
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) el.addEventListener(type, release);
  const unsubscribe = o.subscribe(sync);
  let destroyed = false;
  queueMicrotask(() => !destroyed && sync()); // getBoard は画面を組み終わってから呼べる(play.ts の presentBoard が後ろで決まる)
  return {
    el,
    destroy() {
      destroyed = true;
      unsubscribe();
      player.stop();
    },
  };
}
