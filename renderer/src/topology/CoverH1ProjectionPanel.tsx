import { useEffect, useRef, useState } from "react";
import type { TopologyDocument } from "@math3d/core";
import type { CanonicalTopologyComplex } from "./core/contracts";
import type { ExactCellularChain } from "./core/homology";
import type { CoverH1ProjectionResult } from "./coverH1Projection";
import { isTopologyPreviewOutput } from "./previewOperation";
import type { FundamentalDiagram } from "./types";
import { previewSource, startTopologyPreviewJob } from "./useTopologyPreview";

type Props = {
  base: CanonicalTopologyComplex;
  document: TopologyDocument;
  preview: FundamentalDiagram;
  edges: string[];
};
type Check = { kind: "pending" } | CoverH1ProjectionResult;
const chainText = (terms: ExactCellularChain["coefficients"]) =>
  terms.map(({ cellId, coefficient }) => `${coefficient} · ${cellId}`).join(", ") || "0";

export const CoverH1ProjectionPanel = ({ base, document, preview, edges }: Props) => {
  const active = useRef<ReturnType<typeof startTopologyPreviewJob> | null>(null);
  const latest = useRef(document);
  latest.current = document;
  const [check, setCheck] = useState<{ document: TopologyDocument; preview: FundamentalDiagram; value: Check }>();
  const result = check?.document === document && check.preview === preview ? check.value : undefined;
  useEffect(() => () => {
    const job = active.current;
    active.current = null;
    job?.cancel();
  }, [document, preview]);

  const compute = async () => {
    if (active.current) return;
    let job: ReturnType<typeof startTopologyPreviewJob>;
    try {
      job = startTopologyPreviewJob({ kind: "cover-h1-projection", base, edges }, previewSource(document),
        () => previewSource(latest.current));
    } catch (reason) {
      setCheck({ document, preview, value: { kind: "unavailable", message: reason instanceof Error ? reason.message : String(reason) } });
      return;
    }
    active.current = job;
    setCheck({ document, preview, value: { kind: "pending" } });
    const outcome = await job.outcome;
    if (active.current !== job) return;
    active.current = null;
    const output: unknown = outcome.ok ? outcome.output : null;
    setCheck({ document, preview, value: isTopologyPreviewOutput(output) && output.kind === "cover-h1-projection"
      ? output.result : { kind: "unavailable", message: outcome.ok ? "The worker returned an invalid projection result." : outcome.message } });
  };

  return <section aria-label="Cover projection on integral H₁" style={{ display: "grid", gap: 6 }}>
    <div><button type="button" disabled={result?.kind === "pending"}
      onClick={() => void compute()}>Compute projection on H₁</button></div>
    {result?.kind === "pending" && <div role="status">Computing the integral projection…</div>}
    {result?.kind === "unavailable" && <div role="alert">{result.message}</div>}
    {result?.kind === "exact" && <>
      <div role="status">H₁ of the cover {result.coverGroup} → H₁ of the base {result.baseGroup}</div>
      {result.verifiedFaces > 0 && <div>Verified that all {result.verifiedFaces} lifted face boundaries project to base boundaries.</div>}
      {result.images.length ? <ul aria-label="Projected integral generators" style={{ marginBlock: 4, paddingInlineStart: 20 }}>
        {result.images.map((image) => (
          <li key={image.generatorId} style={{ overflowWrap: "anywhere" }}>
            <strong>{image.generatorId} ↦ {image.coordinates.map(({ generatorId, coefficient, order }) =>
              `${coefficient}${order === undefined ? "" : ` mod ${order}`} · ${generatorId}`).join(", ") || "0"}</strong>
            <details>
              <summary>Inspect signed chains</summary>
              <div>Lifted representative {chainText(image.lifted)}</div>
              <div>Projected representative {chainText(image.projected)}</div>
            </details>
          </li>
        ))}
      </ul> : <div>The cover has no integral H₁ generators.</div>}
    </>}
  </section>;
};
