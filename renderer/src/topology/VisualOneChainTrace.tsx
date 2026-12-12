import { useState } from "react";
import type { ExactCellularChain } from "./core/homology";
import { checkIntegralOneChain, type IntegralOneChainCheck } from "./core/integralOneChain";
import { OneChainEvidence } from "./OneChainEvidence";
import { projectSourceOneChain } from "./projectSourceOneChain";
import { VisualFaceOccurrences } from "./VisualFaceOccurrences";
import type { FundamentalDiagram, FundamentalDiagramBoundaryHalfEdge as HalfEdge, Orientation, QuotientBuildResult } from "./types";

type Props = {
  diagram: FundamentalDiagram;
  preview: QuotientBuildResult | null;
  trace: HalfEdge[];
  direction: Orientation;
  onDirection: (direction: Orientation) => void;
  onChange: (trace: HalfEdge[]) => void;
  onInspectCell: (dimension: 0 | 1 | 2, cellId: string) => void;
};

type CheckedTrace = {
  trace: HalfEdge[];
  preview: QuotientBuildResult;
} & ({ terms: ExactCellularChain["coefficients"]; result: IntegralOneChainCheck } | { error: string });

const noMarkedOccurrences: ReadonlySet<number> = new Set<number>();

export const VisualOneChainTrace = ({ diagram, preview, trace, direction, onDirection, onChange, onInspectCell }: Props) => {
  const [checked, setChecked] = useState<CheckedTrace | null>(null);
  const current = checked?.trace === trace && checked.preview === preview ? checked : null;
  const operators = preview?.cellularBoundaryOperators;
  const homology = preview?.homology;
  const boundaries = operators?.status === "exact" ? operators.value : undefined;
  const smith = homology?.status === "exact" ? homology.value?.integer.smith.boundary2 : undefined;
  const canCheck = !!boundaries && !!smith;
  const check = () => {
    if (!preview || !boundaries || !smith || !trace.length) return;
    try {
      const terms = projectSourceOneChain(diagram, preview, trace);
      setChecked({ trace, preview, terms, result: checkIntegralOneChain(boundaries, smith, terms) });
    } catch (reason) {
      setChecked({ trace, preview, error: reason instanceof Error ? reason.message : String(reason) });
    }
  };
  const cellLabel = (dimension: 0 | 1 | 2, id: string) => {
    const complex = preview?.topologyObject.canonical;
    const cells = dimension === 0 ? complex?.vertices : dimension === 1 ? complex?.edges : complex?.faces;
    const source = cells?.find((cell) => cell.id === id)?.sourceRefs.find((reference) => reference.stage === "source")?.cellId;
    return source && source !== id ? `${id} · ${source}` : id;
  };

  return <section aria-label="Trace integral 1-chain" data-testid="topology-visual-chain-trace"
    style={{ border: "1px solid #bfdbfe", borderRadius: 9, background: "#f8fbff", padding: 10, display: "grid", gap: 8 }}>
    <label>Next traversal direction <select aria-label="Next traversal direction" value={direction}
      onChange={(event) => onDirection(Number(event.target.value) as Orientation)}>
      <option value={1}>Forward (source arrow)</option><option value={-1}>Reverse</option>
    </select></label>
    <div data-testid="topology-visual-chain-source" style={{ overflowWrap: "anywhere" }}>
      Source trace {trace.length ? trace.map(({ edgeId, direction: sign }) => `${edgeId}${sign === -1 ? "⁻¹" : ""}`).join(" ") : "(empty)"}
    </div>
    <VisualFaceOccurrences attachment={trace} occurrenceLabel="Trace occurrence" markedOccurrences={noMarkedOccurrences} onChange={onChange} />
    <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
      <button type="button" disabled={!canCheck || !trace.length} onClick={check}>Check traced chain</button>
      <button type="button" disabled={!trace.length} onClick={() => onChange([])}>Clear trace</button>
    </div>
    {!canCheck && <div role="status">{preview ? "Exact integral analysis is unavailable for this source." : "Waiting for the current quotient analysis."}</div>}
    {current && "error" in current && <div role="alert" style={{ color: "#b91c1c" }}>{current.error}</div>}
    {current && "terms" in current && <div data-testid="topology-visual-chain-projection" style={{ overflowWrap: "anywhere" }}>
      Quotient chain {current.terms.length ? current.terms.map(({ cellId, coefficient }) => `${coefficient} · ${cellId}`).join(", ") : "0"}
    </div>}
    <OneChainEvidence result={current && "result" in current ? current.result : undefined} cellLabel={cellLabel} onInspectCell={onInspectCell} />
  </section>;
};
