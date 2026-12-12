// カーブトレーサー(T292)の部品の設定。純粋。シミュレータの素子は `sim/tracer.ts`(T291)。
import type { BoardState } from './model';

/** 測るもの(two = 2 端子の素子、npn = NPN トランジスタ)と、直列の抵抗 [Ω] */
export interface TracerParams {
  mode: 'two' | 'npn';
  ohms: 100 | 1000;
}

/** 置いたときの既定(2 端子・1 kΩ) */
export const DEFAULT_TRACER_PARAMS: TracerParams = { mode: 'two', ohms: 1000 };

export const TRACER_MODES: readonly TracerParams['mode'][] = ['two', 'npn'];
export const TRACER_OHMS: readonly TracerParams['ohms'][] = [1000, 100];

/** 設定の表示名(部品の名前札・シートのチップ) */
export const TRACER_MODE_LABELS: Record<TracerParams['mode'], string> = { two: '2 端子', npn: 'トランジスタ' };

export const sameTracer = (a: TracerParams | undefined, b: TracerParams): boolean => a !== undefined && a.mode === b.mode && a.ohms === b.ohms;

/** 読み込んだ値を設定にする。形が不正な欄は既定に直す(読めない値でファイル全体を捨てない) */
export function readTracerParams(v: unknown): TracerParams {
  const o = typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
  return {
    mode: o.mode === 'two' || o.mode === 'npn' ? o.mode : DEFAULT_TRACER_PARAMS.mode,
    ohms: o.ohms === 100 || o.ohms === 1000 ? o.ohms : DEFAULT_TRACER_PARAMS.ohms,
  };
}

/** カーブトレーサーの設定(測るもの・直列の抵抗)を変える。トレーサーでない・固定部品・同じ値なら元の盤面。 */
export function setPartTracer(board: BoardState, id: string, tracer: TracerParams): BoardState {
  const part = board.parts.find((p) => p.id === id);
  if (!part || part.fixed || part.type !== 'tracer' || sameTracer(part.tracer, tracer)) return board;
  return { ...board, parts: board.parts.map((p) => (p === part ? { ...part, tracer: { ...tracer } } : p)) };
}
