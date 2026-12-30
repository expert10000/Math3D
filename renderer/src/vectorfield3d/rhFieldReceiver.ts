import { readRHManifest, rhExactReal, structuralHash, type Complex, type RHDomainGrid,
  type RHFieldSettings, type RHManifest, type RHSample, type RHStudyState } from "@math3d/core";

export type RHFieldHandoff = Readonly<{
  grid: RHDomainGrid;
  state: RHStudyState & { field: RHFieldSettings };
  probe: RHSample;
  method: string;
  manifest: RHManifest;
}>;

/** Validate the received geometry and checkpoint without evaluating the RH function again. */
export function receiveRHField(delivery: RHFieldHandoff) {
  const { grid, state, manifest } = delivery;
  const pinned = readRHManifest(manifest);
  if (!pinned || structuralHash(pinned.state) !== structuralHash(state) ||
      delivery.method !== pinned.method || (state.id !== "RH-S08" && state.id !== "RH-S09"))
    throw new TypeError("RH field checkpoint or method does not match the delivery.");
  const { field } = state;
  const { size, minRe, maxRe, minIm, maxIm } = grid.region;
  if (grid.source !== (state.id === "RH-S09" ? "ζ" : field.expression) ||
      size !== field.size || grid.cells.length !== size ** 2 ||
      minRe !== field.centerRe - field.width / 2 || maxRe !== field.centerRe + field.width / 2 ||
      minIm !== field.centerIm - field.height / 2 || maxIm !== field.centerIm + field.height / 2)
    throw new TypeError("RH field geometry differs from the selected study region.");
  let valid = 0;
  for (const [index, cell] of grid.cells.entries()) {
    const column = index % size, row = Math.floor(index / size);
    if (cell.index !== index || cell.coordinate.re !== minRe + (maxRe - minRe) * (column / (size - 1)) ||
        cell.coordinate.im !== maxIm - (maxIm - minIm) * (row / (size - 1)))
      throw new TypeError("RH field cells are out of lattice order.");
    if (cell.sample.status === "ok") {
      const { value, phase, modulus } = cell.sample;
      if (![value.re, value.im, modulus].every(Number.isFinite) || (phase !== null && !Number.isFinite(phase)))
        throw new TypeError("RH field delivered a non-finite unmasked value.");
      valid++;
    }
  }
  if (valid !== grid.valid || grid.cells.length - valid !== grid.masked)
    throw new TypeError("RH field mask counts do not match the delivered lattice.");
  const initial = { re: rhExactReal(state.sigma)!.value, im: rhExactReal(state.t)!.value };
  return {
    initial,
    restore(point: Complex, settings: RHFieldSettings, surfaceVisible: boolean): RHStudyState {
      return { ...state, field: settings, surfaceVisible,
        sigma: point.re === initial.re ? state.sigma : String(point.re),
        t: point.im === initial.im ? state.t : String(point.im) };
    },
  };
}
