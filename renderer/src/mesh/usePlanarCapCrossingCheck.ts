import { useEffect, useState } from "react";
import type { MeshComponentCrossings } from "./meshComponentCrossings";
import { findMeshComponentCrossings } from "./meshComponentCrossingsWorkerClient";
import { planarCapCrossingRequest, type PlanarBoundaryCap } from "./planarBoundaryCap";
import type { SurfaceMeshData } from "./surfaceMesh";

type CapPreview = { mesh: SurfaceMeshData; cap: PlanarBoundaryCap };
export type PlanarCapCrossingCheck =
  | { kind: "checking" }
  | { kind: "error"; message: string }
  | { kind: "result"; result: MeshComponentCrossings };

export function usePlanarCapCrossingCheck(preview: CapPreview | null): PlanarCapCrossingCheck | null {
  const [checked, setChecked] = useState<{
    preview: CapPreview;
    check: Exclude<PlanarCapCrossingCheck, { kind: "checking" }>;
  } | null>(null);

  useEffect(() => {
    setChecked(null);
    if (!preview) return;
    const request = new AbortController();
    void (async () => {
      try {
        const { positions, indices, first, second } = planarCapCrossingRequest(preview.mesh, preview.cap);
        const result = await findMeshComponentCrossings(positions, indices, first, second, request.signal);
        if (!request.signal.aborted) setChecked({ preview, check: { kind: "result", result } });
      } catch (error) {
        if (!request.signal.aborted) {
          const message = error instanceof Error ? error.message : "The cap crossing check failed.";
          setChecked({ preview, check: { kind: "error", message } });
        }
      }
    })();
    return () => request.abort();
  }, [preview]);

  if (!preview) return null;
  // A new loop or source can never use an earlier result, even before effect cleanup.
  return checked?.preview === preview ? checked.check : { kind: "checking" };
}
