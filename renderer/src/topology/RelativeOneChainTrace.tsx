import { useEffect, useRef, useState } from "react";
import type { ScientificSourceGeneration } from "@math3d/core";
import { OneChainEvidence } from "./OneChainEvidence";
import type { IntegralOneChainCheck } from "./core/integralOneChain";
import {
  getCertifiedBoundaryComponents, type BoundaryComponentSelection, type BoundaryRelativeOneChain,
} from "./core/surfaceBoundaryHomology";
import { isTopologyPreviewOutput } from "./previewOperation";
import { projectSourceOneChain } from "./projectSourceOneChain";
import type { FundamentalDiagram, FundamentalDiagramBoundaryHalfEdge as HalfEdge, QuotientBuildResult } from "./types";
import { startTopologyPreviewJob } from "./useTopologyPreview";

type Props = {
  diagram: FundamentalDiagram;
  preview: QuotientBuildResult;
  source: ScientificSourceGeneration;
  trace: readonly HalfEdge[];
  cellLabel: (dimension: 0 | 1 | 2, id: string) => string;
  onInspectCell: (dimension: 0 | 1 | 2, id: string) => void;
};
type TraceIdentity = Pick<Props, "trace" | "preview"> & { selection: BoundaryComponentSelection };
type CheckedTrace = TraceIdentity & (
  { kind: "pending" } | { kind: "checked"; value: BoundaryRelativeOneChain } | { kind: "failed"; message: string }
);

const verdictFor = (evidence: IntegralOneChainCheck) => {
  if (evidence.kind === "not-cycle") return "The trace has a nonzero vertex boundary outside the selected components.";
  if (evidence.kind === "infinite-order") return "The trace has infinite order in integral H₁(X, A).";
  return evidence.order === "1" ? "The trace bounds relative to A." : `The trace has order ${evidence.order} in integral H₁(X, A).`;
};

export const RelativeOneChainTrace = ({ diagram, preview, source, trace, cellLabel, onInspectCell }: Props) => {
  const [selection, setSelection] = useState<BoundaryComponentSelection>("all");
  const [checked, setChecked] = useState<CheckedTrace | null>(null);
  const active = useRef<ReturnType<typeof startTopologyPreviewJob> | null>(null);
  const latestSource = useRef(source);
  latestSource.current = source;
  useEffect(() => () => {
    const job = active.current;
    active.current = null;
    job?.cancel();
  }, [trace, preview, selection]);

  const components = getCertifiedBoundaryComponents(preview.topologyObject, preview.surfaceClassification);
  if (!components?.length) return null;

  const current = checked?.trace === trace && checked.preview === preview && checked.selection === selection ? checked : null;
  const selected = selection === "all" ? components.flat() : components[selection];
  const check = async () => {
    if (!selected?.length || !trace.length || active.current) return;
    const identity = { trace, preview, selection };
    const { topologyObject, surfaceClassification } = preview;
    let job: ReturnType<typeof startTopologyPreviewJob>;
    try {
      job = startTopologyPreviewJob({
        kind: "relative-trace",
        source: { canonical: topologyObject.canonical, provenance: topologyObject.provenance },
        certificate: surfaceClassification, selection, terms: projectSourceOneChain(diagram, preview, trace),
      }, source, () => latestSource.current);
    } catch (reason) {
      setChecked({ ...identity, kind: "failed", message: reason instanceof Error ? reason.message : String(reason) });
      return;
    }

    active.current = job;
    setChecked({ ...identity, kind: "pending" });
    const outcome = await job.outcome;
    if (active.current !== job) return;
    active.current = null;
    const output: unknown = outcome.ok ? outcome.output : null;
    if (!outcome.ok) {
      setChecked({ ...identity, kind: "failed", message: outcome.message });
    } else if (isTopologyPreviewOutput(output) && output.kind === "relative-trace") {
      const { result } = output;
      setChecked(result.status === "exact" && result.value
        ? { ...identity, kind: "checked", value: result.value }
        : { ...identity, kind: "failed", message: result.diagnostics.map(({ message }) => message).join(" ") || "Exact relative evidence is unavailable." });
    } else {
      setChecked({ ...identity, kind: "failed", message: "The relative check returned an invalid result." });
    }
  };

  return <section aria-label="Relative trace" style={{ display: "grid", gap: 6, borderTop: "1px solid #bfdbfe", paddingTop: 8 }}>
    <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 6 }}>
      <label>Relative to{" "}
        <select value={selection} onChange={(event) => {
          const value = event.currentTarget.value;
          setChecked(null);
          setSelection(value === "all" ? "all" : Number(value));
        }}>
          <option value="all">All boundary components</option>
          {components.length > 1 && components.map((edges, index) => (
            <option value={index} key={edges[0]}>Boundary component {index + 1}</option>
          ))}
        </select>
      </label>
      <button type="button" disabled={!trace.length || !selected?.length || current?.kind === "pending"}
        onClick={() => void check()}>Check relative to boundary</button>
    </div>
    <div style={{ overflowWrap: "anywhere" }}>Edges in A: {selected?.join(", ")}. Their endpoints are included in A.</div>
    {current?.kind === "pending" && <div role="status">Checking the trace modulo A…</div>}
    {current?.kind === "failed" && <div role="alert">{current.message}</div>}
    {current?.kind === "checked" && <>
      <div data-testid="topology-relative-trace-projection" style={{ overflowWrap: "anywhere" }}>
        Chain modulo A {current.value.terms.map(({ cellId, coefficient }) => `${coefficient} · ${cellId}`).join(", ") || "0"}
      </div>
      <OneChainEvidence result={current.value.evidence} verdict={verdictFor(current.value.evidence)}
        cellLabel={cellLabel} onInspectCell={onInspectCell} />
    </>}
  </section>;
};
