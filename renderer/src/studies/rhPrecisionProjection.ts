import { rhExactReal, rhSample, rhUnavailable, rhZeta, structuralHash, type RHDomainGrid, type RHPrecisionGrid } from "@math3d/core";

/** Project receipt samples to the native viewer while retaining their row identities. */
export function rhPrecisionProjection(receipt: RHPrecisionGrid) {
  const [minRe, maxRe, minIm, maxIm] = receipt.bounds.map(bound => rhExactReal(bound)!.value);
  const size = receipt.size;
  const cells = receipt.cells.map((row, index) => {
    const coordinate = { re: rhExactReal(row.sigma)!.value, im: rhExactReal(row.t)!.value };
    const sample = row.status === "pole" ? rhUnavailable("pole", "ζ has a pole at 1.") :
      rhSample({ re: Number(row.re), im: Number(row.im) });
    return { coordinate, sample, index };
  });
  const index = new Map(cells.map(cell => [key(cell.coordinate), cell.index]));
  if (index.size !== cells.length || minRe >= maxRe || minIm >= maxIm) return null;
  const valid = cells.filter(cell => cell.sample.status === "ok").length;
  const grid: RHDomainGrid = { source: "ζ", region: { minRe, maxRe, minIm, maxIm, size }, cells,
    revision: structuralHash({ receipt, mode: "decimal-grid-projection-v1" }), valid, masked: cells.length - valid };
  return { grid, index };
}

export function key(coordinate: { re: number; im: number }) {
  return coordinate.re + ":" + coordinate.im;
}

export function rhPrecisionDifferences(grid: RHDomainGrid, budget: number) {
  return grid.cells.map(({ sample, coordinate }) => {
    if (sample.status !== "ok") return null;
    const native = rhZeta(coordinate, { budget }).sample;
    return native.status === "ok" ? Math.hypot(sample.value.re - native.value.re, sample.value.im - native.value.im) : null;
  });
}
