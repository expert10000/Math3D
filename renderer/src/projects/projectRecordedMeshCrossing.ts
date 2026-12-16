import { type Math3DProject, type MeshDocument, type MeshSelfCrossingEvidence } from "@math3d/core";
import { matchesMeshSelfCrossingSource } from "../mesh/meshReportBundle";
import { findMeshReplayDocument, type MeshReplayBundle } from "../mesh/meshReplay";
import { MeshResourceStore } from "../mesh/meshResourceStore";
import type { SurfaceMeshData } from "../mesh/surfaceMesh";
import { projectResourceInventory, type ProjectResourceReader } from "./projectResources";

/** Resolve the original report revision using the Project's verified document and buffer references. */
export function readProjectRecordedMeshCrossingSource(
  project: Math3DProject, source: MeshSelfCrossingEvidence["source"], read: ProjectResourceReader,
): Pick<SurfaceMeshData, "positions" | "indices"> {
  const entry = project.workspace.entries.find(item => item.module === "mesh" && item.expected.id === source.id);
  if (!entry || entry.checkpoint.format !== "math3d.mesh-document") {
    throw new TypeError("The recorded Mesh document is unavailable in this Project.");
  }
  const matches = (document: MeshDocument) => matchesMeshSelfCrossingSource(source, document.identity, document.source.resource.checksum);
  const checkpoint = entry.checkpoint;
  let document: MeshDocument | null;
  if (entry.replay) {
    if (entry.replay.format !== "math3d.mesh-replay.v1") throw new TypeError("The recorded Mesh replay format is unavailable.");
    document = findMeshReplayDocument(entry.replay.payload as unknown as MeshReplayBundle, entry.expected, matches);
  } else {
    document = matches(checkpoint) && entry.expected.revision === source.revision &&
      entry.expected.structuralHash === source.structuralHash ? checkpoint : null;
  }
  if (!document) throw new TypeError("The exact recorded Mesh revision is unavailable in this Project.");
  const reference = document.source.resource;
  const requirement = projectResourceInventory(project).find(item =>
    item.kind === "mesh-buffers" && item.id === reference.id && item.checksum === reference.checksum && item.owners.includes(source.id));
  const bytes = requirement && read(requirement);
  if (!bytes) throw new TypeError("The recorded Mesh buffers are missing from this Project.");
  const store = new MeshResourceStore();
  store.import(reference, bytes);
  const buffers = store.resolve(reference);
  if (!buffers?.indices?.length) throw new TypeError("The recorded Mesh is not indexed.");
  return { positions: buffers.positions, indices: buffers.indices };
}
