// 重い描画を 1 つずつ、間に画面の更新をはさんで進める待ち行列。順番が来る前に要らなくなったものは外せる。

export interface DrawQueue<T> {
  /** 末尾に足す。もう入っていれば何もしない。 */
  add(item: T): void;
  /** 順番が来る前に外す。 */
  remove(item: T): void;
}

/** `schedule` は「次の 1 つをいつ描くか」。1 回の呼び出しで 1 つだけ描く。 */
export function createDrawQueue<T>(draw: (item: T) => void, schedule: (run: () => void) => void): DrawQueue<T> {
  const waiting = new Set<T>();
  let scheduled = false;

  const request = (): void => {
    if (scheduled || waiting.size === 0) return;
    scheduled = true;
    schedule(step);
  };
  const step = (): void => {
    scheduled = false;
    const next = waiting.values().next();
    if (next.done) return;
    waiting.delete(next.value);
    request(); // 先に次を頼んでおく(1 つが失敗しても残りは描く)
    draw(next.value);
  };

  return {
    add: (item) => {
      waiting.add(item);
      request();
    },
    remove: (item) => {
      waiting.delete(item);
    },
  };
}
