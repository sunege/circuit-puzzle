import { describe, expect, it } from 'vitest';
import { SingularMatrixError, solveLinear } from './linalg';

const rows = (m: number[][]): Float64Array[] => m.map((r) => Float64Array.from(r));

describe('solveLinear', () => {
  it('3×3 の既知の連立方程式を解く', () => {
    // x=1, y=2, z=3
    const A = rows([
      [2, 1, -1],
      [-3, -1, 2],
      [-2, 1, 2],
    ]);
    const b = Float64Array.from([1, 1, 6]);
    const x = solveLinear(A, b);
    expect(x[0]).toBeCloseTo(1, 10);
    expect(x[1]).toBeCloseTo(2, 10);
    expect(x[2]).toBeCloseTo(3, 10);
  });

  it('対角に 0 があってもピボットで解ける', () => {
    const A = rows([
      [0, 2, 1],
      [1, 0, 1],
      [2, 1, 0],
    ]);
    // x=1, y=2, z=3 → b = [7, 4, 4]
    const x = solveLinear(A, Float64Array.from([7, 4, 4]));
    expect(x[0]).toBeCloseTo(1, 10);
    expect(x[1]).toBeCloseTo(2, 10);
    expect(x[2]).toBeCloseTo(3, 10);
  });

  it('特異行列で SingularMatrixError', () => {
    const A = rows([
      [1, 2, 3],
      [2, 4, 6],
      [1, 0, 1],
    ]);
    expect(() => solveLinear(A, Float64Array.from([1, 2, 3]))).toThrow(SingularMatrixError);
  });

  it('入力を書き換えない', () => {
    const A = rows([
      [0, 2],
      [3, 1],
    ]);
    const b = Float64Array.from([4, 5]);
    solveLinear(A, b);
    expect(Array.from(A[0])).toEqual([0, 2]);
    expect(Array.from(A[1])).toEqual([3, 1]);
    expect(Array.from(b)).toEqual([4, 5]);
  });
});
