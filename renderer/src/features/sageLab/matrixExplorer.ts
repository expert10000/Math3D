import { padicIntegerValuation, padicUnitInverse } from "@math3d/core";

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

function minimumValuationPivot(matrix: readonly (readonly bigint[])[], start: number, prime: bigint) {
  let pivot: { row: number; column: number; valuation: number } | null = null;
  for (let row = start; row < matrix.length; row++) {
    for (let column = start; column < matrix[row].length; column++) {
      const value = matrix[row][column];
      if (value === 0n) continue;
      const valuation = padicIntegerValuation(value, prime);
      if (valuation === 0) return { row, column, valuation };
      if (pivot === null || valuation < pivot.valuation) pivot = { row, column, valuation };
    }
  }
  return pivot;
}

function localSmithReduction(values: readonly (readonly bigint[])[], prime: bigint, precision: number, modulus: bigint,
  rightHandSide: readonly bigint[] = values.map(() => 0n)) {
  const matrix = values.map((row) => [...row]);
  const right = [...rightHandSide];
  const basis: bigint[][] = matrix[0].map((_, column) => matrix[0].map((_, row) => row === column ? 1n : 0n));
  // An exponent at the cutoff represents any lift with exponent at least N, including an exact zero factor.
  const exponents: number[] = Array(Math.min(matrix.length, matrix[0].length)).fill(precision);
  for (let index = 0; index < exponents.length; index++) {
    const pivot = minimumValuationPivot(matrix, index, prime);
    if (pivot === null) break;
    exponents[index] = pivot.valuation;
    [matrix[index], matrix[pivot.row]] = [matrix[pivot.row], matrix[index]];
    [right[index], right[pivot.row]] = [right[pivot.row], right[index]];
    [basis[index], basis[pivot.column]] = [basis[pivot.column], basis[index]];
    for (const row of matrix) {
      [row[index], row[pivot.column]] = [row[pivot.column], row[index]];
    }

    const factor = prime ** BigInt(pivot.valuation);
    const unit = matrix[index][index] / factor;
    for (let row = index + 1; row < matrix.length; row++) {
      const multiplier = matrix[row][index] / factor;
      // Scaling by a unit and subtracting a row multiple are invertible modulo p^N.
      // Clearing below the pivot leaves the same trailing block when the pivot row is cleared by column operations.
      for (let column = index + 1; column < matrix[row].length; column++) {
        matrix[row][column] = residue(unit * matrix[row][column] - multiplier * matrix[index][column], modulus);
      }
      right[row] = residue(unit * right[row] - multiplier * right[index], modulus);
      matrix[row][index] = 0n;
    }

    const cutoff = modulus / factor;
    const inverse = padicUnitInverse(unit, cutoff);
    for (let column = index + 1; column < matrix[index].length; column++) {
      const multiplier = residue(matrix[index][column] / factor * inverse, cutoff);
      // Subtracting a pivot column leaves the trailing block and RHS unchanged.
      // The basis columns carry these invertible changes back to the original coordinates.
      basis[column] = basis[column].map((value, row) => residue(value - multiplier * basis[index][row], modulus));
      matrix[index][column] = 0n;
    }
  }
  return { matrix, right, basis, exponents };
}

function determinantResidue(matrix: readonly (readonly bigint[])[], modulus: bigint): bigint {
  const exact = eliminate(matrix);
  return exact.rank === matrix.length ? residue(exact.signedLastPivot, modulus) : 0n;
}

function parseMatrixResidues(matrix: readonly (readonly string[])[], prime: number, precision: number) {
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
  return { rows, columns, p, modulus, values };
}

export function analyzeMatrixResidues(matrix: readonly (readonly string[])[], prime: number, precision: number) {
  const { rows, columns, p, modulus, values } = parseMatrixResidues(matrix, prime, precision);
  const { exponents: smithExponents } = localSmithReduction(values, p, precision, modulus);
  const rankUpper = smithExponents.length;
  const rankLower = smithExponents.filter((exponent) => exponent < precision).length;
  const modularRank = smithExponents.filter((exponent) => exponent === 0).length;
  const determinant = rows === columns ? determinantResidue(values, modulus) : null;
  const totalValuation = smithExponents.reduce((sum, exponent) => sum + exponent, 0);
  const determinantValuation = determinant === null ? null : rankLower === rankUpper
    ? { kind: "exact" as const, value: totalValuation }
    : { kind: "lower-bound" as const, value: totalValuation };
  return { rows, columns, determinant, determinantValuation, modularRank, rankLower, rankUpper, smithExponents };
}

type MatrixResidueFamily = {
  modulus: bigint;
  particular: bigint[];
  generators: { direction: bigint[]; order: bigint }[];
  solutionCount: bigint;
};

type MatrixResidueSolution =
  | { kind: "solved"; precision: number; residues: bigint[]; family: MatrixResidueFamily }
  | { kind: "obstructed"; row: number; requiredExponent: number; rightValuation: number }
  | { kind: "unresolved"; certifiedPivots: number; family: MatrixResidueFamily };

export function solveMatrixResidues(matrix: readonly (readonly string[])[], rightHandSide: readonly string[],
  prime: number, precision: number): MatrixResidueSolution {
  const { rows, columns, p, modulus, values } = parseMatrixResidues(matrix, prime, precision);
  if (rows !== columns || rightHandSide.length !== rows) {
    throw new RangeError("Use a square matrix with one right-hand side entry per row.");
  }
  const rhs = rightHandSide.map((entry) => residue(exactEntry(entry), modulus));
  const reduced = localSmithReduction(values, p, precision, modulus, rhs);
  const factors = reduced.exponents.map((exponent) => p ** BigInt(exponent));
  // Every entry to the right of a pivot is divisible by its pivot factor.
  // A zero row requires a zero right-hand side modulo the full input modulus.
  for (let row = 0; row < rows; row++) {
    if (reduced.right[row] % factors[row] !== 0n) {
      return { kind: "obstructed", row: row + 1, requiredExponent: reduced.exponents[row],
        rightValuation: padicIntegerValuation(reduced.right[row], p) };
    }
  }
  const particular: bigint[] = Array(rows).fill(0n);
  const generators: MatrixResidueFamily["generators"] = [];
  let certifiedPivots = 0;
  let solutionCount = 1n;
  for (let row = 0; row < rows; row++) {
    const factor = factors[row];
    const cutoff = modulus / factor;
    const direction = reduced.basis[row];
    // In a diagonal coordinate, admissible values are spaced by p^(N-e).
    // For a zero row with zero RHS, cutoff is one and that coordinate is fully free.
    if (factor > 1n) {
      generators.push({ direction: direction.map((entry) => residue(entry * cutoff, modulus)), order: factor });
      solutionCount *= factor;
    }
    if (cutoff === 1n) continue;
    certifiedPivots++;
    const unit = reduced.matrix[row][row] / factor;
    const value = residue(reduced.right[row] / factor * padicUnitInverse(unit, cutoff), cutoff);
    direction.forEach((entry, index) => {
      particular[index] = residue(particular[index] + entry * value, modulus);
    });
  }

  const family = { modulus, particular, generators, solutionCount };
  if (certifiedPivots < rows) return { kind: "unresolved", certifiedPivots, family };

  const solutionPrecision = precision - Math.max(...reduced.exponents);
  const solutionModulus = p ** BigInt(solutionPrecision);
  return { kind: "solved", precision: solutionPrecision,
    residues: particular.map((entry) => residue(entry, solutionModulus)), family };
}
