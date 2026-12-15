import { padicIntegerValuation } from "@math3d/core";

export const MATRIX_EXPLORER_MAX_SIZE = 8;
export const MATRIX_EXPLORER_RESIDUE_MAX_SIZE = 3;
export const MATRIX_EXPLORER_MAX_PRECISION = 12;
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

function matrixPrime(prime: number): bigint {
  if (!MATRIX_EXPLORER_PRIMES.some((candidate) => candidate === prime)) {
    throw new RangeError("Choose a supported prime.");
  }
  return BigInt(prime);
}

export function analyzeMatrixExplorer(matrix: readonly (readonly string[])[], prime: number) {
  checkShape(matrix);
  const p = matrixPrime(prime);
  const values = matrix.map((row) => row.map(exactEntry));
  const rows = values.length, columns = values[0].length;
  const exact = eliminate(values);
  const determinant = rows !== columns ? null : exact.rank === rows ? exact.signedLastPivot : 0n;
  return {
    matrix: values.map((row) => row.map(String)), rows, columns, rank: exact.rank,
    determinant, determinantValuation: determinant === null ? null : determinant === 0n ? Infinity : padicIntegerValuation(determinant, p),
    modularRank: eliminate(values, p).rank,
  };
}

function residue(value: bigint, modulus: bigint): bigint {
  const remainder = value % modulus;
  return remainder < 0n ? remainder + modulus : remainder;
}

function indexSubsets(length: number, size: number, first = 0): number[][] {
  if (size === 0) return [[]];
  const subsets: number[][] = [];
  for (let index = first; index <= length - size; index++) {
    for (const tail of indexSubsets(length, size - 1, index + 1)) subsets.push([index, ...tail]);
  }
  return subsets;
}

function determinantResidue(matrix: readonly (readonly bigint[])[], modulus: bigint): bigint {
  const exact = eliminate(matrix);
  return exact.rank === matrix.length ? residue(exact.signedLastPivot, modulus) : 0n;
}

export function analyzeMatrixResidues(matrix: readonly (readonly string[])[], prime: number, precision: number) {
  checkShape(matrix);
  const rows = matrix.length, columns = matrix[0].length;
  if (rows > MATRIX_EXPLORER_RESIDUE_MAX_SIZE || columns > MATRIX_EXPLORER_RESIDUE_MAX_SIZE) {
    throw new RangeError("Use at most 3 rows and 3 columns for p-adic residues.");
  }
  if (!Number.isInteger(precision) || precision < 1 || precision > MATRIX_EXPLORER_MAX_PRECISION) {
    throw new RangeError("Choose a precision from 1 to 12 digits.");
  }
  const p = matrixPrime(prime);
  const modulus = p ** BigInt(precision);
  const values = matrix.map((row) => row.map((entry) => residue(exactEntry(entry), modulus)));
  const modularRank = eliminate(values, p).rank;
  const rankUpper = Math.min(rows, columns);
  const determinant = rows === columns ? determinantResidue(values, modulus) : null;
  let rankLower = modularRank;
  // Every nonzero minor modulo p^N guarantees a nonzero minor of every compatible lift.
  for (let size = rankUpper; size > modularRank; size--) {
    const hasNonzeroMinor = rows === size && columns === size
      ? determinant !== 0n
      : indexSubsets(rows, size).some((rowIndices) =>
        indexSubsets(columns, size).some((columnIndices) =>
          determinantResidue(rowIndices.map((i) => columnIndices.map((j) => values[i][j])), modulus) !== 0n));
    if (hasNonzeroMinor) {
      rankLower = size;
      break;
    }
  }
  const determinantValuation = determinant === null ? null : determinant === 0n
    ? { kind: "lower-bound" as const, value: precision }
    : { kind: "exact" as const, value: padicIntegerValuation(determinant, p) };
  return { rows, columns, determinant, determinantValuation, modularRank, rankLower, rankUpper };
}
