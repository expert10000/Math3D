import { describe, expect, it } from "vitest";
import type { SurfaceMeshData } from "../mesh/surfaceMesh";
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

  it("withholds the center of mass for multiple closed boundary components", () => {
    const tetra = tetraMesh();
    const second = Array.from(tetra.positions, (coordinate, i) => coordinate + (i % 3 === 0 ? 4 : 0));
    const both = mesh([...tetra.positions, ...second], [...tetra.indices!, ...Array.from(tetra.indices!, index => index + 4)]);
    const metrics = computeGeometryAnalysisBasicMetrics(both, { verifyBoundary: true });
    expect(metrics.volume).toBeCloseTo(1 / 3, 12);
    expect(metrics.surfaceCentroid).not.toBeNull();
    expect(metrics.centerOfMass).toBeNull();
    expect(metrics.centerOfMassReason).toMatch(/one connected solid boundary/);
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

