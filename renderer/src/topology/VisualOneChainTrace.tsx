import { useState } from "react";
import type { ScientificSourceGeneration } from "@math3d/core";
import type { ExactCellularChain } from "./core/homology";
import {
  checkIntegralOneChain, compareIntegralOneChains, decomposeIntegralOneCycle,
  type IntegralCycleComparison, type IntegralCycleDecomposition, type IntegralOneChainCheck,
} from "./core/integralOneChain";
import { OneChainDecomposition, OneChainEvidence } from "./OneChainEvidence";
import { RelativeOneChainTrace } from "./RelativeOneChainTrace";
import { LoopWitnessPanel } from "./LoopWitnessPanel";
import { projectSourceOneChain } from "./projectSourceOneChain";
import { VisualFaceOccurrences } from "./VisualFaceOccurrences";
import type { FundamentalDiagram, FundamentalDiagramBoundaryHalfEdge as HalfEdge, Orientation, QuotientBuildResult } from "./types";

type Props = {
  diagram: FundamentalDiagram;
  preview: QuotientBuildResult | null;
  source: ScientificSourceGeneration | null;
  canCheckRelative: boolean;
  trace: HalfEdge[];
  direction: Orientation;
  onDirection: (direction: Orientation) => void;
  onChange: (trace: HalfEdge[]) => void;
  onInspectCell: (dimension: 0 | 1 | 2, cellId: string) => void;
};

type CheckedTrace = {
  trace: HalfEdge[];
  preview: QuotientBuildResult;
} & ({
  terms: ExactCellularChain["coefficients"];
  result: IntegralOneChainCheck;
  decomposition?: IntegralCycleDecomposition;
  decompositionError?: string;
} | { error: string });

type ReferenceTrace = {
  trace: readonly HalfEdge[];
  terms: ExactCellularChain["coefficients"];
  preview: QuotientBuildResult;
};
type TraceComparison = {
  trace: HalfEdge[];
  reference: ReferenceTrace;
} & ({ result: IntegralCycleComparison } | { error: string });

const noMarkedOccurrences: ReadonlySet<number> = new Set<number>();
const traceWord = (trace: readonly HalfEdge[]) =>
  trace.map(({ edgeId, direction }) => `${edgeId}${direction === -1 ? "⁻¹" : ""}`).join(" ");
const chainTerms = (terms: ExactCellularChain["coefficients"]) =>
  terms.length ? terms.map(({ cellId, coefficient }) => `${coefficient} · ${cellId}`).join(", ") : "0";

export const VisualOneChainTrace = ({
  diagram, preview, source, canCheckRelative, trace, direction, onDirection, onChange, onInspectCell,
}: Props) => {
  const [checked, setChecked] = useState<CheckedTrace | null>(null);
  const [reference, setReference] = useState<ReferenceTrace | null>(null);
  const [comparison, setComparison] = useState<TraceComparison | null>(null);
  const current = checked?.trace === trace && checked.preview === preview ? checked : null;
  const currentReference = reference?.preview === preview ? reference : null;
  const currentComparison = comparison?.trace === trace && comparison.reference === currentReference ? comparison : null;
  const operators = preview?.cellularBoundaryOperators;
  const homology = preview?.homology;
  const boundaries = operators?.status === "exact" ? operators.value : undefined;
  const integral = homology?.status === "exact" ? homology.value?.integer : undefined;
  const canCheck = !!boundaries && !!integral;
  const checkedCycle = current && "result" in current && current.result.kind !== "not-cycle" ? current : null;
  const check = () => {
    if (!preview || !boundaries || !integral || !trace.length) return;
    try {
      const terms = projectSourceOneChain(diagram, preview, trace);
      const result = checkIntegralOneChain(boundaries, integral.smith.boundary2, terms);
      const checkedTrace = { trace, preview, terms, result };
      if (result.kind === "not-cycle") {
        setChecked(checkedTrace);
        return;
      }
      try {
        const decomposition = decomposeIntegralOneCycle(boundaries, integral, terms);
        setChecked({ ...checkedTrace, decomposition: decomposition ?? undefined });
      } catch (reason) {
        setChecked({ ...checkedTrace, decompositionError: reason instanceof Error ? reason.message : String(reason) });
      }
    } catch (reason) {
      setChecked({ trace, preview, error: reason instanceof Error ? reason.message : String(reason) });
    }
  };
  const pin = () => {
    if (!checkedCycle) return;
    setReference({ trace: trace.slice(), terms: checkedCycle.terms, preview: checkedCycle.preview });
    setComparison(null);
  };
  const compare = () => {
    if (!preview || !boundaries || !integral || !currentReference || !trace.length) return;
    try {
      const terms = projectSourceOneChain(diagram, preview, trace);
      const result = compareIntegralOneChains(boundaries, integral.smith.boundary2, terms, currentReference.terms);
      setComparison({ trace, reference: currentReference, result });
    } catch (reason) {
      setComparison({ trace, reference: currentReference, error: reason instanceof Error ? reason.message : String(reason) });
    }
  };
  const cellLabel = (dimension: 0 | 1 | 2, id: string) => {
    const complex = preview?.topologyObject.canonical;
    const cells = dimension === 0 ? complex?.vertices : dimension === 1 ? complex?.edges : complex?.faces;
    const source = cells?.find((cell) => cell.id === id)?.sourceRefs.find((reference) => reference.stage === "source")?.cellId;
    return source && source !== id ? `${id} · ${source}` : id;
  };

  const comparisonResult = currentComparison && "result" in currentComparison ? currentComparison.result : null;
  const compareVerdict = comparisonResult?.kind === "compared"
    ? comparisonResult.sameClass ? "The traces represent the same integral homology class."
      : comparisonResult.evidence.kind === "infinite-order" ? "The traces represent different classes. Their difference has infinite order."
        : `The traces represent different classes. Their difference has order ${comparisonResult.evidence.order}.`
    : undefined;

  return <section aria-label="Trace integral 1-chain" data-testid="topology-visual-chain-trace"
    style={{ border: "1px solid #bfdbfe", borderRadius: 9, background: "#f8fbff", padding: 10, display: "grid", gap: 8 }}>
    <label>Next traversal direction <select aria-label="Next traversal direction" value={direction}
      onChange={(event) => onDirection(Number(event.target.value) as Orientation)}>
      <option value={1}>Forward (source arrow)</option><option value={-1}>Reverse</option>
    </select></label>
    <div data-testid="topology-visual-chain-source" style={{ overflowWrap: "anywhere" }}>
      Source trace {trace.length ? traceWord(trace) : "(empty)"}
    </div>
    <VisualFaceOccurrences attachment={trace} occurrenceLabel="Trace occurrence" markedOccurrences={noMarkedOccurrences} onChange={onChange} />
    <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
      <button type="button" disabled={!canCheck || !trace.length} onClick={check}>Check traced chain</button>
      <button type="button" disabled={!trace.length} onClick={() => onChange([])}>Clear trace</button>
    </div>
    {!canCheck && <div role="status">{preview ? "Exact integral analysis is unavailable for this source." : "Waiting for the current quotient analysis."}</div>}
    {current && "error" in current && <div role="alert" style={{ color: "#b91c1c" }}>{current.error}</div>}
    {current && "terms" in current && <div data-testid="topology-visual-chain-projection" style={{ overflowWrap: "anywhere" }}>
      Quotient chain {chainTerms(current.terms)}
    </div>}
    <OneChainEvidence result={current && "result" in current ? current.result : undefined} cellLabel={cellLabel} onInspectCell={onInspectCell} />
    {checkedCycle?.decomposition && <OneChainDecomposition decomposition={checkedCycle.decomposition}
      cellLabel={cellLabel} onInspectCell={onInspectCell} />}
    {checkedCycle?.decompositionError && <div role="alert">H₁ coordinates unavailable. {checkedCycle.decompositionError}</div>}
    {preview && source && canCheckRelative && <RelativeOneChainTrace diagram={diagram} preview={preview} source={source}
      trace={trace} cellLabel={cellLabel} onInspectCell={onInspectCell} />}
    {preview && source && <LoopWitnessPanel diagram={diagram} preview={preview} source={source}
      trace={trace} onInspectCell={onInspectCell} />}
    <div role="group" aria-label="Compare traced cycles" style={{ display: "grid", gap: 6, borderTop: "1px solid #bfdbfe", paddingTop: 8 }}>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
        <button type="button" disabled={!checkedCycle} onClick={pin}>Set reference</button>
        {currentReference && <>
          <button type="button" disabled={!canCheck || !trace.length} onClick={compare}>Compare with reference</button>
          <button type="button" onClick={() => { setReference(null); setComparison(null); }}>Clear reference</button>
        </>}
      </div>
      {currentReference ? (
        <div data-testid="topology-trace-reference" style={{ overflowWrap: "anywhere" }}>Reference trace {traceWord(currentReference.trace)}</div>
      ) : <div>Check a cycle, then set it as the reference for a second trace.</div>}
      {currentComparison && "error" in currentComparison && <div role="alert" style={{ color: "#b91c1c" }}>{currentComparison.error}</div>}
      {comparisonResult?.kind === "open-input" && <>
        {comparisonResult.currentBoundary.length > 0 && <OneChainEvidence
          verdict="The current trace has a nonzero vertex boundary." result={{ kind: "not-cycle", boundary: comparisonResult.currentBoundary }}
          cellLabel={cellLabel} onInspectCell={onInspectCell} />}
        {comparisonResult.referenceBoundary.length > 0 && <OneChainEvidence
          verdict="The reference trace has a nonzero vertex boundary." result={{ kind: "not-cycle", boundary: comparisonResult.referenceBoundary }}
          cellLabel={cellLabel} onInspectCell={onInspectCell} />}
      </>}
      {comparisonResult?.kind === "compared" && <>
        <div data-testid="topology-trace-difference" style={{ overflowWrap: "anywhere" }}>Current minus reference {chainTerms(comparisonResult.difference)}</div>
        <OneChainEvidence result={comparisonResult.evidence} verdict={compareVerdict} cellLabel={cellLabel} onInspectCell={onInspectCell} />
      </>}
    </div>
  </section>;
};
