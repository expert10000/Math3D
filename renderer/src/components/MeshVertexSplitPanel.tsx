import { useLayoutEffect, useState } from "react";
import type { MeshVertexFanIndex } from "../mesh/meshVertexSplit";

export type MeshVertexSplitControls = {
  candidates?: readonly number[];
  vertex?: number;
  fans?: readonly [number, number];
  movedFan?: MeshVertexFanIndex;
  error?: string;
  onSelect: (vertex: number | null) => void;
  onChooseFan: (fan: MeshVertexFanIndex) => void;
  onApply: () => void;
};

const PAGE_SIZE = 32;

export function MeshVertexSplitPanel({ controls }: { controls: MeshVertexSplitControls }) {
  const { candidates, vertex, fans, movedFan, error, onSelect, onChooseFan, onApply } = controls;
  const [page, setPage] = useState(0);
  useLayoutEffect(() => setPage(0), [candidates]);
  if (!candidates?.length) return null;
  const start = page * PAGE_SIZE;
  const end = Math.min(start + PAGE_SIZE, candidates.length);

  return <details data-testid="mesh-topology-vertex-split">
    <summary>Inspect nonmanifold vertices</summary>
    <ul style={{ maxHeight: 160, overflow: "auto", paddingInlineStart: 20 }}>
      {candidates.slice(start, end).map(candidate => <li key={candidate}>
        <button type="button" aria-pressed={candidate === vertex} onClick={() => onSelect(candidate)}>v{candidate}</button>
      </li>)}
    </ul>
    {candidates.length > PAGE_SIZE && <div>
      <button type="button" disabled={page === 0} onClick={() => setPage(page - 1)}>Previous vertices</button>{" "}
      {start + 1}–{end} of {candidates.length.toLocaleString()}{" "}
      <button type="button" disabled={end >= candidates.length} onClick={() => setPage(page + 1)}>Next vertices</button>
    </div>}
    {vertex !== undefined && <>
      {error && <p role="alert">{error}</p>}
      {fans && movedFan !== undefined && <fieldset>
        <legend>Fan to move to a duplicate of v{vertex}</legend>
        {([0, 1] as const).map(fan => <button key={fan} type="button" aria-pressed={fan === movedFan}
          onClick={() => onChooseFan(fan)}>Fan {fan + 1} · {fans[fan].toLocaleString()} faces</button>)}
        <p>Violet faces will use the duplicate vertex. The two fans keep the same coordinates.</p>
        <button type="button" onClick={onApply}>Split shared vertex</button>
      </fieldset>}
      <button type="button" onClick={() => onSelect(null)}>Clear vertex preview</button>
    </>}
  </details>;
}
