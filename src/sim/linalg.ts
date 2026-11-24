export class SingularMatrixError extends Error {
  constructor(message = 'singular matrix') {
    super(message);
    this.name = 'SingularMatrixError';
  }
}

const PIVOT_MIN = 1e-300;

/** A x = b を部分ピボット付きガウス消去で解く。A と b は書き換えない。 */
export function solveLinear(A: Float64Array[], b: Float64Array): Float64Array {
  const n = b.length;
  if (A.length !== n) throw new Error('solveLinear: dimension mismatch');
  const M = A.map((row) => {
    if (row.length !== n) throw new Error('solveLinear: matrix is not square');
    return Float64Array.from(row);
  });
  const x = Float64Array.from(b);

  for (let col = 0; col < n; col++) {
    let pivotRow = col;
    let pivotAbs = Math.abs(M[col][col]);
    for (let r = col + 1; r < n; r++) {
      const v = Math.abs(M[r][col]);
      if (v > pivotAbs) {
        pivotAbs = v;
        pivotRow = r;
      }
    }
    if (!(pivotAbs >= PIVOT_MIN)) throw new SingularMatrixError();
    if (pivotRow !== col) {
      [M[col], M[pivotRow]] = [M[pivotRow], M[col]];
      [x[col], x[pivotRow]] = [x[pivotRow], x[col]];
    }
    const pivot = M[col][col];
    for (let r = col + 1; r < n; r++) {
      const f = M[r][col] / pivot;
      if (f === 0) continue;
      for (let c = col; c < n; c++) M[r][c] -= f * M[col][c];
      x[r] -= f * x[col];
    }
  }

  for (let r = n - 1; r >= 0; r--) {
    let s = x[r];
    for (let c = r + 1; c < n; c++) s -= M[r][c] * x[c];
    x[r] = s / M[r][r];
  }
  return x;
}
