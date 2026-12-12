import { useId, useState } from "react";
import type { CellularBoundaryOperators } from "./core/cellularBoundary";
import type { ExactCellularChain } from "./core/homology";
import { checkIntegralOneChain, MAX_ONE_CHAIN_COEFFICIENT_LENGTH, type IntegralOneChainCheck } from "./core/integralOneChain";
import type { SmithNormalForm } from "./core/smithNormalForm";

type ChainTerm = ExactCellularChain["coefficients"][number];
export type AlgebraOneChainDraft = {
  terms: ChainTerm[];
  result?: IntegralOneChainCheck;
  error?: string;
};

type Props = {
  operators: CellularBoundaryOperators;
  smith: SmithNormalForm;
  draft?: AlgebraOneChainDraft;
  onChange: (draft: AlgebraOneChainDraft) => void;
  sourceCellId: (dimension: 0 | 1 | 2, cellId: string) => string | undefined;
  onInspectCell: (dimension: 0 | 1 | 2, cellId: string) => void;
};

export const AlgebraOneChainInspector = ({ operators, smith, draft, onChange, sourceCellId, onInspectCell }: Props) => {
  const headingId = useId();
  const [pickedEdge, setPickedEdge] = useState("");
  const terms = draft?.terms ?? [];
  const availableEdges = operators.chainCellIds.c1.filter((id) => !terms.some((term) => term.cellId === id));
  const result = draft?.result;
  const cellLabel = (dimension: 0 | 1 | 2, id: string) => {
    const source = sourceCellId(dimension, id);
    return source && source !== id ? `${id} · ${source}` : id;
  };
  const linkedTerms = (dimension: 0 | 1 | 2, coefficients: ChainTerm[]) => coefficients.length ? (
    <ul style={{ paddingInlineStart: 20, marginBlock: 4 }}>
      {coefficients.map(({ cellId, coefficient }) => (
        <li key={cellId} style={{ marginBlock: 4, overflowWrap: "anywhere" }}>
          {coefficient} · <button type="button" onClick={() => onInspectCell(dimension, cellId)}>{cellLabel(dimension, cellId)}</button>
        </li>
      ))}
    </ul>
  ) : <div>0</div>;
  const addEdge = () => {
    onChange({ terms: [...terms, { cellId: pickedEdge, coefficient: "1" }] });
    setPickedEdge("");
  };
  const check = () => {
    try {
      onChange({ terms, result: checkIntegralOneChain(operators, smith, terms) });
    } catch (reason) {
      onChange({ terms, error: reason instanceof Error ? reason.message : String(reason) });
    }
  };

  return (
    <section aria-labelledby={headingId} data-testid="topology-one-chain-checker"
      style={{ border: "1px solid #bfdbfe", borderRadius: 9, background: "#f8fbff", padding: "9px 10px", display: "grid", gap: 8, fontSize: 11 }}>
      <h3 id={headingId} style={{ fontSize: 13, margin: 0 }}>Check a 1-chain</h3>
      <div>Combine canonical edges with signed integer coefficients to see whether the chain bounds.</div>
      <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 6 }}>
        <label>Canonical edge <select value={pickedEdge} onChange={(event) => setPickedEdge(event.target.value)}>
          <option value="">Choose an edge</option>
          {availableEdges.map((id) => <option key={id} value={id}>{cellLabel(1, id)}</option>)}
        </select></label>
        <button type="button" onClick={addEdge} disabled={!availableEdges.includes(pickedEdge)}>Add edge</button>
      </div>
      {terms.map(({ cellId, coefficient }) => (
        <div key={cellId} style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 6 }}>
          <label>Coefficient for {cellId} <input value={coefficient} maxLength={MAX_ONE_CHAIN_COEFFICIENT_LENGTH}
            style={{ width: "9em" }} onChange={(event) => {
              const value = event.target.value;
              onChange({ terms: terms.map((term) => term.cellId === cellId ? { cellId, coefficient: value } : term) });
            }} /></label>
          <button type="button" aria-label={`Remove edge ${cellId}`}
            onClick={() => onChange({ terms: terms.filter((term) => term.cellId !== cellId) })}>Remove edge</button>
        </div>
      ))}
      <button type="button" onClick={check} style={{ justifySelf: "start" }}>Check chain</button>
      {draft?.error && <div role="alert" style={{ color: "#b91c1c" }}>{draft.error}</div>}
      <div role="status" data-testid="topology-one-chain-verdict">
        {result?.kind === "not-cycle" && <strong>The chain is not a cycle.</strong>}
        {result?.kind === "infinite-order" && <strong>The cycle has infinite order in integral H₁.</strong>}
        {result?.kind === "finite-order" && <strong>{result.order === "1" ? "The cycle bounds." : `The cycle has order ${result.order} in integral H₁.`}</strong>}
      </div>
      {result?.kind === "not-cycle" && <div data-testid="topology-one-chain-boundary">
        Signed vertex boundary
        {linkedTerms(0, result.boundary)}
      </div>}
      {result?.kind === "infinite-order" && <div data-testid="topology-one-chain-obstruction">
        This integral cocycle vanishes on all face boundaries and evaluates to {result.evaluation} on the cycle.
        {linkedTerms(1, result.cocycle)}
      </div>}
      {result?.kind === "finite-order" && <div data-testid="topology-one-chain-filling">
        {result.order === "1" ? "Verified filling for the cycle" : `Verified filling for ${result.order} times the cycle`}
        {linkedTerms(2, result.filling)}
      </div>}
    </section>
  );
};
