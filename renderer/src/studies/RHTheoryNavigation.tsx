import { useState } from "react";
import { rhProofExplorerLinks, type RHProofExplorerReference, type RHStudyState } from "@math3d/core";
import { readRHTheorySnapshot } from "./rhTheoryAdapter";

export function RHTheoryNavigation({ state, pinned, bind }: {
  state: RHStudyState; pinned?: RHProofExplorerReference; bind: (pin: RHProofExplorerReference) => void;
}) {
  const [nodes, setNodes] = useState<ReturnType<typeof readRHTheorySnapshot>>(null);
  const [selected, select] = useState("");
  const [message,setMessage] = useState("");
  const current = nodes?.find(item => item.reference.checksum === selected);
  const reference = current?.reference ?? pinned;
  const name = (pin: RHProofExplorerReference) => pin.declaration?.name ?? pin.chapterId;
  const links = reference && rhProofExplorerLinks(reference);
  return <section aria-label="RH Theory Study navigation" className="rhw-reading">
    <h3>Theory Study and evidence</h3>
    <p>Open an authorized read-only Theory Study snapshot. Dependency links are the relationships declared in that snapshot.</p>
    <label>Open theory snapshot <input type="file" accept=".json" onChange={async event => {
      const file = event.target.files?.[0];
      event.target.value = "";
      if (!file) return;
      try {
        const next = file.size <= 512_000 && readRHTheorySnapshot(JSON.parse(await file.text()));
        if (!next) throw Error();
        setNodes(next); select(next[0].reference.checksum); setMessage("");
      } catch { setMessage("The file is missing a valid pinned theory snapshot."); }
    }} /></label>
    {message && <p role="alert">{message}</p>}
    {nodes && <label>Chapter or declaration <select value={selected} onChange={event => select(event.target.value)}>
      {nodes.map(node => <option key={node.reference.checksum} value={node.reference.checksum}>{name(node.reference)}</option>)}
    </select></label>}
    {reference && links && <>
      <p>{reference.repository} · {reference.revision} · volume {reference.volume} · {reference.chapterId}</p>
      <p><a href={links.lean} target="_blank" rel="noreferrer">Pinned Lean source</a>{" · "}
        <a href={links.certificate} target="_blank" rel="noreferrer">Archived chapter evidence</a></p>
      <button onClick={() => bind(reference)}>Bind declaration to experiment</button>
    </>}
    {current && <><h4>Declared prerequisites</h4>{current.prerequisites.length ? current.prerequisites.map(id =>
      <button key={id} onClick={() => select(id)}>{name(nodes!.find(item => item.reference.checksum === id)!.reference)}</button>)
      : <p>No prerequisites listed in this snapshot.</p>}</>}
    <dl><dt>Numerical observation</dt><dd>Native binary64 samples{state.precisionProbe || state.precisionGrid ? " and decimal provider output" : ""}.</dd>
      <dt>Interval certification</dt><dd>Use the exact bounds and provider in a successful Arb receipt.</dd>
      <dt>Archived proof evidence</dt><dd>{reference ? "Pinned reference available." : "No pinned reference selected."}</dd>
      <dt>Fresh Lean verification</dt><dd>NOT_RUN</dd></dl>
  </section>;
}
