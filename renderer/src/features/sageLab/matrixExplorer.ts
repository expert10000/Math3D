import { padicIntegerValuation } from "@math3d/core";

export const MATRIX_EXPLORER_MAX_SIZE = 8;
export const MATRIX_EXPLORER_PRIMES = [2, 3, 5, 7, 11, 13, 17, 19, 23, 29, 31] as const;

function exactEntry(value: string): bigint {
  const text = value.trim();
  if (!/^[+-]?\d{1,18}$/.test(text)) throw new TypeError("Enter whole numbers with up to 18 digits.");
  return BigInt(text);
}

function checkShape(matrix: readonly (readonly string[])[]): void {
  const columns = matrix[0]?.length ?? 0;
  if (matrix.length < 1 || matrix.length > MATRIX_EXPLORER_MAX_SIZE || columns < 1 ||
      columns > MATRIX_EXPLORER_MAX_SIZE || matrix.some((row) => row.length !== columns)) {
    throw new TypeError("Use a rectangular matrix from 1 × 1 through 8 × 8.");
  }
}

export function parseMatrixExplorerPaste(text: string): string[][] {
  if (text.length > 4096) throw new TypeError("The pasted matrix is too large.");
  const rows = text.replace(/\r\n?/g, "\n").replace(/\n+$/, "").split("\n")
    .map((row) => row.split(row.includes("\t") ? "\t" : ","));
  checkShape(rows);
  return rows.map((row) => row.map((entry) => exactEntry(entry).toString()));
}

function eliminate(matrix: readonly (readonly bigint[])[], modulus?: bigint) {
  const entries = matrix.map((row) => [...row]);
  const columns = entries[0].length;
  if (modulus) {
    for (const row of entries) for (let column = 0; column < columns; column++) row[column] %= modulus;
  }

  let rank = 0, sign = 1n, previousPivot = 1n;
  for (let column = 0; column < columns && rank < entries.length; column++) {
    const pivotRow = entries.findIndex((row, index) => index >= rank && row[column] !== 0n);
    if (pivotRow < 0) continue;
    if (pivotRow !== rank) {
      [entries[rank], entries[pivotRow]] = [entries[pivotRow], entries[rank]];
      sign = -sign;
    }
    const pivot = entries[rank][column];
    for (let row = rank + 1; row < entries.length; row++) {
      const factor = entries[row][column];
      for (let next = column + 1; next < columns; next++) {
        const numerator = pivot * entries[row][next] - factor * entries[rank][next];
        // Bareiss division is exact over the integers. Over F_p a nonzero pivot can scale the row.
        entries[row][next] = modulus ? numerator % modulus : numerator / previousPivot;
      }
      entries[row][column] = 0n;
    }
    previousPivot = pivot;
    rank++;
  }
  return { rank, signedLastPivot: sign * previousPivot };
}

export function analyzeMatrixExplorer(matrix: readonly (readonly string[])[], prime: number) {
  checkShape(matrix);
  if (!MATRIX_EXPLORER_PRIMES.some((candidate) => candidate === prime)) {
    throw new RangeError("Choose a supported prime.");
  }
  const values = matrix.map((row) => row.map(exactEntry));
  const rows = values.length, columns = values[0].length;
  const exact = eliminate(values);
  const determinant = rows !== columns ? null : exact.rank === rows ? exact.signedLastPivot : 0n;
  const p = BigInt(prime);
  return {
    matrix: values.map((row) => row.map(String)), rows, columns, rank: exact.rank,
    determinant, determinantValuation: determinant === null ? null : determinant === 0n ? Infinity : padicIntegerValuation(determinant, p),
    modularRank: eliminate(values, p).rank,
  };
}
