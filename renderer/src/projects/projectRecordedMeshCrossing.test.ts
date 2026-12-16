import { describe, expect, it } from "vitest";
import { createMath3DProject, createMixedWorkspaceDocument, parseMath3DProject, serializeMath3DProject,
  type CanonicalJsonValue, type MeshDocument, type MeshResourceReference } from "@math3d/core";
import { verifyRecordedMeshCrossing } from "../mesh/meshComponentCrossings";
import { MeshDocumentAdapter } from "../mesh/meshDocumentAdapter";
import type { SurfaceMeshData } from "../mesh/surfaceMesh";
import { readProjectRecordedMeshCrossingSource } from "./projectRecordedMeshCrossing";
import { captureProjectResources, type ProjectResourceReader } from "./projectResources";

const folded: SurfaceMeshData = {
  label: "Folded bipyramid", source: { kind: "proceduralObjects" },
  positions: Float32Array.of(0, 0, 0, 2, 0, 0, 0, 2, 0, .25, .25, 2, 1.5, .25, 1),
  indices: Uint32Array.of(0, 1, 3, 1, 2, 3, 2, 0, 3, 1, 0, 4, 2, 1, 4, 0, 2, 4),
};
const identity = (document: MeshDocument) => ({ ...document.identity, resourceChecksum: document.source.resource.checksum });

function fixture() {
  const adapter = MeshDocumentAdapter.fromMesh(folded);
  const checkpoint = identity(adapter.document());
  const shifted = adapter.replaceMesh({ ...folded, positions: folded.positions.map(value => value + 1) });
  const retained = identity(shifted);
  const live = adapter.replaceMesh({ ...folded, positions: folded.positions.map(value => value - 1) });
  const replay = adapter.replayBundle();
  const workspace = createMixedWorkspaceDocument({
    entries: [{ module: "mesh", checkpoint: replay.checkpoint.document, expected: live.identity,
      replay: { format: "math3d.mesh-replay.v1", payload: replay as unknown as CanonicalJsonValue } }],
    activeDocumentIds: [live.identity.id], constructions: [], results: [], relations: [], artifacts: [], committedSelection: null,
  });
  const project = createMath3DProject(workspace, { stableKey: "historic-crossing" });
  const resources = captureProjectResources(project, item => adapter.resources.bytes(item.reference as MeshResourceReference));
  const read: ProjectResourceReader = item => resources.bytes(item);
  return { adapter, project: parseMath3DProject(serializeMath3DProject(project)), checkpoint, retained, live, read };
}

describe("Project-backed recorded Mesh crossings", () => {
  it("finds the checkpoint and an intermediate revision after Project round-trip without changing current history", () => {
    const { adapter, project, checkpoint, retained, live, read } = fixture();
    const history = adapter.history();
    for (const [source, shift] of [[checkpoint, 0], [retained, 1]] as const) {
      const mesh = readProjectRecordedMeshCrossingSource(project, source, read);
      expect(mesh.positions).toEqual(folded.positions.map(value => value + shift));
      expect(mesh.indices).toEqual(folded.indices);
      const crossing = verifyRecordedMeshCrossing(mesh.positions, mesh.indices!, { firstFace: 1, secondFace: 3 });
      expect(crossing).not.toBeNull();
      const [a, b] = crossing!.segment;
      expect([(a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2]).toEqual([
        expect.closeTo(1.6 + shift, 6), expect.closeTo(.1 + shift, 6), expect.closeTo(.4 + shift, 6),
      ]);
    }
    expect(adapter.document()).toEqual(live);
    expect(adapter.history()).toEqual(history);
  });

  it("rejects unavailable document identities, revisions and missing or altered resources", () => {
    const { project, checkpoint, retained, read } = fixture();
    expect(() => readProjectRecordedMeshCrossingSource(project, { ...checkpoint, id: "mesh:missing" }, read)).toThrow(/document is unavailable/);
    for (const source of [
      { ...checkpoint, revision: retained.revision },
      { ...checkpoint, structuralHash: retained.structuralHash },
      { ...checkpoint, resourceChecksum: retained.resourceChecksum },
    ]) {
      expect(() => readProjectRecordedMeshCrossingSource(project, source, read)).toThrow(/exact recorded Mesh revision is unavailable/);
    }
    expect(() => readProjectRecordedMeshCrossingSource(project, checkpoint, () => null)).toThrow(/buffers are missing/);
    expect(() => readProjectRecordedMeshCrossingSource(project, checkpoint, item => {
      const altered = read(item)!.slice();
      altered[0] ^= 1;
      return altered;
    })).toThrow(/checksum does not match/);
  });
});
