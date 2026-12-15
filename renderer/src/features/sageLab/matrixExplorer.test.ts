import { describe, expect, it } from "vitest";
import { analyzeMatrixExplorer, parseMatrixExplorerPaste } from "./matrixExplorer";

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
