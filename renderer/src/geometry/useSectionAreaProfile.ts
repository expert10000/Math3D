import { useEffect, useMemo, useRef, useState } from "react";
import {
  sectionAreaProfileMeshError,
  type SectionAreaProfileFrame,
  type SectionAreaProfileRequest,
  type SectionAreaProfileResult,
} from "./sectionAreaProfile";

const TIMEOUT_MS = 15_000;

type ProfileState = { source: SectionAreaProfileRequest; result: SectionAreaProfileResult | null };
type ProfileJob = { source: SectionAreaProfileRequest; worker: Worker; timer: ReturnType<typeof setTimeout> };

function stopProfile(job: ProfileJob) {
  clearTimeout(job.timer);
  job.worker.terminate();
}

export function useSectionAreaProfile(
  mesh: SectionAreaProfileRequest["mesh"] | null,
  frame: SectionAreaProfileFrame | null,
  revision: number,
) {
  // Moving the cut produces a new preview object with the same frame.
  const cx = frame?.center.x, cy = frame?.center.y, cz = frame?.center.z;
  const nx = frame?.normal.x, ny = frame?.normal.y, nz = frame?.normal.z;
  const tolerance = frame?.tolerance;
  const source = useMemo(() => mesh && cx !== undefined && cy !== undefined && cz !== undefined &&
    nx !== undefined && ny !== undefined && nz !== undefined && tolerance !== undefined
    ? { mesh: { positions: mesh.positions, indices: mesh.indices }, center: { x: cx, y: cy, z: cz },
        normal: { x: nx, y: ny, z: nz }, tolerance, revision }
    : null, [mesh, cx, cy, cz, nx, ny, nz, tolerance, revision]);
  const [state, setState] = useState<ProfileState | null>(null);
  const current = state && state.source === source ? state : null;
  const active = useRef<ProfileJob | null>(null);

  useEffect(() => () => {
    if (active.current?.source === source) {
      stopProfile(active.current);
      active.current = null;
    }
  }, [source]);

  const boundsError = mesh && sectionAreaProfileMeshError(mesh);
  const blockedReason = boundsError || (mesh && !source ? "Enter a nonzero section plane normal." : null);

  const run = () => {
    if (!source || blockedReason || active.current?.source === source) return;
    if (active.current) {
      stopProfile(active.current);
      active.current = null;
    }
    let worker: Worker;
    try {
      worker = new Worker(new URL("../workers/sectionAreaProfileWorker.ts", import.meta.url), { type: "module" });
    } catch {
      setState({ source, result: { reason: "Could not start the area profile worker." } });
      return;
    }
    const finish = (result: SectionAreaProfileResult) => {
      const job = active.current;
      if (job?.worker !== worker) return;
      stopProfile(job);
      active.current = null;
      setState({ source, result });
    };

    active.current = { source, worker, timer: setTimeout(() => finish({
      reason: "The area profile exceeded its time limit. Try a coarser mesh.",
    }), TIMEOUT_MS) };
    setState({ source, result: null });
    worker.onmessage = ({ data }: MessageEvent<SectionAreaProfileResult>) => finish(data);
    worker.onerror = () => finish({ reason: "The area profile worker failed." });
    worker.onmessageerror = () => finish({ reason: "Could not read the area profile result." });
    try {
      // Keep the live mesh buffers available to the viewer.
      worker.postMessage(source);
    } catch {
      finish({ reason: "Could not send this mesh to the area profile worker." });
    }
  };

  return { run, pending: current !== null && current.result === null, result: current?.result ?? null, blockedReason };
}
