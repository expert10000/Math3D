import { useState } from "react";
import { buildFiniteSourceDiagram, type FiniteSourceDraft } from "./finiteSourceAuthoring";
import type { FundamentalDiagram } from "./types";

const examples: Record<FiniteSourceDraft["kind"], FiniteSourceDraft> = {
  cw: { kind: "cw", name: "Authored torus", vertices: "v", edges: "a v v\nb v v", faces: "f: a b a^-1 b^-1" },
  simplicial: { kind: "simplicial", name: "Authored triangle", vertices: "a b c", edges: "", faces: "a b c" },
};
export const FiniteSourceEditor = ({ onApply }: { onApply: (diagram: FundamentalDiagram) => void }) => {
  const [kind, setKind] = useState<FiniteSourceDraft["kind"]>("cw");
  const [drafts, setDrafts] = useState(examples);
  const [error, setError] = useState<string | null>(null);
  const draft = drafts[kind];
  const update = (key: "name" | "vertices" | "edges" | "faces", value: string) => setDrafts((old) => ({ ...old, [kind]: { ...old[kind], [key]: value } }));
  return <details data-testid="topology-finite-source-editor" style={{ border: "1px solid #cbd5e1", borderRadius: 8, padding: 8 }}>
    <summary>Finite CW / simplicial authoring</summary>
    <div style={{ display: "grid", gap: 6, marginTop: 6 }}>
      <label>Finite source kind <select aria-label="Finite source kind" value={kind} onChange={(event) => { setKind(event.target.value as FiniteSourceDraft["kind"]); setError(null); }}>
        <option value="cw">Finite CW complex</option><option value="simplicial">Simplicial complex</option>
      </select></label>
      <label>Complex name <input value={draft.name} maxLength={100} onChange={(event) => update("name", event.target.value)} /></label>
      <label>Vertex identifiers <textarea aria-label="Finite source vertices" value={draft.vertices} maxLength={10000} rows={2} onChange={(event) => update("vertices", event.target.value)} /></label>
      <label>{kind === "cw" ? "Directed edges: edgeId startVertex endVertex" : "Standalone edges: two vertex identifiers per line (optional)"}
        <textarea aria-label="Finite source edges" value={draft.edges} maxLength={30000} rows={3} onChange={(event) => update("edges", event.target.value)} />
      </label>
      <label>{kind === "cw" ? "Faces: faceId: closed signed edge word" : "Oriented triangles: three vertex identifiers per line"}
        <textarea aria-label="Finite source faces" value={draft.faces} maxLength={100000} rows={4} onChange={(event) => update("faces", event.target.value)} />
      </label>
      <div style={{ fontSize: 11 }}>Identifiers begin with a letter and use letters, digits or underscores. CW loops and repeated edge occurrences are allowed; use a^-1 for reversal. Simplicial triangles automatically include their edges. Limits remain 256 cells per dimension and 4096 attachment occurrences.</div>
      <button type="button" onClick={() => {
        try { const diagram = buildFiniteSourceDiagram(draft); onApply(diagram); setError(null); }
        catch (reason) { setError(reason instanceof Error ? reason.message : String(reason)); }
      }}>Apply finite source</button>
      {error && <div role="alert" data-testid="topology-finite-source-error" style={{ color: "#b91c1c" }}>{error} The workspace source was not changed.</div>}
      <div style={{ fontSize: 11 }}>Applying replaces the editable incidence diagram in one undoable change. Its layout is schematic; the worker derives exact algebra from the directed attachments.</div>
    </div>
  </details>;
};
