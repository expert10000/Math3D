import { describe, expect, it } from "vitest";
import type { SurfaceMeshData } from "./surfaceMesh";
import { computeMeshTopologyInspector } from "./topologyInspector";
import { removeNonManifoldIncidentFace } from "./nonManifoldFaceRepair";

const makeQuadMesh = (): SurfaceMeshData => ({
  label: "Quad",
  positions: Float32Array.from([
    0, 0, 0,
    1, 0, 0,
    1, 1, 0,
    0, 1, 0,
  ]),
  indices: Uint32Array.from([0, 1, 2, 0, 2, 3]),
  normals: null,
  uvs: null,
  source: { kind: "proceduralObjects" },
  adjacency: null,
  meanEdgeLength: null,
  validation: null,
});

const makeNonManifoldFan = (): SurfaceMeshData => ({
  label: "Fan",
  positions: Float32Array.from([
    0, 0, 0,
    1, 0, 0,
    0, 1, 0,
    0, -1, 0,
    0, 0, 1,
  ]),
  indices: Uint32Array.from([0, 1, 2, 1, 0, 3, 0, 1, 4]),
  normals: null,
  uvs: null,
  source: { kind: "proceduralObjects" },
  adjacency: null,
  meanEdgeLength: null,
  validation: null,
});

const makeTetrahedron = (): SurfaceMeshData => ({
  label: "Tetrahedron",
  positions: Float32Array.from([
    1, 1, 1,
    -1, -1, 1,
    -1, 1, -1,
    1, -1, -1,
  ]),
  indices: Uint32Array.from([0, 2, 1, 0, 1, 3, 0, 3, 2, 1, 2, 3]),
  normals: null,
  uvs: null,
  source: { kind: "proceduralObjects" },
  adjacency: null,
  meanEdgeLength: null,
  validation: null,
});

const makeTouchingTriangleBoundaryChain = (): SurfaceMeshData => ({
  label: "Touching triangles",
  positions: Float32Array.from([
    0, 0, 0,
    1, 0, 0,
    0, 1, 0,
    -1, 0, 0,
    0, -1, 0,
  ]),
  indices: Uint32Array.from([0, 1, 2, 0, 3, 4]),
  normals: null,
  uvs: null,
  source: { kind: "proceduralObjects" },
  adjacency: null,
  meanEdgeLength: null,
  validation: null,
});

describe("computeMeshTopologyInspector", () => {
  it("rejects closed sheets joined only at a pinched vertex", () => {
    const details = computeMeshTopologyInspector({
      positions: Float32Array.from([0,0,0,1,0,0,0,1,0,0,0,1,-1,0,0,0,-1,0,0,0,-1]),
      indices: Uint32Array.from([0,2,1,0,1,3,0,3,2,1,2,3,0,4,5,0,6,4,0,5,6,4,6,5]) });
    expect(details).toMatchObject({ nonManifoldEdgeCount: 0, nonManifoldVertexCount: 1,
      manifold: false, watertight: false, closed: false });
    expect(details?.vertexAdjacencyRows[0].flags).toContain("non-manifold");
  });
  it("reports adjacency rows and boundary flags for an open quad mesh", () => {
    const details = computeMeshTopologyInspector(makeQuadMesh(), { rowLimit: 8, itemLimit: 8 });

    expect(details?.vertexCount).toBe(4);
    expect(details?.faceCount).toBe(2);
    expect(details?.edgeCount).toBe(5);
    expect(details?.boundaryEdgeCount).toBe(4);
    expect(details?.connectedComponentCount).toBe(1);
    expect(details?.eulerCharacteristic).toBe(1);
    expect(details?.watertight).toBe(false);
    expect(details?.manifold).toBe(true);
    expect(details?.orientable).toBe(true);
    expect(details?.open).toBe(true);
    expect(details?.closed).toBe(false);
    expect(details?.topologyTypeLabel).toBe("open mesh");
    expect(details?.orientabilityLabel).toBe("orientable");
    expect(details?.vertexAdjacencyRows[0].detail).toContain("neighbors: v1, v2, v3");
    expect(details?.faceAdjacencyRows[0].detail).toContain("neighbors: f1");
    expect(details?.edgeIncidenceRows.some((row) => row.label === "e0-2" && row.detail.includes("f0, f1"))).toBe(
      true
    );
    expect(details?.boundaryLoops).toHaveLength(1);
    expect(details?.boundaryLoops[0].edgeCount).toBe(4);
    expect(details?.boundaryLoops[0]).toMatchObject({
      label: "loop 1",
      edges: ["0-1", "1-2", "2-3", "0-3"],
      vertices: [0, 1, 2, 3],
      closed: true,
    });
  });

  it("reports closed orientable meshes without boundary loops", () => {
    const details = computeMeshTopologyInspector(makeTetrahedron(), { rowLimit: 8, itemLimit: 8 });

    expect(details?.boundaryEdgeCount).toBe(0);
    expect(details?.boundaryLoops).toEqual([]);
    expect(details?.eulerCharacteristic).toBe(2);
    expect(details?.watertight).toBe(true);
    expect(details?.closed).toBe(true);
    expect(details?.open).toBe(false);
    expect(details?.topologyTypeLabel).toBe("closed mesh");
    expect(details?.orientabilityLabel).toBe("orientable");
  });

  it("reports open boundary chains when boundary edges do not close", () => {
    const details = computeMeshTopologyInspector(makeTouchingTriangleBoundaryChain(), { rowLimit: 8, itemLimit: 8 });

    expect(details?.boundaryEdgeCount).toBe(6);
    expect(details?.boundaryLoops).toHaveLength(1);
    expect(details?.boundaryLoops[0]).toMatchObject({
      label: "chain 1",
      edgeCount: 6,
      closed: false,
    });
  });

  it("flags edges with more than two incident faces", () => {
    const mesh = makeNonManifoldFan();
    // The skipped degenerate face must not shift the displayed patch.
    const indices = Uint32Array.from([0, 0, 1, ...mesh.indices!]);
    const details = computeMeshTopologyInspector({ ...mesh, indices },
      { rowLimit: 12, itemLimit: 8, includeNonManifoldEdgeExamples: true });

    expect(details?.nonManifoldEdgeCount).toBe(1);
    expect(details?.manifold).toBe(false);
    expect(details?.topologyTypeLabel).toBe("non-manifold mesh");
    expect(details?.watertight).toBe(false);
    expect(details?.orientable).toBeNull();
    expect(details?.orientabilityLabel).toBe("unknown");
    expect(details?.edgeIncidenceRows.find((row) => row.label === "e0-1")?.flags).toContain("non-manifold");
    expect(details?.nonManifoldEdgeExamples).toMatchObject([{
      a: 0, b: 1, incidentFaceCount: 3, incidentFaceOrdinals: [1, 2, 3],
      pointA: { x: 0, y: 0, z: 0 }, pointB: { x: 1, y: 0, z: 0 },
    }]);
    expect(Array.from(details!.nonManifoldEdgeExamples![0].incidentPositions)).toEqual(
      Array.from(mesh.indices!, index => Array.from(mesh.positions.subarray(index * 3, index * 3 + 3))).flat(),
    );
  });

  it("removes precisely the selected source face even after the inspector skips an invalid triangle", () => {
    const fan = makeNonManifoldFan();
    const mesh = {
      ...fan,
      indices: Uint32Array.from([0, 0, 1, ...fan.indices!]),
      normals: new Float32Array(15),
      uvs: new Float32Array(10),
      adjacency: [[1, 2, 3, 4]],
      meanEdgeLength: 1,
    };
    const edge = computeMeshTopologyInspector(mesh, { includeNonManifoldEdgeExamples: true })!.nonManifoldEdgeExamples![0];
    const repaired = removeNonManifoldIncidentFace(mesh, edge, 2);
    expect(Array.from(repaired.indices!)).toEqual([0, 0, 1, 0, 1, 2, 0, 1, 4]);
    expect(Array.from(mesh.indices)).toEqual([0, 0, 1, 0, 1, 2, 1, 0, 3, 0, 1, 4]);
    expect(repaired.positions).toBe(mesh.positions);
    expect(repaired.normals).toBe(mesh.normals);
    expect(repaired.uvs).toBe(mesh.uvs);
    expect(repaired).toMatchObject({ adjacency: null, meanEdgeLength: null, validation: null });
    expect(computeMeshTopologyInspector(repaired)?.nonManifoldEdgeCount).toBe(0);

    expect(() => removeNonManifoldIncidentFace(fan, edge, 2)).toThrow("The incident faces changed");
    expect(() => removeNonManifoldIncidentFace(mesh, edge, 0)).toThrow("Select an indexed face");
    expect(() => removeNonManifoldIncidentFace({ ...mesh, indices: null }, edge, 2)).toThrow("Select an indexed face");
  });

  it("retains full incidence counts for high-degree edges while returning a bounded triangle patch", () => {
    const positions = Float32Array.from([0, 0, 0, 1, 0, 0, ...Array.from({ length: 10 }, (_, i) => [0, 1, i]).flat()]);
    const indices = Uint32Array.from(Array.from({ length: 10 }, (_, i) => [0, 1, i + 2]).flat());
    const result = computeMeshTopologyInspector({ positions, indices }, { includeNonManifoldEdgeExamples: true });
    expect(result?.nonManifoldEdgeExamples?.[0]).toMatchObject({
      incidentFaceCount: 10, incidentFaceOrdinals: [0, 1, 2, 3, 4, 5, 6, 7],
    });
    expect(result?.nonManifoldEdgeExamples?.[0].incidentPositions).toHaveLength(8 * 9);
  });

  it("keeps disconnected open patches separate even when their positions coincide", () => {
    const mesh = makeQuadMesh();
    const patches = { ...mesh,
      positions: Float32Array.from([...mesh.positions, ...mesh.positions]),
      indices: Uint32Array.from([...mesh.indices, ...Array.from(mesh.indices, (index) => index + 4)]),
    };
    const details = computeMeshTopologyInspector(patches);
    expect(details?.connectedComponentCount).toBe(2);
    expect(details?.boundaryEdgeCount).toBe(8);
    expect(details?.watertight).toBe(false);
  });
});
