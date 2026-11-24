/** 状態を 1 つ持ち、変更を購読者に知らせる最小のストア。 */
export interface Store<T> {
  getState(): T;
  /** updater の戻り値が同じ参照なら何も通知しない。 */
  setState(updater: (state: T) => T): void;
  /** 戻り値の関数を呼ぶと購読を解除する。 */
  subscribe(listener: (state: T, prev: T) => void): () => void;
}

export function createStore<T>(initial: T): Store<T> {
  let state = initial;
  const listeners = new Set<(state: T, prev: T) => void>();
  return {
    getState: () => state,
    setState(updater) {
      const prev = state;
      const next = updater(prev);
      if (next === prev) return;
      state = next;
      // 通知中の購読・解除で反復が乱れないようにコピーして回す
      for (const l of [...listeners]) {
        if (listeners.has(l)) l(next, prev);
      }
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}
