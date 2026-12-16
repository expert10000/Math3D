import { useCallback, useLayoutEffect, useRef, useState } from "react";
import { MESH_SELF_CROSSING_METHOD, type MeshDocument, type MeshSelfCrossingEvidence } from "@math3d/core";
import type { MeshFaceComponent } from "./meshFaceComponents";
import type { MeshComponentCrossings, MeshComponentIntersectionResult, MeshFacePair } from "./meshComponentCrossings";
import { findMeshComponentCrossings, findMeshComponentSelfIntersections } from "./meshComponentCrossingsWorkerClient";
import type { SurfaceMeshData } from "./surfaceMesh";
import type { MeshComponentInspectionResult } from "./useMeshComponentInspection";

type Side = "first" | "second";
type Selection = {
  source: MeshComponentInspectionResult;
  first?: MeshFaceComponent;
  second?: MeshFaceComponent;
};
type CheckTarget =
  | { kind: "between"; pair: Selection }
  | { kind: "self"; source: MeshComponentInspectionResult; component: MeshFaceComponent; checkCoplanarOverlaps?: true };
type CheckStatus = { target: CheckTarget } & (
  | { phase: "running" }
  | { phase: "done"; crossings: MeshComponentIntersectionResult }
  | { phase: "error"; message: string }
);

export function useMeshComponentCrossings(
  source: MeshComponentInspectionResult | null,
  selected: MeshFaceComponent | undefined,
  isCurrent: (mesh: SurfaceMeshData, document: MeshDocument) => unknown,
  focus: (mesh: SurfaceMeshData, pair: MeshFacePair) => void,
) {
  const [selection, setSelection] = useState<Selection | null>(null);
  const [status, setStatus] = useState<CheckStatus | null>(null);
  const [included, setIncluded] = useState<{
    source: MeshComponentInspectionResult;
    crossings: MeshComponentCrossings;
    evidence: MeshSelfCrossingEvidence;
  } | null>(null);
  const [highlight, setHighlight] = useState<{ target: CheckTarget; pair: MeshFacePair } | null>(null);
  const job = useRef<{ target: CheckTarget; controller: AbortController } | null>(null);
  const current = selection?.source === source ? selection : null;
  const target = status?.target;
  const active = target && (target.kind === "between"
    ? target.pair === current : target.source === source && target.component === selected) ? status : null;
  const activeHighlight = active && highlight?.target === active.target ? highlight.pair : null;

  const abortJob = useCallback(() => {
    job.current?.controller.abort();
    job.current = null;
  }, []);
  const cancel = useCallback(() => {
    abortJob();
    setStatus(null);
    setHighlight(null);
  }, [abortJob]);
  const clearHighlight = useCallback(() => setHighlight(null), []);
  useLayoutEffect(() => {
    setSelection(null);
    setIncluded(null);
    cancel();
    return abortJob;
  }, [source, cancel, abortJob]);
  useLayoutEffect(() => {
    if (job.current?.target.kind === "self" && job.current.target.component !== selected) abortJob();
    setStatus(current => current?.target.kind === "self" && current.target.component !== selected ? null : current);
    setHighlight(current => current?.target.kind === "self" && current.target.component !== selected ? null : current);
  }, [selected, abortJob]);

  const choose = useCallback((side: Side, component: MeshFaceComponent) => {
    if (!source || !source.groups.components.includes(component) || !isCurrent(source.mesh, source.document)) return;
    if (component === current?.[side === "first" ? "second" : "first"] || component === current?.[side]) return;
    cancel();
    setSelection({ ...current, source, [side]: component });
  }, [source, current, cancel, isCurrent]);

  const start = useCallback(async (target: CheckTarget, first: MeshFaceComponent, second?: MeshFaceComponent) => {
    if (job.current) return;
    const { mesh, document, groups } = target.kind === "self" ? target.source : target.pair.source;
    if (!mesh.indices || !isCurrent(mesh, document)) return;
    const faces = ({ offset, faceCount }: MeshFaceComponent) => groups.faces.subarray(offset, offset + faceCount);
    const request = { target, controller: new AbortController() };
    job.current = request;
    setStatus({ target, phase: "running" });
    setHighlight(null);
    const { signal } = request.controller;
    try {
      const crossings = second
        ? await findMeshComponentCrossings(mesh.positions, mesh.indices, faces(first), faces(second), signal)
        : await findMeshComponentSelfIntersections(mesh.positions, mesh.indices, faces(first), signal,
          target.kind === "self" ? target.checkCoplanarOverlaps : undefined);
      if (job.current === request) setStatus(isCurrent(mesh, document) ? { target, phase: "done", crossings } : null);
    } catch (error) {
      if (job.current === request) setStatus({ target, phase: "error", message: (error as Error).message });
    } finally {
      if (job.current === request) job.current = null;
    }
  }, [isCurrent]);
  const run = useCallback(() => {
    if (current?.first && current.second) void start({ kind: "between", pair: current }, current.first, current.second);
  }, [current, start]);
  const runSelf = useCallback((checkCoplanarOverlaps?: true) => {
    if (!source || !selected || selected.faceCount < 2 || !source.groups.components.includes(selected)) return;
    void start({ kind: "self", source, component: selected, checkCoplanarOverlaps }, selected);
  }, [source, selected, start]);

  const inspect = useCallback((pair: MeshFacePair) => {
    if (active?.phase !== "done" || !active.crossings.examples.some(example => example === pair)) return;
    const { target } = active;
    const { mesh, document } = target.kind === "self" ? target.source : target.pair.source;
    if (!isCurrent(mesh, document)) return;
    setHighlight({ target, pair });
    focus(mesh, pair);
  }, [active, isCurrent, focus]);

  const includeSelfCrossings = useCallback(() => {
    if (active?.phase !== "done" || active.target.kind !== "self" || "kind" in active.crossings) return;
    const { source, component } = active.target;
    const { mesh, document } = source;
    if (!isCurrent(mesh, document)) return;
    const { id, revision, structuralHash } = document.identity;
    const { count, examples, checkedPairs, resolvedPairs, totalPairs, complete } = active.crossings;
    if (resolvedPairs === undefined) return;
    setIncluded({ source, crossings: active.crossings, evidence: {
      method: MESH_SELF_CROSSING_METHOD,
      source: { id, revision, structuralHash, resourceChecksum: document.source.resource.checksum },
      component: { firstFace: component.firstFace, faceCount: component.faceCount },
      count, examples, checkedPairs, resolvedPairs, totalPairs, complete,
    } });
  }, [active, isCurrent]);

  return {
    current, activeHighlight, choose, run, runSelf, cancel, inspect, clearHighlight, includeSelfCrossings,
    selfCrossingEvidence: included?.source === source ? included.evidence : undefined,
    selfCrossingsIncluded: included !== null && active?.phase === "done" && included.crossings === active.crossings,
    self: active?.target.kind === "self",
    crossings: active?.phase === "done" ? active.crossings : null,
    running: active?.phase === "running",
    error: active?.phase === "error" ? active.message : null,
  };
}
