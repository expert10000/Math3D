/// <reference lib="webworker" />

import { checkMeshCapIntersections, checkMeshComponentCoplanarOverlaps, checkMeshComponentCrossings, checkMeshComponentSelfCrossings } from "../mesh/meshComponentCrossings";
import type { MeshComponentCrossingsReply, MeshCrossingWorkerRequest } from "../mesh/meshComponentCrossingsWorkerClient";

const scope = self as unknown as DedicatedWorkerGlobalScope;
scope.onmessage = ({ data }: MessageEvent<MeshCrossingWorkerRequest>) => {
  try {
    const { positions, indices } = data;
    const result = "faces" in data
      ? (data.checkCoplanarOverlaps ? checkMeshComponentCoplanarOverlaps : checkMeshComponentSelfCrossings)(positions, indices, data.faces)
      : (data.checkCoplanarArea ? checkMeshCapIntersections : checkMeshComponentCrossings)(positions, indices, data.first, data.second);
    const reply: MeshComponentCrossingsReply = { ok: true, result };
    scope.postMessage(reply);
  } catch (error) {
    const reply: MeshComponentCrossingsReply = {
      ok: false, message: error instanceof Error ? error.message : "The component crossing check failed.",
    };
    scope.postMessage(reply);
  }
};
