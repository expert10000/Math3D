import type { CellularBoundaryOperators } from "./core/cellularBoundary";
import { checkIntegralCocycleLift, type IntegralCocycleLiftResult } from "./core/integralCocycleLift";
import type { ExactCellularChain } from "./core/homology";
import type { SmithNormalForm } from "./core/smithNormalForm";

export type IntegralCocycleLiftDraft = {
  edges: string[];
  result?: IntegralCocycleLiftResult;
  error?: string;
};

type Props = {
  operators: CellularBoundaryOperators;
  smith: SmithNormalForm;
  draft?: IntegralCocycleLiftDraft;
  onChange: (draft: IntegralCocycleLiftDraft) => void;
  sourceCellId: (dimension: 1 | 2, id: string) => string | undefined;
  onInspectCell: (dimension: 1 | 2, id: string) => void;
};

export const IntegralCocycleLiftPanel = ({ operators, smith, draft, onChange, sourceCellId, onInspectCell }: Props) => {
  const edges = draft?.edges ?? [];
  const selected = new Set(edges);
  const result = draft?.result;
  const label = (dimension: 1 | 2, id: string) => {
    const source = sourceCellId(dimension, id);
    return source && source !== id ? `${id} · ${source}` : id;
  };
  const check = () => {
    try {
      onChange({ edges, result: checkIntegralCocycleLift(operators, smith, edges) });
    } catch (reason) {
      onChange({ edges, error: reason instanceof Error ? reason.message : String(reason) });
    }
  };
  const inspectTerms = (dimension: 1 | 2, terms: ExactCellularChain["coefficients"], name: string) =>
    terms.length ? <ul aria-label={name} style={{ marginBlock: 4, paddingInlineStart: 20 }}>
      {terms.map(({ cellId, coefficient }) => (
        <li key={cellId} style={{ overflowWrap: "anywhere" }}>{coefficient} · <button type="button"
          onClick={() => onInspectCell(dimension, cellId)}>{label(dimension, cellId)}</button></li>
      ))}
    </ul> : <div>Zero cochain.</div>;

  return <section aria-label="Integral cocycle lift"
    style={{ border: "1px solid #bfdbfe", borderRadius: 9, background: "#f8fbff", padding: "9px 10px", display: "grid", gap: 7, fontSize: 11 }}>
    <h3 style={{ fontSize: 13, margin: 0 }}>Mod-2 cocycle lift</h3>
    <div>Selected edges have coefficient 1. Each unselected edge has coefficient 0.</div>
    {!!operators.chainCellIds.c1.length && <fieldset
      style={{ minInlineSize: 0, display: "flex", flexWrap: "wrap", alignContent: "start", gap: 8, maxHeight: 140, overflow: "auto" }}>
      <legend>Canonical edges</legend>
      {operators.chainCellIds.c1.map((id) => <label key={id} style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
        <input type="checkbox" checked={selected.has(id)} onChange={(event) =>
          onChange({ edges: event.currentTarget.checked ? [...edges, id] : edges.filter((entry) => entry !== id) })} />
        {label(1, id)}
      </label>)}
    </fieldset>}
    <button type="button" onClick={check} style={{ justifySelf: "start" }}>Check integral lift</button>
    {draft?.error && <div role="alert">{draft.error}</div>}
    {result?.kind === "not-cocycle" && <>
      <div role="status">The assignment has odd face evaluation {result.evaluation} on {label(2, result.faceId)} and fails the mod-2 cocycle check.</div>
      <button type="button" onClick={() => onInspectCell(2, result.faceId)}
        style={{ justifySelf: "start" }}>Inspect face {label(2, result.faceId)}</button>
    </>}
    {result?.kind === "lifted" && <>
      <div role="status">An integral lift exists. Its coboundary is zero and its parity matches the assignment.</div>
      {inspectTerms(1, result.cocycle, "Integral lift coefficients")}
    </>}
    {result?.kind === "obstructed" && <>
      <div role="status">No integral lift. The Bockstein obstruction has order 2 and is detected by {result.residue} mod {result.modulus}.</div>
      <details>
        <summary>Inspect obstruction evidence</summary>
        <strong>Half the integer coboundary</strong>
        {inspectTerms(2, result.halfCoboundary, "Half-coboundary coefficients")}
        <strong>Detecting face chain modulo {result.modulus}</strong>
        {inspectTerms(2, result.witness, "Detecting face chain")}
        <div>The chain has zero boundary modulo {result.modulus} and pairs to {result.residue} with the half-coboundary.</div>
      </details>
    </>}
  </section>;
};
