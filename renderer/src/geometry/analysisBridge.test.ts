import { describe, expect, it } from "vitest";
import { BoxGeometry } from "three";
import type { SurfaceMeshData } from "../mesh/surfaceMesh";
import { computeMeshSection, type SectionPlane } from "./meshSection";
import { measureSectionSideVolumes, qualifySectionSolid } from "./sectionVolumes";
import {
  computeGeometryAnalysisBasicMetrics,
  computeGeometryAnalysisTopologySummary,
  createGeometryAnalysisSnapshot,
  evaluateGeometryAnalysisEligibility,
  formatGeometryAnalysisSnapshotId,
} from "./analysisBridge";

const mesh = (positions: number[], indices: number[] | null): SurfaceMeshData => ({
  label: "test",
  positions: new Float32Array(positions),
  indices: indices ? new Uint32Array(indices) : null,
  normals: null,
  source: { kind: "detachedMesh" },
});

const tetraMesh = () =>
  mesh(
    [
      0, 0, 0,
      1, 0, 0,
      0, 1, 0,
      0, 0, 1,
    ],
    [
      0, 2, 1,
      0, 1, 3,
      0, 3, 2,
      1, 2, 3,
    ]
  );

function combineMeshes(left: SurfaceMeshData, right: SurfaceMeshData): SurfaceMeshData {
  const offset = left.positions.length / 3;
  return mesh([...left.positions, ...right.positions], [...left.indices!, ...Array.from(right.indices!, index => index + offset)]);
}

function cube(side: number, x: number, inward = false): SurfaceMeshData {
  const geometry = new BoxGeometry(side, side, side).translate(x, 0, 0);
  const indices = Array.from(geometry.getIndex()!.array);
  if (inward) {
    for (let i = 0; i < indices.length; i += 3) {
      [indices[i], indices[i + 1]] = [indices[i + 1], indices[i]];
    }
  }
  const result = mesh(Array.from(geometry.getAttribute("position").array), indices);
  geometry.dispose();
  return result;
}

describe("analysisBridge", () => {
  it("formats snapshot ids with zero padding", () => {
    expect(formatGeometryAnalysisSnapshotId(1)).toBe("geometry-analysis-00001");
    expect(formatGeometryAnalysisSnapshotId(42)).toBe("geometry-analysis-00042");
  });

  it("computes basic metrics for tetra mesh", () => {
    const metrics = computeGeometryAnalysisBasicMetrics(tetraMesh(), { verifyBoundary: true });
    expect(metrics.volume).toBeCloseTo(1 / 6, 12);
    expect(metrics.area).toBeCloseTo((3 + Math.sqrt(3)) / 2, 12);
    const surfaceCoordinate = (2 + Math.sqrt(3)) / (3 * (3 + Math.sqrt(3)));
    expect(metrics.surfaceCentroid?.x).toBeCloseTo(surfaceCoordinate, 12);
    expect(metrics.surfaceCentroid?.y).toBeCloseTo(surfaceCoordinate, 12);
    expect(metrics.surfaceCentroid?.z).toBeCloseTo(surfaceCoordinate, 12);
    expect(metrics.centerOfMass).toEqual({ x: 0.25, y: 0.25, z: 0.25 });
    expect(metrics.bounds).not.toBeNull();
  });

  it("preserves the area-weighted centroid under uneven subdivision of an open sheet", () => {
    const corners = [0, 0, 7, 4, 0, 7, 4, 2, 7, 0, 2, 7];
    const quad = mesh(corners, [0, 1, 2, 0, 2, 3]);
    const split = mesh([...corners, 3, 0.5, 7], [0, 1, 4, 1, 2, 4, 2, 0, 4, 0, 2, 3]);
    for (const sheet of [quad, split]) {
      const metrics = computeGeometryAnalysisBasicMetrics(sheet, { verifyBoundary: true });
      expect(metrics).toMatchObject({ area: 8, surfaceCentroid: { x: 2, y: 1, z: 7 }, volume: null, centerOfMass: null });
    }
  });

  it("translates both centroids and accepts reversing the entire solid winding", () => {
    const tetra = tetraMesh();
    const reference = computeGeometryAnalysisBasicMetrics(tetra, { verifyBoundary: true });
    const translation = { x: 100_000, y: -200_000, z: 300_000 };
    for (let i = 0; i < tetra.positions.length; i += 3) {
      tetra.positions[i] += translation.x;
      tetra.positions[i + 1] += translation.y;
      tetra.positions[i + 2] += translation.z;
    }
    const indices = tetra.indices!.slice();
    for (let i = 0; i < indices.length; i += 3) {
      [indices[i], indices[i + 1]] = [indices[i + 1], indices[i]];
    }

    const metrics = computeGeometryAnalysisBasicMetrics({ ...tetra, indices }, { verifyBoundary: true });
    expect(metrics.volume).toBeCloseTo(1 / 6, 12);
    for (const axis of ["x", "y", "z"] as const) {
      expect(metrics.surfaceCentroid?.[axis]).toBeCloseTo(reference.surfaceCentroid![axis] + translation[axis], 10);
      expect(metrics.centerOfMass?.[axis]).toBe(reference.centerOfMass![axis] + translation[axis]);
    }
  });

  it.each([
    { side: 1, volume: 2, centroidX: 0 },
    { side: 2, volume: 9, centroidX: -7 / 3 },
  ])("measures separated opposite-wound cubes with total volume $volume", ({ side, volume, centroidX }) => {
    const both = combineMeshes(cube(side, -3), cube(1, 3, true));
    const metrics = computeGeometryAnalysisBasicMetrics(both, { verifyBoundary: true });
    expect(metrics.volume).toBeCloseTo(volume, 12);
    expect(metrics.centerOfMass?.x).toBeCloseTo(centroidX, 12);
    expect(metrics.centerOfMass?.y).toBeCloseTo(0, 12);
    expect(metrics.centerOfMass?.z).toBeCloseTo(0, 12);
    expect(metrics.volumeReason).toBeUndefined();
  });

  it("partitions opposite-wound solids across planes through one, both, or neither", () => {
    const both = combineMeshes(cube(2, -3), cube(1, 3, true));
    const source = qualifySectionSolid(both, true);
    for (const { origin, normal, positive, negative, area } of [
      { origin: { x: 3, y: 0, z: 0 }, normal: { x: 1, y: 0, z: 0 }, positive: .5, negative: 8.5, area: 1 },
      { origin: { x: 3, y: 0, z: 0 }, normal: { x: -1, y: 0, z: 0 }, positive: 8.5, negative: .5, area: 1 },
      { origin: { x: 0, y: 0, z: 0 }, normal: { x: 1, y: 0, z: 0 }, positive: 1, negative: 8, area: 0 },
      { origin: { x: 0, y: 0, z: 0 }, normal: { x: 0, y: 0, z: 1 }, positive: 4.5, negative: 4.5, area: 5 },
      { origin: { x: -5, y: 0, z: 0 }, normal: { x: 1, y: 0, z: 0 }, positive: 9, negative: 0, area: 0 },
    ]) {
      const plane: SectionPlane = { origin, normal };
      const section = computeMeshSection(both, plane, 1e-6);
      expect(section.area).toBeCloseTo(area, 11);
      const measured = measureSectionSideVolumes(source, plane, section, 1e-6);
      expect(measured).toHaveProperty("componentCount", 2);
      if ("reason" in measured) throw new Error(measured.reason);
      expect(measured.volume.positive).toBeCloseTo(positive, 11);
      expect(measured.volume.negative).toBeCloseTo(negative, 11);
      expect(measured.volume.positive + measured.volume.negative).toBeCloseTo(9, 11);
    }
    expect(qualifySectionSolid(both)).toHaveProperty("reason");
  });

  it("accepts separation along Y when component X bounds overlap", () => {
    const both = combineMeshes(cube(2, -3, true), cube(1, 3));
    for (let i = 0; i < both.positions.length; i += 3) {
      [both.positions[i], both.positions[i + 1]] = [both.positions[i + 1], -both.positions[i]];
    }
    const metrics = computeGeometryAnalysisBasicMetrics(both, { verifyBoundary: true });
    expect(metrics.volume).toBeCloseTo(9, 12);
    expect(metrics.centerOfMass?.x).toBeCloseTo(0, 12);
    expect(metrics.centerOfMass?.y).toBeCloseTo(7 / 3, 12);
  });

  it("preserves surface measurements when nested component bounds overlap", () => {
    const nested = combineMeshes(cube(2, 0), cube(1, 0, true));
    expect(qualifySectionSolid(nested, true)).toEqual({
      reason: expect.stringContaining("component bounds touch or overlap"),
    });
    const metrics = computeGeometryAnalysisBasicMetrics(nested, { verifyBoundary: true });
    expect(metrics).toMatchObject({
      volume: null, centerOfMass: null, area: 30,
      surfaceCentroid: { x: 0, y: 0, z: 0 },
      bounds: { min: [-1, -1, -1], max: [1, 1, 1] },
      volumeReason: expect.stringContaining("component bounds touch or overlap"),
    });
  });

  it("withholds solid metrics when separated surfaces have touching bounds", () => {
    const tetra = tetraMesh();
    const offset = [1, 0.25, 0.25];
    const second = Array.from(tetra.positions, (coordinate, i) => coordinate + offset[i % 3]);
    const both = combineMeshes(tetra, mesh(second, [...tetra.indices!]));
    expect(qualifySectionSolid(both, true)).toEqual({
      reason: expect.stringContaining("component bounds touch or overlap"),
    });
    const metrics = computeGeometryAnalysisBasicMetrics(both, { verifyBoundary: true });
    expect(metrics).toMatchObject({
      volume: null, centerOfMass: null, volumeReason: expect.stringContaining("component bounds touch or overlap"),
    });
    expect(metrics.area).toBeCloseTo(3 + Math.sqrt(3), 12);
    expect(metrics.surfaceCentroid).not.toBeNull();
  });

  it("computes topology summary for tetra mesh", () => {
    const topology = computeGeometryAnalysisTopologySummary(tetraMesh());
    expect(topology.vertexCount).toBe(4);
    expect(topology.edgeCount).toBe(6);
    expect(topology.faceCount).toBe(4);
    expect(topology.eulerCharacteristic).toBe(2);
    expect(topology.boundaryCount).toBe(0);
    expect(topology.manifold).toBe(true);
  });

  it("rejects empty mesh eligibility", () => {
    const empty = mesh([], []);
    const eligibility = evaluateGeometryAnalysisEligibility(empty);
    expect(eligibility.eligible).toBe(false);
    expect(eligibility.reason).toMatch(/no mesh vertices/i);
  });

  it("creates analysis-ready snapshot for eligible mesh", () => {
    const snapshot = createGeometryAnalysisSnapshot({
      mesh: tetraMesh(),
      sourceObjectId: "obj-1",
      sourceObjectName: "Tetra",
      snapshotSequence: 7,
      createdAt: 123,
    });
    expect(snapshot.id).toBe("geometry-analysis-00007");
    expect(snapshot.sourceObjectId).toBe("obj-1");
    expect(snapshot.createdAt).toBe(123);
    expect(snapshot.mesh.positions.length).toBeGreaterThan(0);
    expect(snapshot.readiness.stats.vertexCount).toBeGreaterThan(0);
  });
});

