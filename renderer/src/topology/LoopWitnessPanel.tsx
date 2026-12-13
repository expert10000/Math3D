import { useEffect, useRef, useState } from "react";
import type { ScientificSourceGeneration } from "@math3d/core";
import { formatLoopWitnessPermutation, LOOP_WITNESS_MAX_GENERATORS, type LoopWitnessResult } from "./core/loopWitness";
import { isTopologyPreviewOutput } from "./previewOperation";
import { projectSourceEdgeOccurrences } from "./projectSourceOneChain";
import type { FundamentalDiagram, FundamentalDiagramBoundaryHalfEdge as HalfEdge, QuotientBuildResult } from "./types";
import { startTopologyPreviewJob } from "./useTopologyPreview";

type Props = {
  diagram: FundamentalDiagram;
  preview: QuotientBuildResult;
  source: ScientificSourceGeneration;
  trace: readonly HalfEdge[];
  onInspectCell: (dimension: 0 | 1 | 2, id: string) => void;
};
type CurrentRun = Pick<Props, "trace" | "preview"> & (
  { kind: "pending" } | { kind: "checked"; result: LoopWitnessResult } | { kind: "failed"; message: string }
);

export const LoopWitnessPanel = ({ diagram, preview, source, trace, onInspectCell }: Props) => {
  const [run, setRun] = useState<CurrentRun | null>(null);
  const active = useRef<ReturnType<typeof startTopologyPreviewJob> | null>(null);
  const latestSource = useRef(source);
  latestSource.current = source;
  useEffect(() => () => {
    const job = active.current;
    active.current = null;
    job?.cancel();
  }, [trace, preview]);

  const exact = preview.fundamentalGroup;
  if (exact.status !== "exact" || !exact.value) return null;
  const { generators, relators, spanningTreeEdgeIds } = exact.value;
  const available = generators.length <= LOOP_WITNESS_MAX_GENERATORS;
  const current = run?.trace === trace && run.preview === preview ? run : null;
  const result = current?.kind === "checked" ? current.result : undefined;
  const check = async () => {
    if (!available || !trace.length || active.current) return;
    const context = { trace, preview };
    let job: ReturnType<typeof startTopologyPreviewJob>;
    try {
      job = startTopologyPreviewJob({
        kind: "loop-witness",
        input: {
          edges: preview.topologyObject.canonical.edges.map(({ id, endpoints }) => ({ id, endpoints })),
          trace: projectSourceEdgeOccurrences(diagram, preview, trace),
          presentation: { generators, spanningTreeEdgeIds, relators: relators.map(({ canonicalFaceId, freelyReduced }) => ({ canonicalFaceId, freelyReduced })) },
        },
      }, source, () => latestSource.current);
    } catch (reason) {
      setRun({ ...context, kind: "failed", message: reason instanceof Error ? reason.message : String(reason) });
      return;
    }

    active.current = job;
    setRun({ ...context, kind: "pending" });
    const outcome = await job.outcome;
    if (active.current !== job) return;
    active.current = null;
    const output: unknown = outcome.ok ? outcome.output : null;
    setRun(isTopologyPreviewOutput(output) && output.kind === "loop-witness"
      ? { ...context, kind: "checked", result: output.result }
      : { ...context, kind: "failed", message: outcome.ok ? "The witness search returned an invalid result." : outcome.message });
  };

  return <section aria-label="Noncontractibility witness" style={{ display: "grid", gap: 6, borderTop: "1px solid #bfdbfe", paddingTop: 8 }}>
    <button type="button" disabled={!trace.length || !available || current?.kind === "pending"}
      style={{ justifySelf: "start" }} onClick={() => void check()}>Find noncontractibility witness</button>
    {!available && <div>The S₃ search supports up to {LOOP_WITNESS_MAX_GENERATORS} presentation generators.</div>}
    {current?.kind === "pending" && <div role="status">Searching permutations on three points…</div>}
    {current?.kind === "failed" && <div role="alert">{current.message}</div>}
    {result?.kind === "broken-walk" && <div role="status">
      <strong>{result.closing ? "Closing gap" : "Broken join"} {result.after} → {result.before}.</strong>{" "}
      Occurrence {result.after} ends at {result.end}. Occurrence {result.before} starts at {result.start}.
    </div>}
    {result && result.kind !== "broken-walk" && <div style={{ overflowWrap: "anywhere" }}>Loop word {result.word}</div>}
    {result?.kind === "inconclusive" && <div role="status">
      No S₃ witness found after {result.assignments} assignments. The result is inconclusive.
    </div>}
    {result?.kind === "witness" && <>
      <div role="status">
        <strong>The loop cannot contract.</strong> Its image in S₃ is {formatLoopWitnessPermutation(result.loopImage)}.
      </div>
      <ul aria-label="Generator images" style={{ paddingInlineStart: 20, marginBlock: 4 }}>
        {result.generatorImages.map(({ symbol, edgeId, image }) => (
          <li key={edgeId}><button type="button" onClick={() => onInspectCell(1, edgeId)}>{symbol} · {edgeId}</button>{" "}
            maps to {formatLoopWitnessPermutation(image)}</li>
        ))}
      </ul>
      {result.verifiedFaces.length ? <details>
        <summary>{result.verifiedFaces.length === 1
          ? "The face relator maps to the identity"
          : `All ${result.verifiedFaces.length} face relators map to the identity`}</summary>
        <ul style={{ paddingInlineStart: 20 }}>
          {result.verifiedFaces.map((face) => <li key={face}>
            <button type="button" onClick={() => onInspectCell(2, face)}>{face}</button> maps to the identity
          </li>)}
        </ul>
      </details> : <div>The presentation has no face relators.</div>}
    </>}
  </section>;
};
