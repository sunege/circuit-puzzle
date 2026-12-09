// 実験室のスペクトルを、時刻に合わせて描き直す(T278)。時刻が変わるたびに呼ばれる request を、
// 1 フレームに 1 回の描き直しにまとめる(測定点ごとに 8192 点の FFT をするため)。measureController から分けた。

export interface SpectrumFollowOptions {
  /** 今、時刻で描き直す必要があるか(スペクトルで、区間が時刻のまわりのとき)。 */
  active(): boolean;
  /** 時刻 t で描き直す。 */
  redraw(t: number): void;
  /** フレームの予約(テスト用。省くと requestAnimationFrame。なければ setTimeout)。戻り値は取り消し。 */
  schedule?(run: () => void): () => void;
}

export interface SpectrumFollow {
  /** 時刻が変わった。active でなければ何もしない。 */
  request(t: number): void;
  /** 予約を取り消す。 */
  cancel(): void;
}

const defaultSchedule = (run: () => void): (() => void) => {
  if (typeof requestAnimationFrame === 'function') {
    const id = requestAnimationFrame(run);
    return () => cancelAnimationFrame(id);
  }
  const id = setTimeout(run, 16);
  return () => clearTimeout(id);
};

export function createSpectrumFollow(o: SpectrumFollowOptions): SpectrumFollow {
  const schedule = o.schedule ?? defaultSchedule;
  let latest = 0;
  let undo: (() => void) | null = null;
  const run = (): void => {
    undo = null;
    if (o.active()) o.redraw(latest);
  };
  return {
    request(t) {
      if (!o.active()) return;
      latest = t;
      if (undo === null) undo = schedule(run);
    },
    cancel() {
      undo?.();
      undo = null;
    },
  };
}
