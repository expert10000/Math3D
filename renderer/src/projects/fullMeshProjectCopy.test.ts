import { describe, expect, it } from "vitest";
import { createMixedWorkspaceDocument, encodeMeshBuffers, sha256Checksum, type CanonicalJsonValue } from "@math3d/core";
import { MIXED_REPLAY_FORMATS } from "../kernel/mixedWorkspaceReplay";
import { MeshDocumentAdapter } from "../mesh/meshDocumentAdapter";
import type { SurfaceMeshData } from "../mesh/surfaceMesh";
import { stageFullMeshProjectCopy } from "./fullMeshProjectCopy";
import { MAX_PROJECT_RESOURCE_BYTES } from "./projectResources";

const mesh: SurfaceMeshData = {
  label: "Patch",
  positions: new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0, 1, 1, 0]),
  indices: new Uint32Array([0, 1, 2, 1, 3, 2]),
  normals: new Float32Array([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1]),
  uvs: new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]),
  source: { kind: "import", format: "ply", filename: "patch.ply" },
};

describe("stageFullMeshProjectCopy", () => {
  it("adds a separate exact source and leaves existing entries, replay and order intact", () => {
    const original = MeshDocumentAdapter.fromMesh(mesh).document();
    const preview = MeshDocumentAdapter.fromMesh({
      ...mesh, positions: mesh.positions.subarray(0, 9), indices: mesh.indices!.subarray(0, 3),
      normals: mesh.normals!.subarray(0, 9), uvs: mesh.uvs!.subarray(0, 6),
    });
    const replay = preview.replayBundle();
    const workspace = createMixedWorkspaceDocument({
      entries: [
        { module: "mesh", checkpoint: replay.checkpoint.document, expected: preview.document().identity,
          replay: { format: MIXED_REPLAY_FORMATS.mesh, payload: replay as unknown as CanonicalJsonValue } },
        { module: "mesh", checkpoint: original, expected: original.identity, replay: null },
      ],
      activeDocumentIds: [preview.document().identity.id, original.identity.id],
      results: [], relations: [], artifacts: [], constructions: [], committedSelection: null,
    });
    const staged = stageFullMeshProjectCopy(workspace, mesh);
    const document = staged.adapter.document();
    const originalBytes = encodeMeshBuffers(mesh);

    expect(staged.added).toBe(true);
    expect(document.identity.id).not.toBe(original.identity.id);
    expect(document.metadata).toEqual({ label: "Patch (full source)", importedFrom: "patch.ply" });
    expect(document.source.resource.checksum).toBe(sha256Checksum(originalBytes));
    expect(staged.adapter.resources.bytes(document.source.resource)).toEqual(originalBytes);
    expect(staged.workspace.activeDocumentIds).toEqual([...workspace.activeDocumentIds, document.identity.id]);
    expect(staged.workspace.entries.filter(entry => entry.expected.id !== document.identity.id)).toEqual(workspace.entries);
    expect(preview.replayBundle()).toEqual(replay);

    const repeated = stageFullMeshProjectCopy(staged.workspace, mesh);
    expect(repeated.added).toBe(false);
    expect(repeated.workspace).toBe(staged.workspace);
  });

  it("rejects an oversized source before constructing a resource", () => {
    const workspace = createMixedWorkspaceDocument({
      entries: [], activeDocumentIds: [], results: [], relations: [], artifacts: [], constructions: [], committedSelection: null,
    });
    const positions = new Float32Array(MAX_PROJECT_RESOURCE_BYTES / Float32Array.BYTES_PER_ELEMENT);
    expect(() => stageFullMeshProjectCopy(workspace, { ...mesh, positions })).toThrow("Project source resources exceed 64 MiB.");
  });
});
