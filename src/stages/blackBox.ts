// ブラックボックスの面(T106): 中の見えない箱を測って中身を当てる。純粋なロジック。
import { BOX_ID_PREFIX, boxBlocks, inBoxRect, isBoxId, partBoxProblem, wireBoxProblem } from '../board/blackBox';
import type { BoxArea } from '../board/blackBox';
import { bodyPositions, terminalPositions } from '../board/model';
import type { BoardState, PlacedPart, Wire } from '../board/model';
import type { StageDef } from './types';

/** 答えの選択肢。correct はちょうど 1 つ。 */
export interface BlackBoxChoice {
  label: string;
  correct?: true;
}

/** 箱(StageDef.blackBox)。parts・wires は箱の中だけ(端子の点は箱の縁でよい)。盤面に足すときは id の頭に box- を付ける。 */
export interface BlackBoxDef extends BoxArea {
  parts: PlacedPart[];
  wires?: Wire[];
  /** 2〜6 個 */
  choices: BlackBoxChoice[];
  /** コストの星: 答えるまでの「出力」の回数がこれ以下 */
  measureBudget: number;
}

/** 答えの星(clear・precision・cost)。 */
export interface AnswerStars {
  clear: boolean;
  precision: boolean;
  cost: boolean;
}

export function isBlackBoxStage(stage: Pick<StageDef, 'blackBox'>): boolean {
  return stage.blackBox !== undefined;
}

/** 測るだけで、測定で合否を出さない面(実験室と、answer の面)。 */
export function measuresOnly(stage: Pick<StageDef, 'lab' | 'judge'>): boolean {
  return stage.lab === true || stage.judge.type === 'answer';
}

const partsCache = new WeakMap<BlackBoxDef, PlacedPart[]>();
const wiresCache = new WeakMap<BlackBoxDef, Wire[]>();

/** 盤面に足す箱の部品(id は box-<id>、fixed: true)。箱ごとにメモ化。 */
export function blackBoxParts(box: BlackBoxDef): PlacedPart[] {
  let hit = partsCache.get(box);
  if (!hit) partsCache.set(box, (hit = box.parts.map((p) => ({ ...p, id: BOX_ID_PREFIX + p.id, fixed: true }))));
  return hit;
}

/** 盤面に足す箱の配線(id は box-<id>、fixed: true)。箱ごとにメモ化。 */
export function blackBoxWires(box: BlackBoxDef): Wire[] {
  let hit = wiresCache.get(box);
  if (!hit) wiresCache.set(box, (hit = (box.wires ?? []).map((w): Wire => ({ ...w, id: BOX_ID_PREFIX + w.id, fixed: true }))));
  return hit;
}

/** 箱の部品・配線(id が box-)を除いた盤面。なければ同じ盤面。 */
export function withoutBlackBox(board: BoardState): BoardState {
  if (!board.parts.some((p) => isBoxId(p.id)) && !board.wires.some((w) => isBoxId(w.id))) return board;
  return { ...board, parts: board.parts.filter((p) => !isBoxId(p.id)), wires: board.wires.filter((w) => !isBoxId(w.id)) };
}

/** 選んだ答え(添字)が正解か。 */
export function isCorrectChoice(box: Pick<BlackBoxDef, 'choices'>, index: number): boolean {
  return box.choices[index]?.correct === true;
}

/**
 * 正解したときの星。tries = 正解を含めて答えた回数、measures = それまでの「出力」の回数。
 * クリア = 正解、精度 = 1 回目で正解、コスト = measures ≤ budget。
 */
export function answerStars(tries: number, measures: number, budget: number): AnswerStars {
  return { clear: true, precision: tries === 1, cost: measures <= budget };
}

/** validateStage から: 箱と judge の組み合わせ・箱の形・中身・選択肢を確かめる。不正なら fail を呼ぶ。 */
export function checkBlackBox(stage: StageDef, fail: (path: string, msg: string) => never): void {
  const box = stage.blackBox;
  const answer = stage.judge.type === 'answer';
  if (!box) {
    if (answer) fail('judge.type', 'の answer は blackBox のあるステージでだけ使えます');
    return;
  }
  if (!answer) fail('judge.type', 'は blackBox のあるステージでは answer でなければなりません');
  const { cols, rows } = stage.board;
  if (box.w < 2 || box.h < 2) fail('blackBox', 'の w・h は 2 以上でなければなりません');
  if (box.x + box.w > cols || box.y + box.h > rows) fail('blackBox', 'がボードの外にはみ出しています');
  if (box.y + box.h - 1 >= stage.ground.y) fail('blackBox', 'が GND レールの行にかかっています');
  if (box.terminals.length < 2) fail('blackBox.terminals', 'は 2 つ以上必要です');
  const seen = new Set<string>();
  box.terminals.forEach((t, i) => {
    const onEdge = t.x === box.x || t.x === box.x + box.w - 1 || t.y === box.y || t.y === box.y + box.h - 1;
    if (!inBoxRect(box, t) || !onEdge) fail(`blackBox.terminals[${i}]`, 'は箱の縁の点でなければなりません');
    const k = `${t.x},${t.y}`;
    if (seen.has(k)) fail(`blackBox.terminals[${i}]`, 'が重複しています');
    seen.add(k);
  });
  const ids = new Set<string>();
  box.parts.forEach((p, i) => {
    if (ids.has(p.id)) fail(`blackBox.parts[${i}].id`, `の ${p.id} が重複しています`);
    ids.add(p.id);
    if ([...terminalPositions(p), ...bodyPositions(p)].some((q) => !inBoxRect(box, q))) fail(`blackBox.parts[${i}]`, `の ${p.id} が箱の外にあります`);
  });
  (box.wires ?? []).forEach((w, i) => {
    if (!inBoxRect(box, w.from) || !inBoxRect(box, w.to)) fail(`blackBox.wires[${i}]`, `の ${w.id} が箱の外にあります`);
  });
  if (box.choices.length < 2 || box.choices.length > 6) fail('blackBox.choices', 'は 2〜6 個でなければなりません');
  const correct = box.choices.filter((c) => c.correct).length;
  if (correct !== 1) fail('blackBox.choices', `の正解(correct: true)はちょうど 1 つでなければなりません(いま ${correct} 個)`);
  if (!Number.isInteger(box.measureBudget) || box.measureBudget < 1) fail('blackBox.measureBudget', 'は 1 以上の整数でなければなりません');
  // 面の固定部品・固定の配線・測定点も箱の中には置けない(端子の点はよい)
  for (const p of stage.fixedParts) if (partBoxProblem(box, p)) fail('fixedParts', `の ${p.id} が箱の中にあります`);
  for (const w of stage.fixedWires ?? []) if (wireBoxProblem(box, w.from, w.to)) fail('fixedWires', `の ${w.id} が箱の中を通っています`);
  for (const m of stage.markers) if (boxBlocks(box, m)) fail('markers', `の ${m.label} が箱の中にあります`);
}
