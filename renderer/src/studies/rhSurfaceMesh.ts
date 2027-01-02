import {
  compileRHDomain, rhComplexPower, rhExactReal, rhRealPower, type Complex,
  type RHDomainGrid, type RHFieldSettings, type RHSample, type RHStudyResult,
} from "@math3d/core";
import type { SurfaceMeshData } from "../mesh/surfaceMesh";
import { complexMapPhaseColor } from "../math/complexMapPresentation";
import { Color, SRGBColorSpace } from "three";

type SurfaceSample = Readonly<{ coordinate: Complex; height: number | null }>;
type Extents = { minRe: number; maxRe: number; minIm: number; maxIm: number };
type Point3 = readonly [number, number, number];
export type RHSurfaceMesh = Readonly<{
  mesh: SurfaceMeshData;
  vertices: readonly SurfaceSample[];
  hiddenCells: number;
  position: (point: Complex, height: number | null) => Point3 | undefined;
}>;

export function rhSurfaceColors(patch: RHSurfaceMesh, phase: boolean): Float32Array {
  const colors = new Float32Array(patch.mesh.positions.length);
  const neutral = new Color("#e5e3d8"), negative = new Color("#215795"), positive = new Color("#b54e24");
  const color = new Color();
  patch.vertices.forEach(({ height }, index) => {
    if (phase) {
      const { r, g, b } = complexMapPhaseColor({ re: Math.cos(height!), im: Math.sin(height!) });
      color.setRGB(r, g, b, SRGBColorSpace);
    } else {
      const z = patch.mesh.positions[3 * index + 2];
      color.copy(neutral).lerp(z < 0 ? negative : positive, Math.sqrt(Math.abs(z)));
    }
    color.toArray(colors, 3 * index);
  });
  return colors;
}

export function rhScalarValue(sample: RHSample | undefined, mode: RHFieldSettings["mode"]): number | null {
  if (sample?.status !== "ok") return null;
  switch (mode) {
    case "re": return sample.value.re;
    case "im": return sample.value.im;
    case "modulus": return sample.modulus;
    case "log-modulus": return sample.modulus > 0 ? Math.log(sample.modulus) : null;
    case "phase": return sample.modulus > 1e-12 ? sample.phase : null;
  }
}

function surfaceMesh(label: string, samples: readonly SurfaceSample[], size: number, extents: Extents,
  mask: (corners: readonly SurfaceSample[]) => boolean, revision: string, rowCount = size): RHSurfaceMesh | null {
  const { minRe, maxRe, minIm, maxIm } = extents;
  const vertexIndices = new Map<number, number>();
  const vertices: SurfaceSample[] = [], indices: number[] = [];
  let hiddenCells = 0;
  for (let row = 0; row < rowCount - 1; row++) {
    for (let column = 0; column < size - 1; column++) {
      const i = row * size + column;
      const corners = [i, i + size, i + size + 1, i + 1];
      const quad = corners.map(index => samples[index]);
      if (quad.some(item => item.height === null) || mask(quad)) {
        hiddenCells++;
        continue;
      }
      const [a, b, c, d] = corners.map(index => {
        const existing = vertexIndices.get(index);
        if (existing !== undefined) return existing;
        const next = vertices.length;
        vertices.push(samples[index]);
        vertexIndices.set(index, next);
        return next;
      });
      indices.push(a, b, c, a, c, d);
    }
  }
  if (!indices.length) return null;
  const heightScale = vertices.reduce((max, point) => Math.max(max, Math.abs(point.height!)), 0) || 1;
  const position = (point: Complex, height: number | null): Point3 | undefined => {
    if (height === null || point.re < minRe || point.re > maxRe || point.im < minIm || point.im > maxIm) return undefined;
    const z = height / heightScale;
    if (!Number.isFinite(z) || Math.abs(z) > 2) return undefined;
    return [2 * ((point.re - minRe) / (maxRe - minRe)) - 1, 2 * ((point.im - minIm) / (maxIm - minIm)) - 1, z];
  };
  const positions = Float32Array.from(vertices.flatMap(point => position(point.coordinate, point.height)!));
  return { mesh: { label, positions, indices: Uint32Array.from(indices),
    source: { kind: "rhSampledSurface", sourceRevision: revision } },
    vertices, hiddenCells, position };
}

export function rhDirichletSurface(result: RHStudyResult): RHSurfaceMesh | null {
  const rows = result.rows;
  const families = result.dirichletFamily?.map(family => ({ ...family, real: rhExactReal(family.sigma)!.value }))
    .sort((a, b) => b.real - a.real);
  if (!families || families.length < 2 || rows.length < 2) return null;
  const minIm = families.at(-1)!.real, maxIm = families[0].real;
  const minRe = rows[0].key, maxRe = rows.at(-1)!.key;
  if (minRe >= maxRe || families.some((family, i) => family.real === families[i - 1]?.real)) return null;
  const stride = Math.max(1, Math.ceil(rows.length / 160));
  const indices = rows.flatMap((_, i) => i % stride === 0 || i === rows.length - 1 ? [i] : []);
  const samples = families.flatMap(family => indices.map(index => ({
    coordinate: { re: rows[index].key, im: family.real }, height: family.magnitudes[index],
  })));
  return surfaceMesh("Dirichlet family magnitude", samples, indices.length, { minRe, maxRe, minIm, maxIm },
    () => false, result.revision, families.length);
}

export function rhFieldCellMask(grid: RHDomainGrid) {
  const evaluate = grid.source === "ζ" ? null : compileRHDomain(grid.source);
  return (topLeft: Complex, bottomRight: Complex) => {
    const { re: left, im: top } = topLeft;
    const { re: right, im: bottom } = bottomRight;
    if (bottom > 0 || top < 0) return false;
    if (!evaluate) return left <= 1 && right >= 1;
    // Cells crossing a known singularity at the origin or a real-axis branch
    // boundary can be rejected even when the input lattice misses that axis.
    const check = (re: number) => ["branch_cut", "pole", "domain", "unresolved"].includes(evaluate({ re, im: 0 }).status);
    return (left <= 0 && right >= 0 && check(0)) || check((left + right) / 2);
  };
}

export function rhFieldSurface(grid: RHDomainGrid, mode: RHFieldSettings["mode"], clip?: number): RHSurfaceMesh | null {
  const mask = rhFieldCellMask(grid);
  const samples = grid.cells.map(({ coordinate, sample }) => ({ coordinate, height: rhScalarValue(sample, mode) }));
  return surfaceMesh(grid.source + " · " + mode, samples, grid.region.size, grid.region, corners =>
    (clip !== undefined && corners.some(point => Math.abs(point.height!) > clip)) ||
    mask(corners[0].coordinate, corners[2].coordinate) || (mode === "phase" &&
      Math.max(...corners.map(cell => cell.height!)) - Math.min(...corners.map(cell => cell.height!)) > Math.PI),
  clip === undefined ? grid.revision : grid.revision + "/clip/" + clip);
}

export const realPowerSurfaceRegion = { minRe: .125, maxRe: 4, minIm: -2, maxIm: 3 } as const;

export function rhRealPowerSurface() {
  const extents = realPowerSurfaceRegion, size = 33;
  const samples = Array.from({ length: size * size }, (_, i) => {
    const re = extents.minRe + (extents.maxRe - extents.minRe) * ((i % size) / (size - 1));
    const im = extents.maxIm - (extents.maxIm - extents.minIm) * (Math.floor(i / size) / (size - 1));
    return { coordinate: { re, im }, height: rhScalarValue(rhRealPower(re, String(im)).sample, "re") };
  });
  return surfaceMesh("Real powers · positive-base surface", samples, size, extents, () => false, "rh-real-powers-v1")!;
}

export function rhComplexExponentSurface(base: Complex, branch: number) {
  const extents = { minRe: -4, maxRe: 4, minIm: -4, maxIm: 4 }, size = 33;
  const samples = Array.from({ length: size * size }, (_, i) => {
    const coordinate = { re: (i % size - 16) / 4, im: (16 - Math.floor(i / size)) / 4 };
    return { coordinate, height: rhScalarValue(rhComplexPower(base, coordinate, branch), "modulus") };
  });
  return surfaceMesh("Complex powers · exponent plane", samples, size, extents, () => false,
    `rh-complex-powers-v1/${base.re},${base.im}/${branch}`);
}
