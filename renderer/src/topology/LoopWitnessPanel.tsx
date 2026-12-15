import { useEffect, useRef, useState } from "react";
import type { ScientificSourceGeneration } from "@math3d/core";
import { LOOP_CONTRACTION_MAX_OCCURRENCES } from "./core/loopContraction";
import { formatLoopWitnessPermutation, LOOP_WITNESS_MAX_GENERATORS } from "./core/loopWitness";
import type { BrokenQuotientWalk } from "./core/orderedQuotientWalk";
import { liftOrientationLoop, orientationDoubleCoverUnavailableReason } from "./orientationDoubleCover";
import { isTopologyPreviewOutput, type TopologyPreviewOutput } from "./previewOperation";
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
type LoopCheck = "loop-witness" | "loop-contraction";
type RunStage = { kind: "pending" } | { kind: "checked"; output: Extract<TopologyPreviewOutput, { kind: LoopCheck }> } |
  { kind: "failed"; message: string };
type CurrentRun = Pick<Props, "trace" | "preview"> & RunStage;

const WalkGapStatus = ({ gap }: { gap: BrokenQuotientWalk }) => <div role="status">
  <strong>{gap.closing ? "Closing gap" : "Broken join"} {gap.after} → {gap.before}.</strong>{" "}
  Occurrence {gap.after} ends at {gap.end}. Occurrence {gap.before} starts at {gap.start}.
</div>;

const sectionStyle = { display: "grid", gap: 6, borderTop: "1px solid #bfdbfe", paddingTop: 8 };

type LiftProps = Pick<Props, "diagram" | "preview" | "trace">;
type LiftCheck = LiftProps & { result: ReturnType<typeof liftOrientationLoop> };

const OrientationLoopLiftPanel = ({ diagram, preview, trace }: LiftProps) => {
  const [checked, setChecked] = useState<LiftCheck>();
  const { topologyObject, surfaceClassification } = preview;
  if (surfaceClassification.value?.orientability?.orientable !== false) return null;
  const reason = orientationDoubleCoverUnavailableReason(topologyObject, surfaceClassification);
  const result = checked?.trace === trace && checked.preview === preview && checked.diagram === diagram ? checked.result : undefined;
  const check = () => {
    try {
      const ordered = projectSourceEdgeOccurrences(diagram, preview, trace);
      setChecked({ diagram, preview, trace, result: liftOrientationLoop(topologyObject, surfaceClassification, ordered) });
    } catch (error) {
      setChecked({ diagram, preview, trace, result: { kind: "unavailable", reason: error instanceof Error ? error.message : String(error) } });
    }
  };

  return <section aria-label="Orientation loop lift" style={sectionStyle}>
    <button type="button" disabled={!trace.length || !!reason} style={{ justifySelf: "start" }}
      onClick={check}>Lift loop to orientation cover</button>
    {reason && <div>{reason}</div>}
    {result?.kind === "broken-walk" && <WalkGapStatus gap={result} />}
    {result?.kind === "unavailable" && <div role="alert">{result.reason}</div>}
    {result?.kind === "lifted" && <>
      <div role="status">
        <strong>{result.start === result.end ? "Preserves orientation." : "Reverses orientation."}</strong>{" "}
        Start lift {result.start} · End lift {result.end}
      </div>
      <details>
        <summary>Inspect signed lifted edges</summary>
        <ol aria-label="Signed lifted edges" style={{ paddingInlineStart: 20, marginBlock: 4 }}>
          {result.steps.map(({ edgeId, baseEdgeId, direction, start, end }, index) => (
            <li key={index}>{start} → {end} along <strong>{edgeId}{direction === -1 ? "⁻¹" : ""}</strong> over {baseEdgeId}</li>
          ))}
        </ol>
      </details>
    </>}
  </section>;
};

export const LoopWitnessPanel = ({ diagram, preview, source, trace, onInspectCell }: Props) => {
  const [runs, setRuns] = useState<Partial<Record<LoopCheck, CurrentRun>>>({});
  const active = useRef<ReturnType<typeof startTopologyPreviewJob> | null>(null);
  const latestSource = useRef(source);
  latestSource.current = source;
  useEffect(() => () => {
    const job = active.current;
    active.current = null;
    job?.cancel();
  }, [trace, preview]);

  const exact = preview.fundamentalGroup;
  const presentation = exact.status === "exact" ? exact.value : undefined;
  const witnessAvailable = !!presentation && presentation.generators.length <= LOOP_WITNESS_MAX_GENERATORS;
  const contractionAvailable = preview.cellularBoundaryOperators.status === "exact" && trace.length <= LOOP_CONTRACTION_MAX_OCCURRENCES;
  const canonical = preview.topologyObject.canonical;
  const current = (kind: LoopCheck) => {
    const run = runs[kind];
    return run?.trace === trace && run.preview === preview ? run : null;
  };
  const witness = current("loop-witness");
  const contraction = current("loop-contraction");
  const busy = witness?.kind === "pending" || contraction?.kind === "pending";
  const result = witness?.kind === "checked" && witness.output.kind === "loop-witness" ? witness.output.result : undefined;
  const proof = contraction?.kind === "checked" && contraction.output.kind === "loop-contraction" ? contraction.output.result : undefined;
  const check = async (kind: LoopCheck) => {
    if (!trace.length || active.current || (kind === "loop-witness" ? !witnessAvailable : !contractionAvailable)) return;
    const setRun = (stage: RunStage) => setRuns((previous) => ({ ...previous, [kind]: { trace, preview, ...stage } }));
    let job: ReturnType<typeof startTopologyPreviewJob>;
    try {
      const walk = {
        edges: canonical.edges.map(({ id, endpoints }) => ({ id, endpoints })),
        trace: projectSourceEdgeOccurrences(diagram, preview, trace),
      };
      if (kind === "loop-witness" && presentation) {
        const { generators, spanningTreeEdgeIds, relators } = presentation;
        job = startTopologyPreviewJob({
          kind,
          input: { ...walk, presentation: { generators, spanningTreeEdgeIds, relators: relators.map(({ canonicalFaceId, freelyReduced }) => ({ canonicalFaceId, freelyReduced })) } },
        }, source, () => latestSource.current);
      } else {
        job = startTopologyPreviewJob({
          kind: "loop-contraction", input: { ...walk, faces: canonical.faces.map(({ id, attachment }) => ({ id, attachment })) },
        }, source, () => latestSource.current);
      }
    } catch (reason) {
      setRun({ kind: "failed", message: reason instanceof Error ? reason.message : String(reason) });
      return;
    }

    active.current = job;
    setRun({ kind: "pending" });
    const outcome = await job.outcome;
    if (active.current !== job) return;
    active.current = null;
    const output: unknown = outcome.ok ? outcome.output : null;
    setRun(isTopologyPreviewOutput(output) && output.kind === kind
      ? { kind: "checked", output }
      : { kind: "failed", message: outcome.ok ? "The loop search returned an invalid result." : outcome.message });
  };

  const edgeNames = new Map(canonical.edges.map(({ id, name }) => [id, name || id]));
  const formatWalk = (walk: readonly HalfEdge[]) =>
    walk.map(({ edgeId, direction }) => (edgeNames.get(edgeId) ?? edgeId) + (direction === -1 ? "⁻¹" : "")).join(" ") || "∅";
  return <>
    <OrientationLoopLiftPanel diagram={diagram} preview={preview} trace={trace} />
    {presentation && <section aria-label="Noncontractibility witness" style={sectionStyle}>
    <button type="button" disabled={!trace.length || !witnessAvailable || busy}
      style={{ justifySelf: "start" }} onClick={() => void check("loop-witness")}>Find noncontractibility witness</button>
    {!witnessAvailable && <div>The S₃ search supports up to {LOOP_WITNESS_MAX_GENERATORS} presentation generators.</div>}
    {witness?.kind === "pending" && <div role="status">Searching permutations on three points…</div>}
    {witness?.kind === "failed" && <div role="alert">{witness.message}</div>}
    {result?.kind === "broken-walk" && <WalkGapStatus gap={result} />}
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
    </section>}
    {preview.cellularBoundaryOperators.status === "exact" && <section aria-label="Loop contraction" style={sectionStyle}>
      <button type="button" disabled={!trace.length || !contractionAvailable || busy}
        style={{ justifySelf: "start" }} onClick={() => void check("loop-contraction")}>Find contraction</button>
      {trace.length > LOOP_CONTRACTION_MAX_OCCURRENCES && <div>Trace up to {LOOP_CONTRACTION_MAX_OCCURRENCES} edge occurrences for this search.</div>}
      {contraction?.kind === "pending" && <div role="status">Searching length-decreasing moves…</div>}
      {contraction?.kind === "failed" && <div role="alert">{contraction.message}</div>}
      {proof?.kind === "broken-walk" && <WalkGapStatus gap={proof} />}
      {proof?.kind === "inconclusive" && <div role="status">
        {proof.limited ? "The search reached its budget." : "No length-decreasing contraction found."} The result is inconclusive.
      </div>}
      {proof?.kind === "contraction" && <>
        <div role="status"><strong>The loop contracts.</strong> Verified {proof.steps.length} signed moves.</div>
        <ol aria-label="Verified contraction moves" style={{ paddingInlineStart: 20, marginBlock: 4 }}>
          {proof.steps.map((step, index) => <li key={index} style={{ marginBlock: 4, overflowWrap: "anywhere" }}>
            <code>{formatWalk(step.before)} → {formatWalk(step.after)}</code>{" "}
            {step.kind === "face"
              ? <button type="button" onClick={() => onInspectCell(2, step.faceId)}>Inspect face {step.faceId}</button>
              : <button type="button" onClick={() => onInspectCell(1, step.before[step.at]!.edgeId)}>Inspect backtrack edge</button>}
          </li>)}
        </ol>
      </>}
    </section>}
  </>;
};
