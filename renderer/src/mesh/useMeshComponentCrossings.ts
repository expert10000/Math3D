import { useCallback, useLayoutEffect, useRef, useState } from "react";
import type { MeshDocument } from "@math3d/core";
import type { MeshFaceComponent } from "./meshFaceComponents";
import type { MeshComponentCrossings, MeshCrossingPair } from "./meshComponentCrossings";
import { findMeshComponentCrossings } from "./meshComponentCrossingsWorkerClient";
import type { SurfaceMeshData } from "./surfaceMesh";
import type { MeshComponentInspectionResult } from "./useMeshComponentInspection";

type Side = "first" | "second";
type Selection = {
  source: MeshComponentInspectionResult;
  first?: MeshFaceComponent;
  second?: MeshFaceComponent;
};

export function useMeshComponentCrossings(
  source: MeshComponentInspectionResult | null,
  isCurrent: (mesh: SurfaceMeshData, document: MeshDocument) => unknown,
  focus: (mesh: SurfaceMeshData, pair: MeshCrossingPair) => void,
) {
  const [selection, setSelection] = useState<Selection | null>(null);
  const [result, setResult] = useState<{ selection: Selection; crossings: MeshComponentCrossings } | null>(null);
  const [highlight, setHighlight] = useState<{ selection: Selection; pair: MeshCrossingPair } | null>(null);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const job = useRef<AbortController | null>(null);
  const current = selection?.source === source ? selection : null;
  const crossings = current && result?.selection === current ? result.crossings : null;
  const activeHighlight = current && highlight?.selection === current ? highlight.pair : null;

  const cancel = useCallback(() => {
    job.current?.abort();
    job.current = null;
    setRunning(false);
  }, []);
  const clearHighlight = useCallback(() => setHighlight(null), []);
  useLayoutEffect(() => {
    setSelection(null);
    setResult(null);
    setHighlight(null);
    setRunning(false);
    setError(null);
    return () => {
      job.current?.abort();
      job.current = null;
    };
  }, [source]);

  const choose = useCallback((side: Side, component: MeshFaceComponent) => {
    if (!source || !source.groups.components.includes(component) || !isCurrent(source.mesh, source.document)) return;
    if (component === current?.[side === "first" ? "second" : "first"] || component === current?.[side]) return;
    cancel();
    setSelection({ ...current, source, [side]: component });
    setResult(null);
    setHighlight(null);
    setError(null);
  }, [source, current, cancel, isCurrent]);

  const run = useCallback(async () => {
    if (!current?.first || !current.second || job.current) return;
    const { mesh, document, groups } = current.source;
    if (!mesh.indices || !isCurrent(mesh, document)) return;
    const faces = ({ offset, faceCount }: MeshFaceComponent) => groups.faces.subarray(offset, offset + faceCount);
    const request = new AbortController();
    job.current = request;
    setRunning(true);
    setResult(null);
    setHighlight(null);
    setError(null);
    try {
      const crossings = await findMeshComponentCrossings(mesh.positions, mesh.indices, faces(current.first), faces(current.second), request.signal);
      if (job.current === request && isCurrent(mesh, document)) setResult({ selection: current, crossings });
    } catch (error) {
      if (job.current === request) setError((error as Error).message);
    } finally {
      if (job.current === request) {
        job.current = null;
        setRunning(false);
      }
    }
  }, [current, isCurrent]);

  const inspect = useCallback((pair: MeshCrossingPair) => {
    if (!current || !crossings?.examples.includes(pair)) return;
    const { mesh, document } = current.source;
    if (!isCurrent(mesh, document)) return;
    setHighlight({ selection: current, pair });
    focus(mesh, pair);
  }, [current, crossings, isCurrent, focus]);

  return { current, crossings, activeHighlight, running, error, choose, run, cancel, inspect, clearHighlight };
}
