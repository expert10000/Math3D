import { useEffect, useMemo, useRef, useState } from "react";
import type { TopologyDocument } from "@math3d/core";
import { checkCupProductEligibility, type CupProductInput, type CupProductResult } from "./core/simplicialCupProducts";
import { isTopologyPreviewOutput } from "./previewOperation";
import type { QuotientBuildResult } from "./types";
import { previewSource, startTopologyPreviewJob } from "./useTopologyPreview";

type Props = {
  preview: QuotientBuildResult;
  document: TopologyDocument;
  onInspectCell: (dimension: 1 | 2, id: string) => void;
};
type State = { kind: "pending" } | { kind: "failed"; message: string } | CupProductResult;

const oneLabel = (index: number) => `α${index + 1}`;
const twoLabel = (index: number) => `β${index + 1}`;

export const SimplicialCupProductPanel = ({ preview, document, onInspectCell }: Props) => {
  const [state, setState] = useState<State | null>(null);
  const active = useRef<ReturnType<typeof startTopologyPreviewJob> | null>(null);
  const latestDocument = useRef(document);
  latestDocument.current = document;
  useEffect(() => () => {
    const job = active.current;
    active.current = null;
    job?.cancel();
  }, []);

  const prepared = useMemo<{ input: CupProductInput } | { reason: string }>(() => {
    if (preview.homology.status !== "exact" || !preview.homology.value) {
      return { reason: "Exact mod-2 homology is unavailable for this source." };
    }
    const { vertices, edges, faces } = preview.topologyObject.canonical;
    const [, h1, h2] = preview.homology.value.mod2.groups;
    const input: CupProductInput = {
      complex: {
        vertices: vertices.map(({ id }) => ({ id })),
        edges: edges.map(({ id, endpoints }) => ({ id, endpoints })),
        faces: faces.map(({ id, attachment }) => ({ id, attachment })),
      },
      h1, h2,
    };
    const eligibility = checkCupProductEligibility(input);
    return "reason" in eligibility ? eligibility : { input };
  }, [preview]);
  const compute = async () => {
    if (!("input" in prepared) || active.current) return;
    let job: ReturnType<typeof startTopologyPreviewJob>;
    try {
      job = startTopologyPreviewJob({ kind: "cup-products", input: prepared.input },
        previewSource(document), () => previewSource(latestDocument.current));
    } catch (reason) {
      setState({ kind: "failed", message: reason instanceof Error ? reason.message : String(reason) });
      return;
    }
    active.current = job;
    setState({ kind: "pending" });
    const outcome = await job.outcome;
    if (active.current !== job) return;
    active.current = null;
    const output: unknown = outcome.ok ? outcome.output : null;
    setState(isTopologyPreviewOutput(output) && output.kind === "cup-products"
      ? output.result : { kind: "failed", message: outcome.ok ? "The worker returned an invalid cup-product table." : outcome.message });
  };

  return <section aria-label="Cup products over F₂"
    style={{ border: "1px solid #c4b5fd", borderRadius: 9, background: "#f5f3ff", padding: "9px 10px", display: "grid", gap: 7, fontSize: 11 }}>
    <strong style={{ fontSize: 12 }}>Cup products over F₂</strong>
    {"reason" in prepared ? <div>{prepared.reason}</div> : (
      <button type="button" disabled={state?.kind === "pending"} onClick={() => void compute()}
        style={{ justifySelf: "start" }}>Compute cup products</button>
    )}
    {state?.kind === "pending" && <div role="status">Computing cup products…</div>}
    {state?.kind === "failed" && <div role="alert">{state.message}</div>}
    {state?.kind === "unsupported" && <div role="status">{state.reason}</div>}
    {state?.kind === "exact" && (
      <div role="region" aria-label="Cup-product result" style={{ display: "grid", gap: 7 }}>
        {state.table.degreeOne.length === 0 ? <div>H¹ is zero.</div> : (
          <div style={{ overflowX: "auto" }}>
            <table aria-label="Degree-one cup products" style={{ borderCollapse: "separate", borderSpacing: "8px 4px", textAlign: "left" }}>
              <thead><tr>
                <th scope="col">∪</th>
                {state.table.degreeOne.map(({ cycleId }, index) => <th scope="col" key={cycleId}>{oneLabel(index)}</th>)}
              </tr></thead>
              <tbody>
                {state.table.coordinates.map((row, left) => <tr key={state.table.degreeOne[left]!.cycleId}>
                  <th scope="row">{oneLabel(left)}</th>
                  {row.map((vector, right) => <td key={state.table.degreeOne[right]!.cycleId}>
                    {vector.flatMap((bit, index) => bit ? [twoLabel(index)] : []).join(" + ") || "0"}
                  </td>)}
                </tr>)}
              </tbody>
            </table>
          </div>
        )}
        {state.table.degreeTwo.length === 0 && <div>H² is zero.</div>}
        <details>
          <summary>Cohomology bases</summary>
          <div>Each basis class evaluates to 1 on its named homology cycle and to 0 on the others in the same degree.</div>
          {state.table.degreeOne.map(({ cycleId, cellIds }, index) => (
            <div key={cycleId} style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 5 }}>
              <span>{oneLabel(index)} is dual to {cycleId}. Cocycle support</span>
              {cellIds.map((id) => <button key={id} type="button" onClick={() => onInspectCell(1, id)}>{id}</button>)}
            </div>
          ))}
          {state.table.degreeTwo.map(({ cycleId, cellIds }, index) => (
            <div key={cycleId} style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 5 }}>
              <span>{twoLabel(index)} is dual to {cycleId}. Cycle support</span>
              {cellIds.map((id) => <button key={id} type="button" onClick={() => onInspectCell(2, id)}>{id}</button>)}
            </div>
          ))}
        </details>
      </div>
    )}
  </section>;
};
