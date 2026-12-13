import { useCallback, useLayoutEffect, useRef, useState } from "react";
import type { MeshDocument } from "@math3d/core";
import { copyMeshFaceComponent, type MeshFaceComponent } from "./meshFaceComponents";
import { findMeshFaceComponents, type MeshFaceComponentInspection } from "./meshFaceComponentWorkerClient";
import type { SurfaceMeshData } from "./surfaceMesh";

type Source = { mesh: SurfaceMeshData; document: MeshDocument };
export type MeshComponentInspectionResult = Source & MeshFaceComponentInspection;
type Selection = Source & {
  component: MeshFaceComponent;
  faces: Uint32Array;
  volume: MeshFaceComponentInspection["volumes"][number];
  copy: SurfaceMeshData;
};

export function useMeshComponentInspection(
  mesh: SurfaceMeshData | null,
  document: MeshDocument | null,
  isCurrent: (mesh: SurfaceMeshData, document: MeshDocument) => unknown,
  focus: (mesh: SurfaceMeshData) => void,
) {
  const [result, setResult] = useState<MeshComponentInspectionResult | null>(null);
  const [selection, setSelection] = useState<Selection | null>(null);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const job = useRef<AbortController | null>(null);
  const current = result?.mesh === mesh && result?.document === document ? result : null;
  const selected = selection?.mesh === mesh && selection?.document === document ? selection : null;

  const cancel = useCallback(() => {
    job.current?.abort();
    job.current = null;
    setRunning(false);
  }, []);
  useLayoutEffect(() => {
    setResult(null);
    setSelection(null);
    setError(null);
    setRunning(false);
    return () => {
      job.current?.abort();
      job.current = null;
    };
  }, [mesh, document]);

  const selectFrom = useCallback((source: MeshComponentInspectionResult, component: MeshFaceComponent) => {
    if (!isCurrent(source.mesh, source.document)) return;
    const { offset, faceCount, firstFace } = component;
    const faces = source.groups.faces.subarray(offset, offset + faceCount);
    const volume = source.volumes[source.groups.components.indexOf(component)];
    const suffix = ` · Component f${firstFace}`;
    const label = source.mesh.label.slice(0, 160 - suffix.length) + suffix;
    const copy = copyMeshFaceComponent(source.mesh, faces, label);
    setSelection({ mesh: source.mesh, document: source.document, component, faces, volume, copy });
    focus(copy);
  }, [focus, isCurrent]);

  const select = useCallback((component: MeshFaceComponent | null) => {
    setSelection(null);
    setError(null);
    if (!component || !current?.groups.components.includes(component)) return;
    try {
      selectFrom(current, component);
    } catch (error) {
      setError((error as Error).message);
    }
  }, [current, selectFrom]);

  const find = useCallback(async (focusLargest = false) => {
    if (!mesh?.indices?.length || !document || job.current || !isCurrent(mesh, document)) return;
    setError(null);
    try {
      if (current) {
        if (focusLargest) selectFrom(current, current.groups.components[0]);
        return;
      }
      const request = new AbortController();
      job.current = request;
      setRunning(true);
      try {
        const inspection = await findMeshFaceComponents(mesh.indices, mesh.positions, request.signal);
        if (job.current !== request || !isCurrent(mesh, document)) return;
        const next = { mesh, document, ...inspection };
        setResult(next);
        if (focusLargest) selectFrom(next, inspection.groups.components[0]);
      } catch (error) {
        if (job.current === request) setError((error as Error).message);
      } finally {
        if (job.current === request) {
          job.current = null;
          setRunning(false);
        }
      }
    } catch (error) {
      setError((error as Error).message);
    }
  }, [mesh, document, current, isCurrent, selectFrom]);

  return { current, selected, running, error, find, select, cancel };
}
