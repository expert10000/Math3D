/// <reference lib="webworker" />

import { computeMeshFaceComponents } from "../mesh/meshFaceComponents";
import type { MeshFaceComponentReply, MeshFaceComponentRequest } from "../mesh/meshFaceComponentWorkerClient";

const scope = self as unknown as DedicatedWorkerGlobalScope;
scope.onmessage = ({ data }: MessageEvent<MeshFaceComponentRequest>) => {
  try {
    const result = computeMeshFaceComponents(data.indices, data.vertexCount);
    const reply: MeshFaceComponentReply = { ok: true, result };
    scope.postMessage(reply, [result.faces.buffer]);
  } catch (error) {
    const reply: MeshFaceComponentReply = {
      ok: false, message: error instanceof Error ? error.message : "Component inspection failed.",
    };
    scope.postMessage(reply);
  }
};
