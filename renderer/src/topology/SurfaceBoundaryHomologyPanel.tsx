import { useEffect, useRef, useState } from "react";
import type { TopologyDocument } from "@math3d/core";
import type { TopologyObject, TopologyResult } from "./core/contracts";
import {
  getCertifiedBoundaryComponents, type BoundaryComponentSelection, type BoundaryRelativeHomology,
} from "./core/surfaceBoundaryHomology";
import type { SurfaceClassificationReport } from "./core/surfaceClassification";
import { isTopologyPreviewOutput } from "./previewOperation";
import { previewSource, startTopologyPreviewJob } from "./useTopologyPreview";

export type SurfaceBoundaryHomologyDraft = {
  selection: BoundaryComponentSelection;
  result?: BoundaryRelativeHomology;
  error?: string;
};

type Props = {
  source: TopologyObject;
  certificate: TopologyResult<SurfaceClassificationReport>;
  hasFormalCertificate: boolean;
  document: TopologyDocument;
  draft?: SurfaceBoundaryHomologyDraft;
  onChange: (draft: SurfaceBoundaryHomologyDraft) => void;
  onInspectCell: (dimension: 0 | 1 | 2, cellId: string) => void;
};

export const SurfaceBoundaryHomologyPanel = ({
  source, certificate, hasFormalCertificate, document, draft, onChange, onInspectCell,
}: Props) => {
  const [busy, setBusy] = useState(false);
  const active = useRef<ReturnType<typeof startTopologyPreviewJob> | null>(null);
  const latestDocument = useRef(document);
  latestDocument.current = document;
  useEffect(() => () => {
    const job = active.current;
    active.current = null;
    job?.cancel();
  }, []);

  const components = hasFormalCertificate ? getCertifiedBoundaryComponents(source, certificate) : null;
  const selection = draft?.selection ?? "all";
  const selected = selection === "all" ? components?.flat() : components?.[selection];
  const analyze = async () => {
    if (!selected?.length || active.current) return;
    const generation = previewSource(document);
    const job = startTopologyPreviewJob({
      kind: "relative-boundary",
      source: { canonical: source.canonical, provenance: source.provenance },
      certificate,
      selection,
    }, generation, () => previewSource(latestDocument.current));
    active.current = job;
    setBusy(true);
    onChange({ selection });
    const outcome = await job.outcome;
    if (active.current !== job) return;
    active.current = null;
    setBusy(false);
    if (!outcome.ok) {
      onChange({ selection, error: outcome.message });
      return;
    }
    const output: unknown = outcome.output;
    if (!isTopologyPreviewOutput(output) || output.kind !== "relative-boundary") {
      onChange({ selection, error: "The analysis returned an invalid result." });
      return;
    }
    const { result } = output;
    onChange(result.status === "exact" && result.value
      ? { selection, result: result.value }
      : { selection, error: result.diagnostics.map(({ message }) => message).join(" ") || "Exact relative homology is unavailable." });
  };

  return (
    <section aria-label="Relative homology" style={{ borderTop: "1px solid #dbe4f0", paddingTop: 8, display: "grid", gap: 6 }}>
      <strong>Relative homology</strong>
      {components?.length ? (
        <>
          <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 6 }}>
            <label>
              Relative to{" "}
              <select value={selection} disabled={busy} onChange={(event) => {
                const value = event.currentTarget.value;
                onChange({ selection: value === "all" ? "all" : Number(value) });
              }}>
                <option value="all">All boundary components</option>
                {components.length > 1 && components.map((edges, index) => (
                  <option value={index} key={edges[0]}>Boundary component {index + 1}</option>
                ))}
              </select>
            </label>
            <button type="button" disabled={busy || !selected?.length} onClick={() => void analyze()}>Analyze relative to boundary</button>
            {busy && <button type="button" onClick={() => {
              const job = active.current;
              active.current = null;
              job?.cancel();
              setBusy(false);
            }}>Cancel analysis</button>}
          </div>
          <div style={{ overflowWrap: "anywhere" }}>Edges in A: {selected?.join(", ")}. Their endpoints are included in A.</div>
          {busy && <div role="status">Computing exact relative homology…</div>}
          {draft?.error && <div role="alert">{draft.error}</div>}
          {draft?.result && (
            <div aria-live="polite" data-testid="topology-boundary-relative-result" style={{ display: "grid", gap: 5 }}>
              {draft.result.groups.map((group) => (
                <div key={group.degree} data-testid={`topology-boundary-relative-h${group.degree}`}>
                  <strong>{`H${group.degree}(X, A; Z) ≅ ${group.notation}`}</strong>
                  {group.generators.map((generator) => (
                    <div key={generator.id} style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 5 }}>
                      <span>{generator.kind === "torsion" ? `Order ${generator.order} representative` : "Free representative"}</span>
                      {generator.representative.coefficients.map(({ coefficient, cellId }) => (
                        <button key={cellId} type="button" onClick={() => onInspectCell(group.degree, cellId)}>{coefficient} · {cellId}</button>
                      ))}
                    </div>
                  ))}
                </div>
              ))}
            </div>
          )}
        </>
      ) : <div>{components ? "This certified surface has no boundary." : "A certified surface with exact cellular data is required."}</div>}
    </section>
  );
};
