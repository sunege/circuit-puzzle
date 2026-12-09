// 実験室の設定のシートを、設定を変えて画面を作り直したあとに開き直す頼み(T274)。
// 持ち方は lastClip.ts と同じ(モジュールの変数。セーブには入れない)。1 回取り出したら消える。

export interface LabSettingsReopen {
  /** シートの中のスクロール位置。 */
  scrollTop: number;
}

let pending: LabSettingsReopen | null = null;

/** 作り直す前に呼ぶ。作り直した画面が takeLabSettingsReopen で受け取り、シートを開き直す。 */
export function requestLabSettingsReopen(scrollTop: number): void {
  pending = { scrollTop };
}

/** 頼みを取り消す(作り直しに失敗したとき)。 */
export function cancelLabSettingsReopen(): void {
  pending = null;
}

/** 頼みを 1 回だけ取り出す。なければ null。 */
export function takeLabSettingsReopen(): LabSettingsReopen | null {
  const r = pending;
  pending = null;
  return r;
}
