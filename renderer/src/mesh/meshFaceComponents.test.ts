import { describe, expect, it } from "vitest";
import { createMixedWorkspaceDocument } from "@math3d/core";
import { stageMeshComponentProjectCopy } from "../projects/fullMeshProjectCopy";
import { MeshDocumentAdapter } from "./meshDocumentAdapter";
import { computeMeshFaceComponents, copyMeshFaceComponent, removeMeshFaceComponent } from "./meshFaceComponents";
import type { SurfaceMeshData } from "./surfaceMesh";

const source: SurfaceMeshData = {
  label: "Three patches",
  positions: Float32Array.from([
    0, 0, 0, 1, 0, 0, 0, 1, 0, 1, 1, 0,
    -1, 0, 0, 0, -1, 0, 2, 0, 0, 3, 0, 0, 2, 1, 0,
  ]),
  indices: Uint32Array.from([0, 1, 2, 6, 8, 7, 2, 1, 3, 0, 4, 5]),
  normals: Float32Array.from({ length: 27 }, (_, i) => i / 32),
  uvs: Float32Array.from({ length: 18 }, (_, i) => i / 32),
  source: { kind: "proceduralObjects" },
};

describe("indexed face components", () => {
  it("joins via complete edges while separating faces that meet only at a vertex", () => {
    const groups = computeMeshFaceComponents(source.indices!, 9);
    expect(groups.components).toEqual([
      { firstFace: 0, faceCount: 2, offset: 0 },
      { firstFace: 1, faceCount: 1, offset: 2 },
      { firstFace: 3, faceCount: 1, offset: 3 },
    ]);
    expect(Array.from(groups.faces)).toEqual([0, 2, 1, 3]);
    expect(() => computeMeshFaceComponents(new Uint32Array([0, 1, 9]), 9)).toThrow("Face f0 has invalid indices.");
    expect(() => computeMeshFaceComponents(new Uint32Array([0, 0, 1]), 9)).toThrow("Face f0 has invalid indices.");
  });

  it("includes every face at a nonmanifold shared edge", () => {
    const groups = computeMeshFaceComponents(new Uint32Array([0, 1, 2, 1, 0, 3, 0, 1, 4]), 5);
    expect(groups.components).toEqual([{ firstFace: 0, faceCount: 3, offset: 0 }]);
    expect(Array.from(groups.faces)).toEqual([0, 1, 2]);
  });

  it("removes one component, retaining shared vertices and all retained face attributes in order", () => {
    const groups = computeMeshFaceComponents(source.indices!, 9);
    const removed = groups.components[2];
    const remaining = removeMeshFaceComponent(source, groups.faces.subarray(removed.offset, removed.offset + removed.faceCount));
    const retainedVertices = [0, 1, 2, 6, 8, 7, 3];
    const retainedAttribute = (values: Float32Array, stride: number) => Float32Array.from(
      retainedVertices.flatMap(index => Array.from(values.subarray(index * stride, (index + 1) * stride))),
    );
    expect(remaining).toMatchObject({
      label: source.label,
      indices: Uint32Array.of(0, 1, 2, 3, 4, 5, 2, 1, 6),
      positions: retainedAttribute(source.positions, 3),
      normals: retainedAttribute(source.normals!, 3),
      uvs: retainedAttribute(source.uvs!, 2),
    });
    expect(computeMeshFaceComponents(remaining.indices!, 7).components).toHaveLength(2);
    const adapter = MeshDocumentAdapter.fromMesh(source);
    const before = adapter.document();
    const updated = adapter.replaceMesh(remaining, "replace", {
      traceOperation: "mesh-topology:component-remove", firstFace: removed.firstFace, faceCount: removed.faceCount,
    });
    expect(updated.identity.id).toBe(before.identity.id);
    expect(updated.source.resource.checksum).not.toBe(before.source.resource.checksum);
    expect(adapter.history().undoDepth).toBe(1);
    expect(adapter.undo()?.source.resource.checksum).toBe(before.source.resource.checksum);
    expect(adapter.mesh()).toMatchObject({
      positions: source.positions, indices: source.indices, normals: source.normals, uvs: source.uvs,
    });
  });

  it("refuses a removal of every face and invalid or unordered face ordinals", () => {
    expect(() => removeMeshFaceComponent(source, Uint32Array.of(0, 1, 2, 3))).toThrow(/last component/);
    expect(() => removeMeshFaceComponent(source, Uint32Array.of(4))).toThrow(/no longer matches/);
    expect(() => removeMeshFaceComponent(source, Uint32Array.of(2, 1))).toThrow(/no longer matches/);
    expect(() => removeMeshFaceComponent(source, Uint32Array.of(1, 1))).toThrow(/no longer matches/);
  });

  it("compacts indices and preserves positions, normals and UVs through Project resource restoration", () => {
    const parent = MeshDocumentAdapter.fromMesh(source);
    const document = parent.document();
    const workspace = createMixedWorkspaceDocument({
      entries: [{ module: "mesh", checkpoint: document, expected: document.identity, replay: null }],
      activeDocumentIds: [document.identity.id],
      results: [], relations: [], artifacts: [], constructions: [], committedSelection: null,
    });
    const selected = copyMeshFaceComponent(source, new Uint32Array([1]), "Separate patch");
    const attribute = (values: Float32Array, stride: number) => Float32Array.from(
      [6, 8, 7].flatMap(index => Array.from(values.subarray(index * stride, (index + 1) * stride))),
    );
    expect(selected).toMatchObject({
      indices: new Uint32Array([0, 1, 2]),
      positions: attribute(source.positions, 3),
      normals: attribute(source.normals!, 3),
      uvs: attribute(source.uvs!, 2),
    });
    const staged = stageMeshComponentProjectCopy(workspace, selected, document, 1);
    expect(staged.added).toBe(true);
    expect(staged.workspace.entries[0]).toEqual(workspace.entries[0]);
    expect(staged.workspace.relations).toMatchObject([{
      kind: "derived-from", operation: "mesh.extract-component", sources: [parent.sourceGeneration()],
      parameters: { firstFace: 1, faceCount: 1, sourceChecksum: document.source.resource.checksum },
    }]);
    const reopened = MeshDocumentAdapter.restore(staged.adapter.exportPackage());
    expect(reopened.document()).toEqual(staged.adapter.document());
    expect(reopened.mesh()).toMatchObject({
      positions: selected.positions, indices: selected.indices, normals: selected.normals, uvs: selected.uvs,
    });
    expect(stageMeshComponentProjectCopy(staged.workspace, selected, document, 1).added).toBe(false);
    expect(parent.document()).toEqual(document);
    expect(parent.history().undoDepth).toBe(0);
  });
});
