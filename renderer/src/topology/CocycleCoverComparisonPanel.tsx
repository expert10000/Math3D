import { checkCocycleCoverAssignment } from "./cocycleDoubleCover";
import { compareCocycleDoubleCovers, type CocycleCoverComparison } from "./compareCocycleDoubleCovers";
import type { CanonicalTopologyComplex } from "./core/contracts";

export type CocycleCoverComparisonDraft = {
  reference?: string[];
  result?: CocycleCoverComparison;
  error?: string;
};

type Props = {
  complex: CanonicalTopologyComplex;
  edges: string[];
  comparison?: CocycleCoverComparisonDraft;
  onChange: (draft: CocycleCoverComparisonDraft) => void;
  label: (dimension: 0 | 1 | 2, id: string) => string;
  onInspectCell: (dimension: 0 | 1 | 2, id: string) => void;
};

export const CocycleCoverComparisonPanel = ({ complex, edges, comparison, onChange, label, onInspectCell }: Props) => {
  const { reference, result, error } = comparison ?? {};
  const setReference = () => {
    const checked = checkCocycleCoverAssignment(complex, edges);
    onChange(checked.kind === "valid"
      ? { reference: [...edges] }
      : { reference, result: { kind: "invalid-assignment", assignment: "Reference", issue: checked } });
  };
  const compare = () => {
    if (!reference) return;
    try {
      onChange({ reference, result: compareCocycleDoubleCovers(complex, reference, edges) });
    } catch (reason) {
      onChange({ reference, error: reason instanceof Error ? reason.message : String(reason) });
    }
  };

  return <section aria-label="Compare double covers" style={{ borderTop: "1px solid #bfdbfe", paddingTop: 8, display: "grid", gap: 6 }}>
    <strong>Compare double covers</strong>
    <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 6 }}>
      <button type="button" onClick={setReference}>Set reference</button>
      {reference && <>
        <button type="button" onClick={compare}>Compare assignments</button>
        <button type="button" onClick={() => onChange({})}>Clear reference</button>
      </>}
    </div>
    {reference && <div style={{ overflowWrap: "anywhere" }}>
      Reference edges {reference.length ? reference.map((id) => label(1, id)).join(", ") : "∅"}
    </div>}
    {error && <div role="alert">{error}</div>}
    {result?.kind === "invalid-assignment" && <div role="status">{result.assignment} assignment.{" "}
      {result.issue.kind === "odd-face" ? `Face ${label(2, result.issue.faceId)} has odd evaluation.` : result.issue.reason}
    </div>}
    {result?.kind === "equivalent" && <>
      <div role="status">Both assignments define the same cover over this source.{" "}
        {result.flippedVertices.length ? "Swap sheets at the listed vertices." : "The sheet labels already agree."}
      </div>
      {!!result.flippedVertices.length && <ul aria-label="Vertices to relabel" style={{ marginBlock: 4, paddingInlineStart: 20 }}>
        {result.flippedVertices.map((id) => <li key={id}><button type="button" onClick={() => onInspectCell(0, id)}>{label(0, id)}</button></li>)}
      </ul>}
    </>}
    {result?.kind === "different" && <>
      <div role="status">The closed walk distinguishes the covers.{" "}
        Reference parity {result.referenceParity} · Current parity {result.currentParity}
      </div>
      <ol aria-label="Signed closed walk" style={{ marginBlock: 4, paddingInlineStart: 20 }}>
        {result.witness.map(({ edgeId, direction }, index) => <li key={index}>
          <button type="button" onClick={() => onInspectCell(1, edgeId)}>{label(1, edgeId)}{direction === -1 ? "⁻¹" : ""}</button>
        </li>)}
      </ol>
    </>}
  </section>;
};
