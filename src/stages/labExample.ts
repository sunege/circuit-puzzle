// 面の想定解を実験室の回路に写す(回路例の土台。T242)。純粋。
import type { BoardState, GridPoint, PlacedPart, Wire } from '../board/model';
import type { SwitchTiming } from '../board/model';
import type { LabFile } from '../game/labFile';
import { toLabFile } from '../game/labFile';
import type { SpdtEvent, SwitchEvent } from '../sim/types';
import { BOX_ID_PREFIX, isBoxId } from '../board/blackBox';
import { DEFAULT_LAB_SETTINGS, LAB_DEFAULT_SOUND_SCALE_V, LAB_SIZES, labStageFor } from './lab';
import type { LabSettings } from './lab';
import type { StageDef } from './types';
import { withStageFixtures } from './types';
import { displayNo } from './worlds';

/** 面の盤が入る一番小さな実験室の大きさ。入るものがなければ null。 */
export function labSizeFor(stage: Pick<StageDef, 'board'>): { cols: number; rows: number } | null {
  return LAB_SIZES.find((z) => z.cols >= stage.board.cols && z.rows >= stage.board.rows) ?? null;
}

/** 面のスイッチの時刻(`switchEvents`)を、部品の timing に写す。最初の t = 0 の切り替えは最初の状態になる。 */
function timingOf(states: { t: number; on: boolean }[]): SwitchTiming {
  let on = false;
  let start: 0 | 1 = 0;
  const flips: number[] = [];
  states.forEach((e, i) => {
    if (i === 0 && e.t === 0) {
      on = e.on;
      start = e.on ? 1 : 0;
    } else if (e.on !== on) {
      flips.push(e.t);
      on = e.on;
    }
  });
  return { start, flips };
}

/** `switchEvents` から、スイッチ・切替スイッチの timing を作る。 */
export function switchTimings(events: NonNullable<StageDef['switchEvents']>): { switch?: SwitchTiming; spdt?: SwitchTiming } {
  const out: { switch?: SwitchTiming; spdt?: SwitchTiming } = {};
  if (events.switch) out.switch = timingOf((events.switch as SwitchEvent[]).map((e) => ({ t: e.t, on: e.closed })));
  if (events.spdt) out.spdt = timingOf((events.spdt as SpdtEvent[]).map((e) => ({ t: e.t, on: e.to === 'b' })));
  return out;
}

const shiftPoint = (p: GridPoint, dy: number): GridPoint => ({ x: p.x, y: p.y + dy });

/** 箱の中身の id(box-…)を、ふつうの部品の id にする(box- の id は盤で特別に扱われるため)。 */
const plainId = (id: string): string => (isBoxId(id) ? `bx${id.slice(BOX_ID_PREFIX.length)}` : id);

/** 面の電圧の測定点(probes に出てくる順、重複なし)を、実験室の OUT1〜3 に当てた対応。測るものがなければ空。 */
export function exampleMarkerLabels(stage: StageDef): { stage: string; lab: string }[] {
  const names: string[] = [];
  for (const p of stage.probes) if (p.kind === 'voltage' && !names.includes(p.marker)) names.push(p.marker);
  return names.map((m, i) => ({ stage: m, lab: `OUT${i + 1}` }));
}

/**
 * 面の想定解を実験室の回路ファイルに写す。固定部品・固定の配線・箱の中身も、ふつうの部品・配線として含める。
 * 盤は面が入る一番小さな実験室の大きさで、GND の行をそろえて縦にずらす。設定は面の観測時間・刻み。
 */
export function stageExampleFile(stage: StageDef): LabFile {
  const size = labSizeFor(stage);
  if (!size) throw new Error(`ステージ ${stage.id}: 実験室のボードに入りません`);
  const dy = size.rows - stage.board.rows;
  const full = withStageFixtures(stage, stage.reference);
  const timings = stage.switchEvents ? switchTimings(stage.switchEvents) : {};
  const parts = full.parts.map((p): PlacedPart => {
    const { fixed: _fixed, ...rest } = p;
    const q: PlacedPart = { ...rest, id: plainId(p.id), y: p.y + dy };
    if (p.type === 'switch' && timings.switch) q.timing = { start: timings.switch.start, flips: [...timings.switch.flips] };
    if (p.type === 'spdt' && timings.spdt) q.timing = { start: timings.spdt.start, flips: [...timings.spdt.flips] };
    return q;
  });
  const wires = full.wires.map((w): Wire => {
    const { fixed: _fixed, ...rest } = w;
    return { ...rest, id: plainId(w.id), from: shiftPoint(w.from, dy), to: shiftPoint(w.to, dy) };
  });
  const settings: LabSettings = { durationS: stage.durationS, cols: size.cols, rows: size.rows, dtS: stage.dtS ?? 1e-3 };
  if (stage.sound === true) {
    settings.mode = 'audio'; // 音の面は音響モードで開く(T269)
    settings.soundScaleV = stage.soundScaleV ?? LAB_DEFAULT_SOUND_SCALE_V;
  }
  const homes = labStageFor({ ...DEFAULT_LAB_SETTINGS, cols: size.cols, rows: size.rows }).markers;
  const moves: Record<string, GridPoint> = {};
  const labels = exampleMarkerLabels(stage);
  const moved = new Map(stage.markers.map((m) => [m.label, shiftPoint(m, dy)]));
  for (const l of labels) {
    const to = moved.get(l.stage);
    const home = homes.find((m) => m.label === l.lab);
    if (to && home && (to.x !== home.x || to.y !== home.y)) moves[l.lab] = to;
  }
  // 測る電圧がない面(電流計だけ)は OUT1 を残す(測定点は 1 つ以上必要)
  const keep = labels.length > 0 ? labels.map((x) => x.lab) : ['OUT1'];
  const off = homes.map((m) => m.label).filter((l) => !keep.includes(l));
  const board: BoardState = { parts, wires };
  if (Object.keys(moves).length > 0) board.markerMoves = moves;
  board.markerOff = off;
  return toLabFile(`ステージ ${displayNo(stage.id)} ${stage.circuitName}`, settings, board);
}
