import { describe, expect, it } from "vitest";
import { analyzeMatrixExplorer, analyzeMatrixResidues, parseMatrixExplorerPaste, solveMatrixResidues } from "./matrixExplorer";

describe("p-adic matrix explorer", () => {
  it("distinguishes exact rank, determinant valuation and rank modulo p", () => {
    expect(analyzeMatrixExplorer([["1", "1"], ["1", "6"]], 5)).toMatchObject({
      rows: 2, columns: 2, rank: 2, determinant: 5n, determinantValuation: 1, modularRank: 1,
    });
    expect(analyzeMatrixExplorer([["0", "25"], ["1", "0"]], 5)).toMatchObject({
      rank: 2, determinant: -25n, determinantValuation: 2, modularRank: 1,
    });
  });

  it("distinguishes exact zero from an undefined rectangular determinant", () => {
    expect(analyzeMatrixExplorer([["3", "6"], ["1", "2"]], 3)).toMatchObject({
      rank: 1, determinant: 0n, determinantValuation: Infinity, modularRank: 1,
    });
    expect(analyzeMatrixExplorer([["0", "2", "4"], ["0", "1", "2"], ["0", "0", "5"]], 5)).toMatchObject({
      rank: 2, determinant: 0n, modularRank: 1,
    });
    expect(analyzeMatrixExplorer([["0", "2", "1"], ["0", "0", "5"]], 5)).toMatchObject({
      rank: 2, determinant: null, determinantValuation: null, modularRank: 1,
    });
  });

  it("keeps cancellation exact for large valid entries", () => {
    expect(analyzeMatrixExplorer([
      ["999999999999999999", "999999999999999998"],
      ["999999999999999998", "999999999999999997"],
    ], 31)).toMatchObject({ determinant: -1n, determinantValuation: 0, rank: 2, modularRank: 2 });
  });

  it("imports rectangular spreadsheet data and rejects missing or noninteger cells", () => {
    expect(parseMatrixExplorerPaste("+01\t-0\t6\r\n-2\t3\t04\r\n")).toEqual([
      ["1", "0", "6"], ["-2", "3", "4"],
    ]);
    expect(parseMatrixExplorerPaste("1, 1\n1,6")).toEqual([["1", "1"], ["1", "6"]]);
    expect(() => parseMatrixExplorerPaste("1,2\n3")).toThrow(/rectangular/);
    expect(() => parseMatrixExplorerPaste("\t1\n2\t3")).toThrow(/whole numbers/);
    expect(() => parseMatrixExplorerPaste("1, 1/5")).toThrow(/whole numbers/);
    expect(() => analyzeMatrixExplorer([["1"]], 4)).toThrow(/supported prime/);
  });
});

describe("finite-precision p-adic linear systems", () => {
  it("uses the largest Smith exponent to certify solution digits", () => {
    const matrix = [["5", "0"], ["0", "5"]];
    expect(solveMatrixResidues(matrix, ["10", "15"], 5, 2)).toEqual({
      kind: "solved", precision: 1, residues: [2n, 3n],
      family: {
        modulus: 25n, particular: [2n, 3n], solutionCount: 25n,
        generators: [{ direction: [5n, 0n], order: 5n }, { direction: [0n, 5n], order: 5n }],
      },
    });
    expect(solveMatrixResidues(matrix, ["1", "15"], 5, 2)).toEqual({
      kind: "obstructed", row: 1, requiredExponent: 1, rightValuation: 0,
    });
  });

  it("returns coordinates in input order after both row and column pivot swaps", () => {
    const matrix = [["0", "5"], ["5", "1"]];
    expect(solveMatrixResidues(matrix, ["15", "13"], 5, 3)).toMatchObject({
      kind: "solved", precision: 1, residues: [2n, 3n],
    });
    expect(solveMatrixResidues([["10", "0"], ["0", "15"]], ["-5", "45"], 5, 2)).toMatchObject({
      kind: "solved", precision: 1, residues: [2n, 3n],
    });
  });

  it("distinguishes unresolved rank from a divisibility obstruction at the cutoff", () => {
    const matrix = [["1", "0"], ["0", "25"]];
    expect(solveMatrixResidues(matrix, ["7", "0"], 5, 2)).toEqual({
      kind: "unresolved", certifiedPivots: 1,
      family: { modulus: 25n, particular: [7n, 0n], solutionCount: 25n,
        generators: [{ direction: [0n, 1n], order: 25n }] },
    });
    expect(solveMatrixResidues(matrix, ["7", "5"], 5, 2)).toEqual({
      kind: "obstructed", row: 2, requiredExponent: 2, rightValuation: 1,
    });
    expect(() => solveMatrixResidues([["1", "2"]], ["1"], 5, 2)).toThrow(/square matrix/);
    expect(() => solveMatrixResidues(matrix, ["1"], 5, 2)).toThrow(/right-hand side/);
  });
  it("maps generators back to the original coordinates and describes all 125 residues", () => {
    const matrix = [["5", "5"], ["0", "0"]];
    expect(solveMatrixResidues(matrix, ["10", "0"], 5, 2)).toEqual({
      kind: "unresolved", certifiedPivots: 1,
      family: {
        modulus: 25n, particular: [2n, 0n], solutionCount: 125n,
        generators: [{ direction: [5n, 0n], order: 5n }, { direction: [24n, 1n], order: 25n }],
      },
    });
  });

  it("keeps the count exact for large fully free residue systems", () => {
    const zero = ["0", "0", "0"];
    const modulus = 31n ** 12n;
    expect(solveMatrixResidues([zero, zero, zero], zero, 31, 12)).toEqual({
      kind: "unresolved", certifiedPivots: 0,
      family: {
        modulus, particular: [0n, 0n, 0n], solutionCount: modulus ** 3n,
        generators: [
          { direction: [1n, 0n, 0n], order: modulus },
          { direction: [0n, 1n, 0n], order: modulus },
          { direction: [0n, 0n, 1n], order: modulus },
        ],
      },
    });
  });
});

describe("p-adic matrix residues", () => {
  it("uses the supplied precision to separate an unresolved determinant from a nonzero one", () => {
    const matrix = [["1", "1"], ["1", "126"]];
    expect(analyzeMatrixResidues(matrix, 5, 3)).toMatchObject({
      determinant: 0n, determinantValuation: { kind: "lower-bound", value: 3 },
      rankLower: 1, rankUpper: 2, modularRank: 1,
    });
    expect(analyzeMatrixResidues(matrix, 5, 4)).toMatchObject({
      determinant: 125n, determinantValuation: { kind: "exact", value: 3 },
      rankLower: 2, rankUpper: 2, modularRank: 1,
    });
    expect(matrix[1][1]).toBe("126");
  });

  it("certifies a higher rank from a non-leading minor of a rectangular matrix", () => {
    const matrix = [["0", "0", "-1"], ["0", "5", "0"]];
    expect(analyzeMatrixResidues(matrix, 5, 2)).toMatchObject({
      determinant: null, determinantValuation: null,
      rankLower: 2, rankUpper: 2, modularRank: 1,
    });
    expect(analyzeMatrixResidues([["-25"]], 5, 3)).toMatchObject({
      determinant: 100n, determinantValuation: { kind: "exact", value: 2 }, rankLower: 1, rankUpper: 1,
    });
  });

  it("certifies full rank and the determinant valuation even when the determinant residue is zero", () => {
    expect(analyzeMatrixResidues([["5", "0"], ["0", "5"]], 5, 2)).toMatchObject({
      determinant: 0n, determinantValuation: { kind: "exact", value: 2 },
      smithExponents: [1, 1], rankLower: 2, rankUpper: 2, modularRank: 0,
    });
  });

  it("preserves local Smith exponents under row and column swaps and bounds factors at the cutoff", () => {
    const matrix = [["10", "5", "0"], ["5", "15", "0"], ["0", "0", "1"]];
    const permuted = [matrix[1], matrix[2], matrix[0]].map(([first, second, third]) => [third, second, first]);
    for (const entries of [matrix, permuted]) {
      expect(analyzeMatrixResidues(entries, 5, 3)).toMatchObject({
        determinant: 0n, determinantValuation: { kind: "exact", value: 3 },
        smithExponents: [0, 1, 2], rankLower: 3, rankUpper: 3, modularRank: 1,
      });
      expect(analyzeMatrixResidues(entries, 5, 2)).toMatchObject({
        determinant: 0n, determinantValuation: { kind: "lower-bound", value: 3 },
        smithExponents: [0, 1, 2], rankLower: 2, rankUpper: 3, modularRank: 1,
      });
    }
  });

  it("allows all ranks for a zero residue matrix and checks the precision and shape limits", () => {
    expect(analyzeMatrixResidues([["0", "0"], ["0", "0"]], 2, 1)).toMatchObject({
      determinant: 0n, determinantValuation: { kind: "lower-bound", value: 2 },
      smithExponents: [1, 1],
      rankLower: 0, rankUpper: 2, modularRank: 0,
    });
    expect(() => analyzeMatrixResidues([["1"]], 5, 13)).toThrow(/precision/);
    expect(() => analyzeMatrixResidues([["1", "2", "3", "4"]], 5, 2)).toThrow(/3 columns/);
    expect(() => analyzeMatrixResidues([["1"]], 4, 2)).toThrow(/supported prime/);
  });
});
