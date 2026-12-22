import type { BoardState } from '../../board/model';
import type { Evaluation } from '../../stages/evaluate';
import type { StageDef } from '../../stages/types';
import type { GraphGeometry } from '../graph';
import type { GraphZoom } from '../graphRange';
import type { LabGraphView } from '../labView';
import type { ScopeLine } from '../graphScope';
import type { LabRefine } from './labRefine';
import type { MeasureHints, MeasureStatus, Measurement } from '../measure';
import type { PlaybackView } from '../playback';
import type { PlaybackKey } from '../playbackKeys';
import type { GraphModeButton } from './graphModeButton';
import type { LabSweep } from './labSweep';
import type { TargetToggle } from './targetToggle';

export interface MeasureControllerOptions {
  stage: StageDef;
  /** 「▶ 出力」ボタン。中身(文字と印)はここで作る。 */
  runButton: HTMLButtonElement;
  /** ボタンの呼び名(省くと「出力」。音響モードの実験室は「発音」。T269)。 */
  runLabel?: string;
  /** 見出し行の測定結果の欄(1 行に収める)。 */
  infoEl: HTMLElement;
  /** 外れたときの手がかりが変わった(なければ null)。状態の行(graphStatus)に出す。 */
  onHints(hints: MeasureHints | null, measurement?: Measurement | null, status?: MeasureStatus): void;
  graphSvg: SVGSVGElement;
  /** グラフ本体。演出中にタップすると飛ばす。 */
  graphBody: HTMLElement;
  /** 盤の svg。演出中は .powered を付け(盤の道具を隠す)、配線に電流の流れ(flowLayer)を重ねる。 */
  boardSvg: SVGSVGElement;
  /** 演出中に編集を受け付けない要素(inert にする)。 */
  lockEls: HTMLElement[];
  /** 確定した盤面(履歴の現在値)。 */
  getPresent(): BoardState;
  /** 盤面の評価(同じ盤面ならキャッシュを返してよい)。 */
  evaluate(board: BoardState): Evaluation;
  /** 「出力」・「▶ 発音」で測れたとき、グラフを畳んで(帯に縮めて)いたら開く。 */
  ensureGraphOpen(): void;
  /** 再生の行を ✕ か Esc で閉じた(盤の編集で閉じたときは呼ばない。T374)。 */
  onPlaybackClose?(): void;
  /** 合格した(帯の光と「一致!」を見せたあと)。クリアの記録と結果シートを出す。 */
  onPass(measurement: Measurement): void;
  /** グラフの見せ方(全体 / 判定区間の拡大)。 */
  getZoom(): GraphZoom;
  /** 見せ方の切り替えボタン。演出中は押せなくする。 */
  zoomButton?: HTMLButtonElement | null;
  /** 実験室のグラフの種類の切り替え(T98・T130)。 */
  mode?: GraphModeButton;
  /** いま盤に出している盤面(調整・移動の途中の仮の盤面を含む)。測定した盤面と同じなら試しの線は出さない。 */
  getShown?(): BoardState;
  /** 回路図のスイッチ記号を描く時刻が変わった(再生の行を出している間は再生の時刻、測定した盤面のままなら観測時間の最後、それ以外は 0。T71・T83)。 */
  onSwitchTime?(t: number): void;
  /** 再生の段階と時刻が変わった(再生の行を閉じた・測定が古くなったら null。T83)。 */
  onPlayback?(view: PlaybackView | null): void;
  /** 盤の右下の隅・道具の行・テスターのボタン(再生の行と入れ替える。T83)。 */
  corner?: HTMLElement | null;
  tools?: HTMLElement | null;
  tester?: HTMLElement | null;
  /** 元に戻す・やり直す・全消去の入れ物(再生の行を出している間は下端の行へ移す)。 */
  history?: HTMLElement | null;
  /** 「出力」を押したときに呼ばれる(はじめの案内が段階を見直す。T63)。 */
  onChange?(): void;
  /** 実験室のグラフの表示の状態(T125)と、凡例を押したとき(測定点 p の表示・非表示を切り替える)。 */
  labView?: () => LabGraphView;
  onToggleProbe?(p: number, current?: string): void;
  /** 拡大した区間を細かく計算し直した結果(T129)。 */
  labRefine?: LabRefine;
  /** 周波数特性(T131)。 */
  labSweep?: LabSweep;
  /** 水平カーソルをドラッグ・キーで動かした(i 本目を電圧 v へ。T127)。 */
  onMoveCursor?(i: number, v: number): void;
  targetToggle?: TargetToggle; // 凡例の「目標」「許容幅」の出し隠し(パズルの面)
  /** オシロ(T257): いまの回路の評価 now(解けなければ最後の出力の評価 last を薄く)からグラフに重ねる線と、描き直しの判定の文字(ピン・出し隠し)。 */
  scope?: { lines(now: Evaluation | null, last: Evaluation | null): ScopeLine[]; key(): string };
}

export interface MeasureController {
  /** 「出力」を押したときと同じ。animate = false なら演出なしで結果まで進む。 */
  start(animate?: boolean): void;
  /** ボタンの文字を一時的に変える(鳴っている間の「■ 止める」。null で元に戻す。変更の印は残る。T269)。 */
  setRunText(text: string | null): void;
  /** 演出中なら飛ばして結果へ進む。 */
  skip(): void;
  /** 一度でも「出力」したか(この画面の中だけ)。 */
  hasRun(): boolean;
  /** 最後の測定(盤面と評価。まだなら null)。 */
  last(): Measurement | null;
  /** 直前に描いたグラフの座標(まだなら null。実験室の「表示」が使う。T126)。 */
  geometry(): GraphGeometry | null;
  /** 最後に測定した盤面(まだなら null)。 */
  measuredBoard(): BoardState | null;
  /** 演出中か(盤の編集・元に戻すなどを止める)。 */
  busy(): boolean;
  /** 盤面の評価が変わった・確定した盤面が変わった・グラフの大きさが変わったときに呼ぶ。ev を渡すと今の盤面の評価を更新する。 */
  refresh(ev?: Evaluation | null): void;
  /** 盤の電流の流れを止める(道具の行のテスターをオンにしたとき。次の「出力」まで戻らない)。 */
  stopFlow(): void;
  /** 再生の行を出している間の段階と時刻(出していなければ null。T83)。 */
  playback(): PlaybackView | null;
  /** 再生の時刻を t へ動かして paused にする(再生の行がないときは何もしない。T270 の「▶ 発音」の再生位置の線)。 */
  seekPlayback(t: number): void;
  /** 再生のキー操作(T84)。再生の行がない・1 回目の再生や合格の演出の最中は何もしない。 */
  playbackKey(k: PlaybackKey): void;
  /** 盤を描き直したあとに呼ぶ(電流の流れの層が外れていたら付け直す)。 */
  reattach(): void;
  /** 盤面 board のスイッチ記号を描く時刻(再生中なら再生の時刻、測定した盤面なら最後、違えば 0)。 */
  boardTime(board: BoardState): number;
  destroy(): void;
}
