/**
 * 「いまの回路」(試しの点線。T67)を出すかどうか。グラフの凡例の「いまの回路」(狭いと「試し」)で切り替える。
 * 既定はオン。面を移っても保つ(同じアプリの中だけ。保存しない)。
 */
let liveOn = true;

export const isLiveOn = (): boolean => liveOn;

export function toggleLiveOn(): void {
  liveOn = !liveOn;
}
