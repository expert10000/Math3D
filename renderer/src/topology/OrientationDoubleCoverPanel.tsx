import { useState } from "react";
import type { TopologyObject, TopologyResult } from "./core/contracts";
import type { SurfaceClassificationReport } from "./core/surfaceClassification";
import { orientationDoubleCoverUnavailableReason, previewOrientationDoubleCover } from "./orientationDoubleCover";
import type { FundamentalDiagram } from "./types";

type Props = {
  source: TopologyObject;
  certificate: TopologyResult<SurfaceClassificationReport>;
  hasFormalCertificate: boolean;
  onApply: (diagram: FundamentalDiagram) => void;
};

export const OrientationDoubleCoverPanel = ({ source, certificate, hasFormalCertificate, onApply }: Props) => {
  const [preview, setPreview] = useState<ReturnType<typeof previewOrientationDoubleCover>>();
  const reason = hasFormalCertificate
    ? orientationDoubleCoverUnavailableReason(source, certificate)
    : "A current connected surface certificate is required.";
  const ready = reason === null && preview?.kind === "ready" ? preview.diagram : null;

  return <section aria-label="Orientation double cover" style={{ borderTop: "1px solid #dbe4f0", paddingTop: 8, display: "grid", gap: 6 }}>
    <strong>Orientation double cover</strong>
    <div><button type="button" disabled={reason !== null}
      onClick={() => setPreview(previewOrientationDoubleCover(source, certificate))}>Preview orientation double cover</button></div>
    {reason && <div>{reason}</div>}
    {!reason && preview?.kind === "unavailable" && <div role="alert">{preview.reason}</div>}
    {ready && <>
      <div role="status" data-testid="topology-orientation-cover-counts">
        {ready.vertices.length} vertices · {ready.edges.length} edges · {ready.faces.length} faces
      </div>
      <div>Apply replaces the editable source in one undoable edit. Algebra View then checks the cover.</div>
      <div><button type="button" onClick={() => onApply(ready)}>Apply orientation double cover</button></div>
    </>}
  </section>;
};
