import { describe, expect, it } from "vitest";
import { createVectorField3DDocument, defaultFieldAdvancedDisplay, integrateVectorField3DTrajectories,
  parseProjectPackage, parseVectorField3DDocument, readPackagedScientificField,
  reviseVectorField3DWorkspace, serializeVectorField3DDocument, vectorField3DExpression,
  type VectorField3DDocument } from "@math3d/core";
import { fieldStudies } from "./fieldStudies";
import { packRayVolume, volumePalette } from "./fieldVolumeModel";
import { extractFieldMultipleSurfaces } from "./fieldMultipleSurfaces";
import { extractFieldVortexCandidates, linkVortexCandidates } from "./fieldVortexCores";
import { clippedPlaneOutline, residenceInterval, traceAtAge, traceSweep, trajectoryRotation } from "./fieldFlowGeometry";
import { ftleRidgeCandidates } from "./FieldFtleMap";
import { calculateFieldEnsemble } from "./fieldEnsemble";
import { physicalMeasurements } from "./FieldMeasurementTools";
import { exportLegacyVtkField, importLegacyVtkField } from "./fieldVtk";

const base = fieldStudies[0]!.document;
const clip = [[-1, 1], [-1, 1], [-1, 1]] as const;
function field(name: string, expressions: [string, string, string]) {
  const [x, y, z] = expressions.map(value => vectorField3DExpression(value, "m/s"));
  return createVectorField3DDocument({ ...base.source, field: {
    kind: "expressions", components: [x!, y!, z!],
  }, seeds: [{ id: "seed-1", position: [1, 0, 0] }] }, { stableKey: name, title: name });
}

describe("FEX advanced display references", () => {
  it("reorders and quantizes an asymmetric physical ramp for GPU upload", () => {
    const values = Array.from({ length: 12 }, (_, i) => 5 + i);
    const pack = packRayVolume({ values, sampleShape: [2, 3, 2] });
    expect([pack.low, pack.high, pack.quantization]).toEqual([5, 16, 11 / 255]);
    for (let x = 0; x < 2; x++) for (let y = 0; y < 3; y++) for (let z = 0; z < 2; z++) {
      const actual = pack.bytes[(z * 3 + y) * 2 + x]! * pack.quantization + pack.low;
      expect(Math.abs(actual - values[(x * 3 + y) * 2 + z]!)).toBeLessThanOrEqual(pack.quantization / 2);
    }
    const palette = volumePalette(defaultFieldAdvancedDisplay.volumeStops);
    expect(Array.from(palette.slice(0, 4))).toEqual([21, 37, 76, 0]);
    expect(Array.from(palette.slice(-4))).toEqual([255, 227, 138, 191]);
    expect(() => packRayVolume({ values: [...values.slice(0, -1), NaN], sampleShape: [2, 3, 2] })).toThrow();
  });

  it("extracts two nested speed surfaces from one manufactured linear field", () => {
    const result = extractFieldMultipleSurfaces({ document: field("radial", ["x", "y", "z"]),
      clip, levels: [.3, .7], budget: 65000 });
    expect(result.map(s => s.level)).toEqual([.3, .7]);
    for (const surface of result) {
      expect(surface.complete && surface.triangleCount > 100).toBe(true);
      const step = 2 / (surface.gridShape[0] - 1);
      const radialAllowance = 3 * step ** 2 / (4 * surface.level);
      for (let i = 0; i < surface.positions.length; i += 3) {
        const radius = Math.hypot(...surface.positions.subarray(i, i + 3));
        expect(radius).toBeLessThanOrEqual(surface.level + 1e-6);
        expect(surface.level - radius).toBeLessThanOrEqual(radialAllowance);
      }
    }
  });

  it("clips plane intersections, restores exact measurements and keeps the source identity", () => {
    const planes = [{ origin: [0, 0, 0], normal: [1, 0, 0] }, { origin: [0, 0, 0], normal: [0, 1, 0] }] as const;
    const vertices = clippedPlaneOutline(planes, clip, base.source.axes);
    expect(vertices.length).toBe(48);
    for (let i = 0; i < vertices.length; i += 3) {
      expect(vertices[i]).toBeGreaterThanOrEqual(0);
      expect(vertices[i + 1]).toBeGreaterThanOrEqual(0);
      expect(vertices[i]! * vertices[i + 1]!).toBe(0);
    }
    const points = [[0, 0, 0], [3, 0, 0], [3, 4, 0]] as const;
    const spec = { ...defaultFieldAdvancedDisplay, planes, levels: [.3, .7], measurementPoints: points };
    const edited = reviseVectorField3DWorkspace(base, { ...base.workspace!, advancedDisplay: spec });
    const copy = parseVectorField3DDocument(serializeVectorField3DDocument(edited));
    expect(copy.workspace?.advancedDisplay).toEqual(spec);
    expect(copy.identity).toEqual(base.identity);
    expect(physicalMeasurements(points)).toEqual({ displacement: [3, 0, 0], length: 3, angleDegrees: 90, triangleArea: 6 });
  });

  it("reuses analytic trajectories for tubes, ribbons and exact residence fractions", () => {
    const rotation = field("rotation", ["-y", "x", "0"]);
    const path = integrateVectorField3DTrajectories(rotation).trajectories[0]!;
    const tau = Math.abs(path.points.at(-1)!.time) / 2;
    const point = traceAtAge(path, tau)!;
    expect(Math.abs(point[0] - Math.cos(tau))).toBeLessThan(.012);
    expect(Math.abs(point[1] - Math.sin(tau))).toBeLessThan(.012);
    expect(trajectoryRotation(path).torsion).toBeCloseTo(0, 9);
    expect(residenceInterval([-2, 0, 0], [2, 0, 0], clip)).toEqual([.25, .75]);
    expect(residenceInterval([-2, 2, 0], [2, 2, 0], clip)).toBeNull();
    for (const style of ["tubes", "ribbons"] as const) {
      const geometry = traceSweep([path], base.source.axes, clip, style, .02, true);
      expect(geometry.indices.length).toBeGreaterThan(0);
      expect(Math.max(...geometry.indices)).toBeLessThan(geometry.vertices.length / 3);
    }
  });

  it("separates sampled vortex maxima from uniform rotation and detects a manufactured FTLE ridge", () => {
    const uniform = extractFieldVortexCandidates(field("uniform", ["-y", "x", "0"]), clip, 2, 5, 1e-5);
    expect(uniform.candidates).toHaveLength(0);
    const core = extractFieldVortexCandidates(field("core", ["-y*exp(-x^2-y^2)", "x*exp(-x^2-y^2)", "0"]),
      clip, 2, 5, 1e-3);
    expect(core.candidates).toHaveLength(5);
    expect(core.traces).toEqual([[0, 1, 2, 3, 4]]);
    for (const candidate of core.candidates) {
      expect(candidate.position.slice(0, 2)).toEqual([0, 0]);
      expect(candidate.q).toBeCloseTo(1, 3);
      expect(candidate.lambda2).toBeCloseTo(-1, 3);
    }
    const cells = Array.from({ length: 9 }, (_, i) => ({
      seed: [i % 3, Math.floor(i / 3), 0] as const, estimate: i % 3 === 1 ? 2 : 1, uncertainty: .1,
    }));
    expect(ftleRidgeCandidates(cells, .7).map(c => c.cell.seed[0])).toEqual([1, 1, 1]);
    expect(ftleRidgeCandidates(cells, .9)).toEqual([]);
  });

  it("keeps neighbouring tilted cores separate and breaks links at ties, jumps and missing planes", () => {
    expect(linkVortexCandidates([
      [0, 0, 0], [0, 3, 1], [1, 1, 0], [1, 3, 2], [2, 2, 0], [2, 3, 3], [4, 2, 0],
    ], 1)).toEqual([[0, 2, 4], [1, 3, 5]]);
    expect(linkVortexCandidates([[0, 1, 1], [1, 0, 1], [1, 2, 1]], 1)).toEqual([]);
    expect(linkVortexCandidates([[0, 0, 0], [1, 1, 1]], 1)).toEqual([]);
    expect(linkVortexCandidates([[0, 0, 0], [1, 1, 1]], Math.SQRT2)).toEqual([[0, 1]]);
  });

  it("finds the guided Gaussian core and withholds traces above a manufactured contrast floor", () => {
    const study = fieldStudies.find(item => item.id === "gaussian-vortex-core")!;
    const scan = extractFieldVortexCandidates(study.document, clip, 2, 5, 1e-3);
    expect(scan.traces).toEqual([[0, 1, 2, 3, 4]]);
    expect(scan.traces[0]!.map(i => scan.candidates[i]!.position)).toEqual(
      [-1, -.5, 0, .5, 1].map(z => [0, 0, z]));
    const reference = study.reference([0, 0, 0]).find(row => row.label === "Q criterion")!;
    for (const candidate of scan.candidates) expect(candidate.q).toBeCloseTo(reference.value, 3);
    expect(extractFieldVortexCandidates(study.document, clip, 2, 5, 1).traces).toEqual([]);
  });

  it("computes whole-ensemble coverage, spread and reference differences in physical units", () => {
    const set = calculateFieldEnsemble([field("A", ["1", "0", "0"]), field("B", ["1.5", "0", "0"]),
      field("C", ["2", "0", "0"])], new Map(), 2, 0);
    expect(set.runs.map(r => r.rmsVectorDifferenceFromFirst)).toEqual([0, .5, 1]);
    expect(set.valid).toBe(256);
    expect(set.rows.every(row => row.statistics?.mean === 1.5 && row.statistics.standardDeviation === .5)).toBe(true);
  });

  it("converts asymmetric VTK point data to portable exact native coordinates", () => {
    const rows = Array.from({ length: 12 }, (_, i) => `${i} ${-i} ${i + .5}`).join("\n");
    const header = "# vtk DataFile Version 3.0\nReference\nASCII\nDATASET STRUCTURED_POINTS\n" +
      "DIMENSIONS 2 3 2\nORIGIN 1 2 3\nSPACING 2 3 4\nPOINT_DATA 12\nVECTORS velocity double\n";
    const raw = new TextEncoder().encode(header + rows);
    const imported = importLegacyVtkField(raw, "m");
    const portable = parseProjectPackage(imported.serialized);
    const document = portable.project.workspace.entries[0]!.checkpoint as VectorField3DDocument;
    expect(document.source.axes.map(a => [a.min, a.max])).toEqual([[1, 3], [2, 8], [3, 7]]);
    if (document.source.field.kind !== "scientific-bundle") throw new Error("Missing VTK source reference.");
    expect(document.source.field.references[0].shape).toEqual([2, 3, 2]);
    expect(portable.resources.sidecars()).toHaveLength(4);
    const transfer = readPackagedScientificField(document, resource => portable.resources.bytes(resource));
    expect(transfer.volumes[0].values).toEqual([0, 6, 2, 8, 4, 10, 1, 7, 3, 9, 5, 11]);
    expect(exportLegacyVtkField(document, transfer).trimEnd().split("\n").slice(-12).join("\n")).toBe(rows);
    expect(() => importLegacyVtkField(new TextEncoder().encode(header + "NaN " + rows), "m")).toThrow();
  });
});
