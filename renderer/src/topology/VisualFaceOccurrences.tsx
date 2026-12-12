import { useState } from "react";
import type { FundamentalDiagramBoundaryHalfEdge as HalfEdge } from "./types";

type Props = {
  attachment: HalfEdge[];
  occurrenceLabel?: string;
  markedOccurrences: ReadonlySet<number>;
  onChange: (attachment: HalfEdge[]) => void;
};

const reverseSign = ({ edgeId, direction }: HalfEdge): HalfEdge => ({
  edgeId,
  direction: direction === 1 ? -1 : 1,
});

export const VisualFaceOccurrences = ({ attachment, occurrenceLabel = "Boundary occurrence", markedOccurrences, onChange }: Props) => {
  const [picked, setPicked] = useState(0);
  const index = Math.min(picked, attachment.length - 1);
  const moveOccurrence = (destination: number) => {
    const next = attachment.slice();
    const [occurrence] = next.splice(index, 1);
    if (!occurrence) return;
    next.splice(destination, 0, occurrence);
    onChange(next);
    setPicked(destination);
  };
  if (!attachment.length) return null;

  return <div style={{ display: "grid", gap: 6 }}>
    <label>{occurrenceLabel}{" "}
      <select value={index} onChange={(event) => setPicked(Number(event.target.value))}>
        {attachment.map(({ edgeId, direction }, i) => <option key={i} value={i}>
          {i + 1}. {edgeId}{direction === -1 ? "⁻¹" : ""}
          {markedOccurrences.has(i) && " · Check join"}
        </option>)}
      </select>
    </label>
    <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
      <button type="button" disabled={index === 0} onClick={() => moveOccurrence(index - 1)}>Move earlier</button>
      <button type="button" disabled={index === attachment.length - 1} onClick={() => moveOccurrence(index + 1)}>Move later</button>
      <button type="button" onClick={() => onChange(attachment.map((token, i) => i === index ? reverseSign(token) : token))}>Reverse occurrence</button>
      <button type="button" onClick={() => onChange(attachment.filter((_, i) => i !== index))}>Remove occurrence</button>
      <button type="button" onClick={() => {
        onChange(attachment.slice().reverse().map(reverseSign));
        setPicked(attachment.length - 1 - index);
      }}>Reverse entire walk</button>
    </div>
  </div>;
};
