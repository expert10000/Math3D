import { describe, expect, it } from "vitest";
import { MeshDocumentAdapter } from "./meshDocumentAdapter";
import { computeMeshFaceComponents } from "./meshFaceComponents";
import { checkMeshCapIntersections } from "./meshComponentCrossings";
import { meshReportGeometry } from "./meshReportBundle";
import { measureMeshShellVolumes } from "./meshShellVolumes";
import {
  canRepairMeshShellWinding, prepareMeshShellWinding, prepareMeshShellWindingRepair, repairMeshShellWinding, reverseMeshShellWinding,
} from "./meshShellWinding";
import { appendPlanarBoundaryCap, capCrossingsAllowApply, planarCapCrossingRequest, preparePlanarBoundaryCap } from "./planarBoundaryCap";
import type { SurfaceMeshData } from "./surfaceMesh";
import { computeMeshTopologyInspector } from "./topologyInspector";

const mesh: SurfaceMeshData = {
  label: "Opposite tetrahedra",
  positions: Float32Array.from([0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 3, 0, 0, 4, 0, 0, 3, 1, 0, 3, 0, 1]),
  indices: Uint32Array.from([0, 2, 1, 0, 1, 3, 1, 2, 3, 2, 0, 3, 4, 5, 6, 4, 7, 5, 5, 7, 6, 6, 7, 4]),
  normals: Float32Array.from({ length: 24 }, (_, i) => (1 + i) / 32),
  uvs: Float32Array.from({ length: 16 }, (_, i) => i / 16),
  source: { kind: "proceduralObjects" },
};

function inspect(source: SurfaceMeshData) {
  const groups = computeMeshFaceComponents(source.indices!, source.positions.length / 3);
  return { groups, volumes: measureMeshShellVolumes(source.positions, source.indices!, groups) };
}

function planSecond(source: SurfaceMeshData) {
  const { groups, volumes } = inspect(source);
  const { offset, faceCount } = groups.components[1];
  return prepareMeshShellWinding(source, groups.faces.subarray(offset, offset + faceCount), volumes[1]);
}

describe("reverse selected shell winding", () => {
  it("reverses only the selected indices and normals and restores their exact resource in one Undo", () => {
    const adapter = MeshDocumentAdapter.fromMesh(mesh);
    const before = adapter.document();
    const plan = planSecond(mesh);
    expect(plan.signedVolume).toBe(-1 / 6);
    const reversed = reverseMeshShellWinding(mesh, plan);
    expect(reversed.indices).toEqual(Uint32Array.from([
      0, 2, 1, 0, 1, 3, 1, 2, 3, 2, 0, 3, 4, 6, 5, 4, 5, 7, 5, 6, 7, 6, 4, 7,
    ]));
    expect(reversed.positions).toBe(mesh.positions);
    expect(reversed.uvs).toBe(mesh.uvs);
    expect(reversed.normals).toEqual(mesh.normals!.map((value, i) => i < 12 ? value : -value));
    expect(inspect(reversed).volumes.map(volume => volume.signedVolume)).toEqual([1 / 6, 1 / 6]);
    const metrics = meshReportGeometry(reversed).geometry;
    expect(metrics.find(row => row.quantity === "Net signed shell contribution")?.value).toBe(1 / 3);
    expect(metrics.some(row => row.quantity === "Winding cancellation")).toBe(false);

    const edited = adapter.replaceMesh(reversed, "face-edit", { traceOperation: "mesh-topology:face-reverse-winding" });
    expect(edited.identity.id).toBe(before.identity.id);
    expect(adapter.history().undoDepth).toBe(1);
    expect(edited.source.resource.checksum).not.toBe(before.source.resource.checksum);
    expect(adapter.undo()?.source.resource.checksum).toBe(before.source.resource.checksum);
    expect(adapter.mesh()).toMatchObject({ positions: mesh.positions, indices: mesh.indices, normals: mesh.normals, uvs: mesh.uvs });
  });

  it("refuses shared vertices, open or inconsistent shells, and a draft from another source", () => {
    const shared = {
      ...mesh,
      positions: Float32Array.from([...mesh.positions.slice(0, 12), 0, 0, 0, -1, 0, 0, 0, -1, 0, 0, 0, -1]),
      indices: mesh.indices!.map(index => index === 4 ? 0 : index),
    };
    expect(inspect(shared).volumes[1].reason).toBeNull();
    expect(() => planSecond(shared)).toThrow("This shell shares indexed vertices");

    const open = { ...mesh, indices: mesh.indices!.slice(0, -3) };
    expect(() => planSecond(open)).toThrow("requires a closed, consistently wound indexed shell");
    const inconsistentIndices = mesh.indices!.slice();
    [inconsistentIndices[13], inconsistentIndices[14]] = [inconsistentIndices[14], inconsistentIndices[13]];
    expect(() => planSecond({ ...mesh, indices: inconsistentIndices })).toThrow("requires a closed, consistently wound indexed shell");
    expect(() => reverseMeshShellWinding({ ...mesh }, planSecond(mesh))).toThrow("The selected shell changed");
  });
});

function withFlippedFaces(source: SurfaceMeshData, faces: number[]): SurfaceMeshData {
  const indices = source.indices!.slice();
  for (const face of faces) {
    const offset = face * 3;
    [indices[offset + 1], indices[offset + 2]] = [indices[offset + 2], indices[offset + 1]];
  }
  return { ...source, indices };
}

function planFirstRepair(source: SurfaceMeshData) {
  const { groups, volumes } = inspect(source);
  const index = groups.components.findIndex(component => component.firstFace === 0);
  const { offset, faceCount } = groups.components[index];
  return prepareMeshShellWindingRepair(source, groups.faces.subarray(offset, offset + faceCount), volumes[index]);
}

describe("repair selected shell winding", () => {
  it("chooses one flip, restores signed volume, and updates only local normals in one undoable edit", () => {
    const inconsistent = withFlippedFaces(mesh, [0]);
    const adapter = MeshDocumentAdapter.fromMesh(inconsistent);
    const before = adapter.document();
    const inconsistentEdges = (source: SurfaceMeshData) =>
      meshReportGeometry(source).topology.find(row => row.quantity === "Inconsistent interior edges")?.value;
    expect(inconsistentEdges(inconsistent)).toBe(3);
    expect(inspect(inconsistent).volumes[0]).toMatchObject({ reason: "inconsistent-winding" });
    const plan = planFirstRepair(inconsistent);
    expect(Array.from(plan.faces)).toEqual([0]);
    expect(plan.signedVolume).toBe(1 / 6);
    const repaired = repairMeshShellWinding(inconsistent, plan);
    expect(repaired.indices).toEqual(mesh.indices);
    expect(repaired.positions).toBe(inconsistent.positions);
    expect(repaired.uvs).toBe(inconsistent.uvs);
    const n = -1 / Math.sqrt(3);
    expect(repaired.normals).toEqual(Float32Array.from([n, n, n, 1, 0, 0, 0, 1, 0, 0, 0, 1, ...mesh.normals!.subarray(12)]));
    expect(inconsistentEdges(repaired)).toBe(0);
    expect(inspect(repaired).volumes.map(volume => volume.signedVolume)).toEqual([1 / 6, -1 / 6]);
    const edited = adapter.replaceMesh(repaired, "face-edit", { traceOperation: "mesh-topology:face-repair-winding" });
    expect(edited.identity.revision).toBe(before.identity.revision + 1);
    expect(adapter.history().undoDepth).toBe(1);
    expect(adapter.undo()?.source.resource.checksum).toBe(before.source.resource.checksum);
    expect(adapter.mesh()).toMatchObject({ indices: inconsistent.indices, normals: mesh.normals });
    expect(() => repairMeshShellWinding({ ...inconsistent }, plan)).toThrow("The selected shell changed");
  });

  it("keeps the first face in a tie and recomputes finite normals at small scales", () => {
    const tied = withFlippedFaces(mesh, [0, 1]);
    const plan = planFirstRepair(tied);
    expect(Array.from(plan.faces)).toEqual([2, 3]);
    expect(plan.signedVolume).toBe(-1 / 6);
    const tiny = { ...tied, positions: mesh.positions.map(value => value * 1e-12) };
    expect(repairMeshShellWinding(tiny, planFirstRepair(tiny)).normals?.every(Number.isFinite)).toBe(true);
  });

  it("repairs only the reversed rim face of an open cube, preserves its boundary and enables a unit-volume cap", () => {
    const cube: SurfaceMeshData = {
      label: "Open-top unit cube", source: mesh.source,
      positions: Float32Array.of(0,0,0, 1,0,0, 1,1,0, 0,1,0, 0,0,1, 1,0,1, 1,1,1, 0,1,1),
      indices: Uint32Array.of(0,2,1, 0,3,2, 0,1,5, 0,5,4, 1,2,6, 1,6,5, 2,3,7, 2,7,6, 3,0,4, 3,4,7),
      normals: mesh.normals, uvs: mesh.uvs,
    };
    const flipped = withFlippedFaces(cube, [3]);
    const before = computeMeshTopologyInspector(flipped)!;
    expect(before).toMatchObject({ faceCount: 10, boundaryEdgeCount: 4, orientationConsistent: false });
    expect(inspect(flipped).volumes[0]).toEqual({ reason: "open", signedVolume: null, inconsistentInteriorEdges: 2 });
    expect(() => preparePlanarBoundaryCap(flipped, before.boundaryLoops[0])).toThrow("consistently oriented source face");
    const plan = planFirstRepair(flipped);
    expect(plan.faces).toEqual(Uint32Array.of(3));
    expect(plan.signedVolume).toBeNull();
    const repaired = repairMeshShellWinding(flipped, plan);
    expect(repaired.indices).toEqual(cube.indices);
    expect(repaired.positions).toBe(flipped.positions);
    expect(repaired.uvs).toBe(flipped.uvs);
    const after = computeMeshTopologyInspector(repaired)!;
    expect(after).toMatchObject({ faceCount: 10, boundaryEdgeCount: 4, orientationConsistent: true });
    expect(after.boundaryLoops).toEqual(before.boundaryLoops);
    const [openVolume] = inspect(repaired).volumes;
    expect(openVolume).toEqual({ reason: "open", signedVolume: null, inconsistentInteriorEdges: 0 });
    expect(canRepairMeshShellWinding(openVolume)).toBe(false);

    const adapter = MeshDocumentAdapter.fromMesh(flipped);
    const originalChecksum = adapter.document().source.resource.checksum;
    adapter.replaceMesh(repaired, "face-edit", { traceOperation: "mesh-topology:face-repair-winding" });
    expect(adapter.history().undoDepth).toBe(1);
    expect(adapter.undo()?.source.resource.checksum).toBe(originalChecksum);
    expect(adapter.mesh()).toMatchObject({ positions: flipped.positions, indices: flipped.indices, normals: flipped.normals, uvs: flipped.uvs });

    const cap = preparePlanarBoundaryCap(repaired, after.boundaryLoops[0]);
    const { positions, indices, first, second } = planarCapCrossingRequest(repaired, cap);
    expect(capCrossingsAllowApply(checkMeshCapIntersections(positions, indices, first, second))).toBe(true);
    const closed = appendPlanarBoundaryCap(repaired, cap);
    expect(computeMeshTopologyInspector(closed)).toMatchObject({ faceCount: 12, boundaryEdgeCount: 0, eulerCharacteristic: 2 });
    expect(inspect(closed).volumes[0]).toEqual({ reason: null, signedVolume: 1 });
  });

  it("refuses consistent open components, nonorientable components and shared vertices", () => {
    const inconsistent = withFlippedFaces(mesh, [0]);
    expect(() => planFirstRepair({ ...mesh, indices: mesh.indices!.filter((_, i) => i < 9 || i >= 12) }))
      .toThrow("requires an indexed component with inconsistent interior edges");
    const shared = { ...inconsistent, indices: inconsistent.indices!.map(index => index === 4 ? 0 : index) };
    expect(() => planFirstRepair(shared)).toThrow("This shell shares indexed vertices");
    const sharedOpen = { ...shared, indices: shared.indices.filter((_, i) => i < 9 || i >= 12) };
    expect(() => planFirstRepair(sharedOpen)).toThrow("This shell shares indexed vertices");

    // The six-vertex triangulation of the projective plane is closed and nonorientable.
    const nonorientable = {
      ...mesh, normals: null, uvs: null,
      positions: Float32Array.from([0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 1, 1, 1, 2, -2, 3]),
      indices: Uint32Array.from([0, 1, 2, 0, 1, 3, 0, 2, 4, 0, 3, 5, 0, 4, 5,
        1, 2, 5, 1, 3, 4, 1, 4, 5, 2, 3, 4, 2, 3, 5]),
    };
    expect(inspect(nonorientable).volumes[0]).toMatchObject({ reason: "inconsistent-winding" });
    expect(() => planFirstRepair(nonorientable)).toThrow("The selected shell is nonorientable");
    const nonorientableOpen = { ...nonorientable, indices: nonorientable.indices.slice(0, -3) };
    expect(inspect(nonorientableOpen).volumes[0]).toMatchObject({ reason: "open" });
    expect(() => planFirstRepair(nonorientableOpen)).toThrow("The selected shell is nonorientable");
  });

  it("refuses nonmanifold edges and a vertex with a disconnected link in one component", () => {
    const pinched = {
      ...mesh, normals: null, uvs: null,
      positions: Float32Array.of(0,0,0, 1,0,0, 0,1,0, 1,1,0, 2,0,0, 2,2,0),
      indices: Uint32Array.of(0,1,2, 1,2,3, 2,3,4, 3,4,5, 4,5,0),
    };
    expect(inspect(pinched).groups.components).toHaveLength(1);
    expect(computeMeshTopologyInspector(pinched)).toMatchObject({ nonManifoldEdgeCount: 0, nonManifoldVertexCount: 1 });
    expect(() => planFirstRepair(pinched)).toThrow("nonmanifold vertex v0");
    const extraFace = { ...pinched, indices: Uint32Array.of(...pinched.indices, 1,2,4) };
    expect(inspect(extraFace).volumes[0]).toMatchObject({ reason: "non-manifold" });
    expect(() => planFirstRepair(extraFace)).toThrow("requires an indexed component with inconsistent interior edges");
  });
});
