/// <reference lib="webworker" />

import { checkMeshComponentCrossings } from "../mesh/meshComponentCrossings";
import type { MeshComponentCrossingsReply, MeshComponentCrossingsRequest } from "../mesh/meshComponentCrossingsWorkerClient";

const scope = self as unknown as DedicatedWorkerGlobalScope;
scope.onmessage = ({ data }: MessageEvent<MeshComponentCrossingsRequest>) => {
  try {
    const { positions, indices, first, second } = data;
    const reply: MeshComponentCrossingsReply = { ok: true, result: checkMeshComponentCrossings(positions, indices, first, second) };
    scope.postMessage(reply);
  } catch (error) {
    const reply: MeshComponentCrossingsReply = {
      ok: false, message: error instanceof Error ? error.message : "The component crossing check failed.",
    };
    scope.postMessage(reply);
  }
};
