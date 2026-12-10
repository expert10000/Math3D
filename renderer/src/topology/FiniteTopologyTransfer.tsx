import { useEffect, useRef, useState } from "react";
import { MAX_FINITE_TOPOLOGY_DOCUMENT_BYTES, parseFiniteTopologyDocument, serializeFiniteTopologyDocument, type FiniteTopologyState } from "./finiteTopologyDocument";

export const FiniteTopologyTransfer = ({ state, onImport }: { state: FiniteTopologyState; onImport: (state: FiniteTopologyState) => void }) => {
  const [draft, setDraft] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const sequence = useRef(0);
  useEffect(() => () => { sequence.current++; }, []);
  const importText = (text: string) => {
    try { const imported = parseFiniteTopologyDocument(text); onImport(imported); setDraft(text); setError(null); setNotice("Imported the proposed family. All axioms were checked again."); }
    catch (reason) { setError(reason instanceof Error ? reason.message : String(reason)); setNotice(null); }
  };
  const exported = serializeFiniteTopologyDocument(state);
  return <details data-testid="topology-finite-transfer" style={{ padding: 12, border: "1px solid #cbd5e1", borderRadius: 10, background: "#fff" }}>
    <summary>Import / export finite topology</summary>
    <div style={{ display: "grid", gap: 8, marginTop: 8 }}>
      <p>Share the universe and proposed open sets as versioned JSON. Unfinished families are preserved. Import replaces this exploration; it does not change the CW diagram.</p>
      <label>Import topology file <input aria-label="Import topology file" type="file" accept=".json,application/json" onChange={async (event) => {
        const file = event.target.files?.[0]; event.target.value = "";
        const token = ++sequence.current;
        if (!file) return;
        try {
          if (file.size > MAX_FINITE_TOPOLOGY_DOCUMENT_BYTES) throw new RangeError("Finite-topology files are limited to 64 KiB.");
          const text = await file.text();
          if (token === sequence.current) importText(text);
        } catch (reason) { if (token === sequence.current) { setError(reason instanceof Error ? reason.message : String(reason)); setNotice(null); } }
      }} /></label>
      <label>Import JSON <textarea aria-label="Finite-topology import JSON" rows={6} maxLength={MAX_FINITE_TOPOLOGY_DOCUMENT_BYTES} value={draft} onChange={(event) => { sequence.current++; setDraft(event.target.value); }} style={{ width: "100%", boxSizing: "border-box" }} /></label>
      <button type="button" onClick={() => { sequence.current++; importText(draft); }}>Import JSON</button>
      {error && <div role="alert" data-testid="topology-finite-import-error" style={{ color: "#b91c1c" }}>{error} The current exploration was not changed.</div>}
      <label>Current finite-topology JSON <textarea aria-label="Current finite-topology JSON" readOnly value={exported} rows={8} style={{ width: "100%", boxSizing: "border-box" }} /></label>
      <button type="button" onClick={() => {
        const url = URL.createObjectURL(new Blob([exported], { type: "application/json" }));
        const anchor = document.createElement("a"); anchor.href = url; anchor.download = "finite-topology.math3d-finite-topology.json";
        anchor.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
        setNotice("Exported the current proposed family. Axioms will be checked again when it is imported.");
      }}>Download finite topology</button>
      {notice && <div role="status">{notice}</div>}
    </div>
  </details>;
};
