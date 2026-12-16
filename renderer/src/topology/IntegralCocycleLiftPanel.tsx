import type { TopologyDocument } from "@math3d/core";
import { CoverH1ProjectionPanel } from "./CoverH1ProjectionPanel";
import { previewCocycleDoubleCover, type CocycleDoubleCoverPreview } from "./cocycleDoubleCover";
import { listCocycleCoverClasses, type CocycleCoverClasses } from "./cocycleCoverClasses";
import { CocycleCoverComparisonPanel, type CocycleCoverComparisonDraft } from "./CocycleCoverComparisonPanel";
import type { CellularBoundaryOperators } from "./core/cellularBoundary";
import type { CanonicalTopologyComplex } from "./core/contracts";
import { checkIntegralCocycleLift, type IntegralCocycleLiftResult } from "./core/integralCocycleLift";
import type { ExactCellularChain } from "./core/homology";
import type { SmithNormalForm } from "./core/smithNormalForm";
import type { FundamentalDiagram } from "./types";

export type IntegralCocycleLiftDraft = {
  edges: string[];
  result?: IntegralCocycleLiftResult;
  error?: string;
  cover?: CocycleDoubleCoverPreview;
  coverClasses?: CocycleCoverClasses;
  comparison?: CocycleCoverComparisonDraft;
};

type Props = {
  operators: CellularBoundaryOperators;
  smith: SmithNormalForm;
  mod2BettiOne: number;
  complex: CanonicalTopologyComplex;
  document: TopologyDocument;
  onApplyCover: (diagram: FundamentalDiagram) => void;
  draft?: IntegralCocycleLiftDraft;
  onChange: (draft: IntegralCocycleLiftDraft) => void;
  sourceCellId: (dimension: 0 | 1 | 2, id: string) => string | undefined;
  onInspectCell: (dimension: 0 | 1 | 2, id: string) => void;
};

export const IntegralCocycleLiftPanel = ({
  operators, smith, mod2BettiOne, complex, document, onApplyCover, draft, onChange, sourceCellId, onInspectCell,
}: Props) => {
  const edges = draft?.edges ?? [];
  const selected = new Set(edges);
  const result = draft?.result;
  const cover = draft?.cover;
  const coverClasses = draft?.coverClasses;
  const label = (dimension: 0 | 1 | 2, id: string) => {
    const source = sourceCellId(dimension, id);
    return source && source !== id ? `${id} · ${source}` : id;
  };
  const check = () => {
    try {
      onChange({ ...draft, edges, error: undefined, result: checkIntegralCocycleLift(operators, smith, edges) });
    } catch (reason) {
      onChange({ ...draft, edges, result: undefined, error: reason instanceof Error ? reason.message : String(reason) });
    }
  };
  const editAssignment = (next: string[]): IntegralCocycleLiftDraft => ({
    edges: next, coverClasses, comparison: { reference: draft?.comparison?.reference },
  });
  const previewCover = (nextDraft: IntegralCocycleLiftDraft) => {
    try {
      onChange({ ...nextDraft, cover: previewCocycleDoubleCover(complex, nextDraft.edges) });
    } catch (error) {
      onChange({ ...nextDraft, cover: { kind: "unavailable", reason: error instanceof Error ? error.message : String(error) } });
    }
  };
  const listCovers = () => onChange({ ...draft, edges, coverClasses: listCocycleCoverClasses(complex, mod2BettiOne) });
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
          onChange(editAssignment(event.currentTarget.checked ? [...edges, id] : edges.filter((entry) => entry !== id)))} />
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
    <section aria-label="Double-cover classes" style={{ borderTop: "1px solid #bfdbfe", paddingTop: 8, display: "grid", gap: 6 }}>
      <div><button type="button" onClick={listCovers}>List cover classes</button></div>
      {coverClasses?.kind === "unavailable" && <div role="status">{coverClasses.reason}</div>}
      {coverClasses?.kind === "listed" && <>
        <div role="status">{coverClasses.classes.length} {coverClasses.classes.length === 1 ? "class" : "classes"} · {coverClasses.classes.filter(({ connected }) => connected).length} connected</div>
        <ul aria-label="Cover class representatives" style={{ marginBlock: 4, paddingInlineStart: 20 }}>
          {coverClasses.classes.map(({ edges: representative, connected }) => {
            const description = representative.length ? representative.map((id) => label(1, id)).join(", ") : "zero assignment";
            return <li key={JSON.stringify(representative)} style={{ overflowWrap: "anywhere", marginBlock: 4 }}>
              <button type="button" onClick={() => previewCover(editAssignment(representative))}>Preview class {description}</button>{" "}
              {connected ? "Connected" : "Two components"}
            </li>;
          })}
        </ul>
      </>}
    </section>
    <section aria-label="Cocycle double cover" style={{ borderTop: "1px solid #bfdbfe", paddingTop: 8, display: "grid", gap: 6 }}>
      <strong>Double cover from selected edges</strong>
      <div>Each selected edge switches sheets. Every face must cross an even number of selected edge occurrences.</div>
      <div><button type="button" onClick={() => previewCover({ ...draft, edges })}>Preview double cover</button></div>
      {cover?.kind === "odd-face" && <div role="status">
        Face {label(2, cover.faceId)} has odd evaluation. Its lifted boundary would end on the other sheet.
      </div>}
      {cover?.kind === "unavailable" && <div role="alert">{cover.reason}</div>}
      {cover?.kind === "ready" && <>
        <div role="status">{cover.diagram.vertices.length} vertices · {cover.diagram.edges.length} edges · {cover.diagram.faces.length} faces</div>
        <div>Apply replaces the editable source in one undoable edit and opens the cover in Algebra View.</div>
        <div><button type="button" onClick={() => onApplyCover(cover.diagram)}>Apply double cover</button></div>
        <CoverH1ProjectionPanel base={complex} document={document} preview={cover.diagram} edges={edges} />
      </>}
    </section>
    <CocycleCoverComparisonPanel complex={complex} edges={edges} comparison={draft?.comparison}
      onChange={(comparison) => onChange({ ...draft, edges, comparison })} label={label} onInspectCell={onInspectCell} />
  </section>;
};
