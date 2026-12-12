/// <reference lib="webworker" />

import { computeMeshFaceComponents } from "../mesh/meshFaceComponents";
import { measureMeshShellVolumes } from "../mesh/meshShellVolumes";
import type { MeshFaceComponentReply, MeshFaceComponentRequest } from "../mesh/meshFaceComponentWorkerClient";

const scope = self as unknown as DedicatedWorkerGlobalScope;
scope.onmessage = ({ data }: MessageEvent<MeshFaceComponentRequest>) => {
  try {
    const { indices, positions } = data;
    const groups = computeMeshFaceComponents(indices, Math.floor(positions.length / 3));
    const volumes = measureMeshShellVolumes(positions, indices, groups);
    const reply: MeshFaceComponentReply = { ok: true, result: { groups, volumes } };
    scope.postMessage(reply, [groups.faces.buffer]);
  } catch (error) {
    const reply: MeshFaceComponentReply = {
      ok: false, message: error instanceof Error ? error.message : "Component inspection failed.",
    };
    scope.postMessage(reply);
  }
};
