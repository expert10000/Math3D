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

const sameLiteral = (a: string, b: string) => {
  const first = rhExactReal(a)!, second = rhExactReal(b)!;
  return first.numerator === second.numerator && first.denominator === second.denominator;
};

function subtractDecimal(a: string, b: string) {
  const parse = (literal: string) => {
    const [mantissa, power = "0"] = literal.toLowerCase().split("e");
    const [whole, fraction = ""] = mantissa.split(".");
    return { coefficient:BigInt(whole + fraction), exponent:Number(power) - fraction.length };
  };
  const left = parse(a), right = parse(b), scale = Math.min(left.exponent,right.exponent);
  const value = left.coefficient * 10n ** BigInt(left.exponent-scale) -
    right.coefficient * 10n ** BigInt(right.exponent-scale);
  if (!value) return "0";
  const sign = value < 0n ? "-" : "";
  const digits = (value < 0n ? -value : value).toString().replace(/0+$/, "");
  const rawLength = (value < 0n ? -value : value).toString().length;
  return sign + digits[0] + (digits.length > 1 ? "." + digits.slice(1,24) : "") + "e" + (scale + rawLength - 1);
}

export function rhComparePrecisionReceipts(a: RHPrecisionGrid, b: RHPrecisionGrid) {
  if (a.size !== b.size || a.cells.some((row,i) =>
    !sameLiteral(row.sigma,b.cells[i].sigma) || !sameLiteral(row.t,b.cells[i].t))) return null;
  return a.cells.map((row,i) => {
    const other = b.cells[i];
    if (row.status !== "ok" || other.status !== "ok") return null;
    const real = subtractDecimal(other.re,row.re), imaginary = subtractDecimal(other.im,row.im);
    const magnitude = Math.hypot(Number(real),Number(imaginary));
    return {real,imaginary,magnitude:Number.isFinite(magnitude) ? magnitude : null};
  });
}
