import { useEffect, useState } from "react";
import type { MeshCapIntersectionCheck } from "./meshComponentCrossings";
import { findMeshCapIntersections } from "./meshComponentCrossingsWorkerClient";
import { planarCapCrossingRequest, type PlanarBoundaryCap } from "./planarBoundaryCap";
import type { SurfaceMeshData } from "./surfaceMesh";

type CapPreview = { mesh: SurfaceMeshData; cap: PlanarBoundaryCap };
export type PlanarCapCrossingCheck =
  | { kind: "checking" }
  | { kind: "error"; message: string }
  | { kind: "result"; result: MeshCapIntersectionCheck };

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
        const result = await findMeshCapIntersections(planarCapCrossingRequest(preview.mesh, preview.cap), request.signal);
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
