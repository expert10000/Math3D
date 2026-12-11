import { useRef, useState } from "react";
import type { FundamentalDiagramBoundaryHalfEdge as HalfEdge } from "./types";
import type { VisualAttachmentRepair } from "./visualAttachmentRepairs";

type Props = {
  repairs: VisualAttachmentRepair[];
  preview: { repair: VisualAttachmentRepair; attachment: HalfEdge[] } | null;
  onPreview: (repair: VisualAttachmentRepair | null) => void;
  onStage: () => void;
};

const wordEntry = ({ edgeId, direction }: HalfEdge) => `${edgeId}${direction === -1 ? "⁻¹" : ""}`;

export const VisualAttachmentRepairPanel = ({ repairs, preview, onPreview, onStage }: Props) => {
  const [choice, setChoice] = useState(0);
  const previewButton = useRef<HTMLButtonElement>(null);
  if (!repairs.length) return <p>No supported single edit closes this boundary. Try changing the occurrences by hand.</p>;

  return <div role="group" aria-label="Boundary repair" style={{ display: "grid", gap: 6 }}>
    <label>Repair option{" "}
      <select value={choice} onChange={(event) => {
        setChoice(Number(event.target.value));
        onPreview(null);
      }}>
        {repairs.map((repair, i) => <option key={i} value={i}>
          {repair.kind === "reverse" ? `Reverse occurrence ${repair.index + 1} to ${wordEntry(repair)}` :
            `Insert ${wordEntry(repair)} as occurrence ${repair.index + 1}`}
        </option>)}
      </select>
    </label>
    <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
      <button type="button" ref={previewButton} onClick={() => onPreview(repairs[choice] ?? null)}>Preview repair</button>
      {preview && <>
        <button type="button" onClick={onStage}>Stage repair in draft</button>
        <button type="button" onClick={() => {
          onPreview(null);
          previewButton.current?.focus();
        }}>Discard repair preview</button>
      </>}
    </div>
    <div role="status" style={{ maxHeight: 100, overflow: "auto", overflowWrap: "anywhere" }}>
      {preview && <>
        <strong>Preview · closed walk</strong>{" · "}
        {preview.attachment.map((token, index) => <span key={index}>
          {index > 0 && " "}
          {index === preview.repair.index ? <mark>{wordEntry(token)}</mark> : wordEntry(token)}
        </span>)}
      </>}
    </div>
  </div>;
};
