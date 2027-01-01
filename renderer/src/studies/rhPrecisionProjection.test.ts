import { expect, it } from "vitest";
import { validRHPrecisionGrid, type RHPrecisionGrid } from "@math3d/core";
import { key, rhPrecisionDifferences, rhPrecisionProjection } from "./rhPrecisionProjection";

const receipt: RHPrecisionGrid = {
  format: "math3d.rh-precision-grid", version: 1, provider: "mpmath 1.3.0", evidence: "numerical",
  bounds: ["1", "2", "0", "1"], size: 2, digits: 24,
  cells: [
    {sigma:"1", t:"1", re:"0.582158059752003648199463", im:"-0.926848564330807076536424", status:"ok"},
    {sigma:"2", t:"1", re:"1.15035570325490267174285", im:"-0.437530865919607881117528", status:"ok"},
    {sigma:"1", t:"0", status:"pole"},
    {sigma:"4/2", t:"0", re:"1.64493406684822643647242", im:"0.0", status:"ok"},
  ],
};

it("preserves exact source rows and masks pole comparisons in the native projection", () => {
  expect(validRHPrecisionGrid(receipt)).toBe(true);
  const { grid, index } = rhPrecisionProjection(receipt)!;
  expect(grid.masked).toBe(1);
  expect(receipt.cells[index.get(key({re:2,im:0}))!].sigma).toBe("4/2");
  expect(grid.cells[2].sample.status).toBe("pole");
  const differences = rhPrecisionDifferences(grid, 300);
  expect(differences[2]).toBeNull();
  expect(differences[1]).toBeLessThan(1e-12);
  expect(differences[3]).toBeLessThan(1e-12);
});

it("withholds a plot if two distinct exact lattice rows would map to one coordinate", () => {
  const real = ["1", "1.0000000000000001", "1.0000000000000002"];
  const cells: RHPrecisionGrid["cells"] = ["3", "2", "1"].flatMap(t =>
    real.map(sigma => ({ sigma, t, status:"ok", re:"1", im:"0" })));
  const narrow: RHPrecisionGrid = {...receipt, size:3, bounds:[real[0],real[2],"1","3"], cells};
  expect(validRHPrecisionGrid(narrow)).toBe(true);
  expect(rhPrecisionProjection(narrow)).toBeNull();
});
