import type { Wire } from '../board/model';
import type { StageDef } from './types';
import { checkConsistency } from './validateCheck';
import {
  allowed, arr, blackBox, board, fail, fault, hints, int, itemCounts, judgeSpec, kitEntries, marker, num, obj, part, probe, slot, str, switchEvents, wire, counts,
} from './validateParse';

/** JSON から読んだ値を検証して StageDef にする。不正なら理由つきの Error。 */
/** 単元のステージの id(応用編 700〜799・基本 800〜899。src/learn/stages.ts の範囲と同じ) */
function isLessonRange(id: number): boolean {
  return (id >= 700 && id <= 799) || (id >= 800 && id <= 899);
}

export function validateStage(raw: unknown): StageDef {
  const o = obj(raw, 'stage');
  const b = obj(o.board, 'board');
  const stage: StageDef = {
    id: int(o.id, 'id', o.custom === true ? 0 : 1), // 自作の問題は 0(使う側でふる。T108)
    title: str(o.title, 'title'),
    goal: str(o.goal, 'goal'),
    durationS: num(o.durationS, 'durationS'),
    judge: judgeSpec(o.judge, 'judge'),
    board: { cols: int(b.cols, 'board.cols', 1), rows: int(b.rows, 'board.rows', 1) },
    markers: arr(o.markers, 'markers').map((m, i) => marker(m, `markers[${i}]`)),
    ground: { y: int(obj(o.ground, 'ground').y, 'ground.y', 0) },
    fixedParts: arr(o.fixedParts, 'fixedParts').map((p, i) => part(p, `fixedParts[${i}]`)),
    probes: arr(o.probes, 'probes').map((p, i) => probe(p, `probes[${i}]`)),
    hints: hints(o.hints, 'hints'),
    circuitName: str(o.circuitName, 'circuitName'),
    reference: board(o.reference, 'reference'),
  };
  if (o.brief !== undefined) stage.brief = str(o.brief, 'brief');
  if (o.fixedWires !== undefined) {
    stage.fixedWires = arr(o.fixedWires, 'fixedWires').map((w, i): Wire => ({ ...wire(w, `fixedWires[${i}]`), fixed: true }));
  }
  if (o.slots !== undefined) stage.slots = arr(o.slots, 'slots').map((q, i) => slot(q, `slots[${i}]`));
  if (o.limits !== undefined) stage.limits = counts(o.limits, 'limits');
  if (o.dtS !== undefined) stage.dtS = num(o.dtS, 'dtS');
  if (o.allowedValues !== undefined) stage.allowedValues = allowed(o.allowedValues, 'allowedValues');
  if (o.kit !== undefined) {
    stage.kit = kitEntries(o.kit, 'kit');
    if (o.limits !== undefined || o.allowedValues !== undefined) fail('kit', 'は limits・allowedValues と同時に書けません');
  }
  if (o.switchEvents !== undefined) stage.switchEvents = switchEvents(o.switchEvents, 'switchEvents');
  if (o.debut !== undefined) stage.debut = itemCounts(o.debut, 'debut');
  if (o.coach !== undefined) {
    if (o.coach !== true) fail('coach', 'は省略か true でなければなりません');
    stage.coach = true;
  }
  if (o.practice !== undefined) {
    if (o.practice !== true) fail('practice', 'は省略か true でなければなりません');
    stage.practice = true;
  }
  if (o.lab !== undefined) {
    if (o.lab !== true) fail('lab', 'は省略か true でなければなりません');
    stage.lab = true;
  }
  if (o.labDtFixed !== undefined) {
    if (o.labDtFixed !== true) fail('labDtFixed', 'は省略か true でなければなりません');
    if (!stage.lab) fail('labDtFixed', 'は実験室のステージにだけ付けられます');
    stage.labDtFixed = true;
  }
  if (o.labAudio !== undefined) {
    if (o.labAudio !== true) fail('labAudio', 'は省略か true でなければなりません');
    if (!stage.lab) fail('labAudio', 'は実験室のステージにだけ付けられます');
    stage.labAudio = true;
  }
  if (o.fastWave !== undefined) {
    if (o.fastWave !== true) fail('fastWave', 'は省略か true でなければなりません');
    if (stage.judge.type !== 'waveform') fail('fastWave', 'は waveform の面だけ');
    if (stage.lab || o.custom === true || o.lesson === true) fail('fastWave', 'は実験室・自作の問題・単元には付けられません');
    stage.fastWave = true;
  }
  if (o.thermalNoise !== undefined) {
    if (o.thermalNoise !== true) fail('thermalNoise', 'は省略か true でなければなりません');
    if (!stage.lab) fail('thermalNoise', 'は実験室のステージにだけ付けられます');
    stage.thermalNoise = true;
  }
  if (o.sound !== undefined) {
    if (o.sound !== true) fail('sound', 'は省略か true でなければなりません');
    stage.sound = true;
  }
  if (o.soundScaleV !== undefined) stage.soundScaleV = num(o.soundScaleV, 'soundScaleV');
  if (o.inputSource !== undefined) stage.inputSource = str(o.inputSource, 'inputSource');
  if (o.custom !== undefined) {
    if (o.custom !== true) fail('custom', 'は省略か true でなければなりません');
    if (stage.lab) fail('custom', 'は実験室のステージには付けられません');
    stage.custom = true;
  }
  if (stage.kit && (stage.lab || stage.custom)) fail('kit', 'は実験室・自作の問題には付けられません');
  if (o.lesson !== undefined) {
    if (o.lesson !== true) fail('lesson', 'は省略か true でなければなりません');
    if (stage.lab || stage.custom) fail('lesson', 'は実験室・自作の問題には付けられません');
    if (!isLessonRange(stage.id)) fail('lesson', 'のステージの id は 700〜799 か 800〜899 でなければなりません');
    if (stage.kit) fail('lesson', 'のステージには kit を付けられません');
    stage.lesson = true;
  } else if (isLessonRange(stage.id)) {
    fail('id', 'の 700〜799 と 800〜899 は単元のステージ(lesson)だけです');
  }
  if (o.partNames !== undefined) {
    const names: Record<string, string> = {};
    for (const [id, v] of Object.entries(obj(o.partNames, 'partNames'))) {
      if (!stage.fixedParts.some((p) => p.id === id)) fail(`partNames.${id}`, 'は固定部品の id にありません');
      names[id] = str(v, `partNames.${id}`);
    }
    stage.partNames = names;
  }
  if (o.fault !== undefined) stage.fault = fault(o.fault, 'fault');
  if (o.blackBox !== undefined) stage.blackBox = blackBox(o.blackBox, 'blackBox');
  checkConsistency(stage);
  return stage;
}

