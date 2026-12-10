import { useCallback, useEffect, useRef, useState } from "react";
import { matchesScientificSourceGeneration, type ScientificSourceGeneration } from "@math3d/core";
import { createInProcessScientificJobService } from "@math3d/kernel";
import type { TopologyGeometryAdapterInput, TopologyMeshAdapterInput } from "./adapters";
import type { TopologyMeshSnapshotHandoff } from "./meshSnapshotHandoff";
import { createTopologySnapshotJobAdapter, createTopologySnapshotJobRequest } from "./snapshotAnalysisJob";
import { isTopologySnapshotOutput, prepareTopologySnapshotPayload, topologySnapshotSource,
  type TopologySnapshotInput, type TopologySnapshotOutput } from "./snapshotAnalysisOperation";

type Options = {
  mesh?: TopologyMeshAdapterInput | null;
  geometry?: TopologyGeometryAdapterInput | null;
  handoff?: TopologyMeshSnapshotHandoff | null;
  onHandoff?: (handoff: TopologyMeshSnapshotHandoff) => void;
};
export const useTopologySnapshotAnalysis = (options: Options) => {
  const latest = useRef(options); latest.current = options;
  const alive = useRef(true);
  const sequence = useRef(0);
  const active = useRef<{ jobId: string; cancel: () => void } | null>(null);
  const restored = useRef<string | null>(null);
  const [result, setResult] = useState<(TopologySnapshotOutput & { source: "Mesh" | "Geometry" }) | null>(null);
  const [busy, setBusy] = useState<"Mesh" | "Geometry" | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const run = useCallback(async (input: TopologySnapshotInput) => {
    active.current?.cancel(); active.current = null;
    const source = input.kind === "Geometry" ? "Geometry" : "Mesh";
    setNotice(null); setResult(null); setBusy(source);
    try {
      const prepared = prepareTopologySnapshotPayload(input);
      if (!("payload" in prepared)) { setResult({ source, ...prepared }); setBusy(null); return; }
      const expected = topologySnapshotSource(input);
      const currentSource = (): ScientificSourceGeneration | null => {
        const value = latest.current;
        const current: TopologySnapshotInput | null = input.kind === "Mesh"
          ? value.mesh ? { kind: "Mesh", input: value.mesh } : null
          : input.kind === "Geometry" ? value.geometry ? { kind: "Geometry", input: value.geometry } : null
            : value.handoff ? { kind: "Captured", handoff: value.handoff } : null;
        return current ? topologySnapshotSource(current) : null;
      };
      const jobId = `topology-snapshot-${Date.now()}-${++sequence.current}`;
      const service = createInProcessScientificJobService({ adapters: [createTopologySnapshotJobAdapter()], resolveSource: currentSource });
      active.current = { jobId, cancel: () => { service.cancel(jobId); } };
      const outcome = await service.submit(createTopologySnapshotJobRequest(jobId, expected, prepared.payload));
      if (!alive.current || active.current?.jobId !== jobId) return;
      active.current = null; setBusy(null);
      if (!outcome.ok) {
        setNotice(outcome.code === "cancelled" ? "Snapshot analysis cancelled."
          : outcome.code === "stale-source" || outcome.code === "source-unavailable" ? "The source changed; snapshot analysis was discarded. Analyze the current source again."
            : outcome.code === "deadline-exceeded" ? "Snapshot analysis timed out. Try a smaller snapshot."
              : `Snapshot analysis failed: ${outcome.message}`);
        return;
      }
      const current = currentSource();
      const output: unknown = outcome.output;
      if (!current || !matchesScientificSourceGeneration(current, expected) || !isTopologySnapshotOutput(output)) {
        setNotice("The source changed; the snapshot analysis was discarded."); return;
      }
      setResult({ source, ...output });
      if (input.kind === "Mesh" && output.meshHandoff) latest.current.onHandoff?.(output.meshHandoff);
    } catch (error) {
      if (alive.current) { active.current = null; setBusy(null); setNotice(error instanceof Error ? error.message : String(error)); }
    }
  }, []);
  useEffect(() => {
    alive.current = true;
    return () => { alive.current = false; active.current?.cancel(); active.current = null; restored.current = null; };
  }, []);
  useEffect(() => {
    if (!options.handoff || restored.current === options.handoff.handoffId || active.current || result) return;
    restored.current = options.handoff.handoffId;
    void run({ kind: "Captured", handoff: options.handoff });
  }, [options.handoff, result, run]);
  return {
    result, busy, notice,
    runMesh: () => { if (latest.current.mesh) void run({ kind: "Mesh", input: latest.current.mesh }); },
    runGeometry: () => { if (latest.current.geometry) void run({ kind: "Geometry", input: latest.current.geometry }); },
    cancel: () => active.current?.cancel(),
  };
};
