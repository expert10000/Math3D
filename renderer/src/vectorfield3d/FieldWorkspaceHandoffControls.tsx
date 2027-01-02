import { useEffect, useRef, useState } from "react";
import type { VectorField3DDocument } from "@math3d/core";
import { fieldHandoffDestinations, prepareFieldWorkspaceHandoff, restoreFieldWorkspaceHandoff,
  type FieldHandoffContext, type FieldHandoffDestination } from "./fieldWorkspaceHandoff";
import { downloadGraph2DResultJson } from "../graph2d/downloadGraph2DResultJson";

const labels = ["Graphs", "Curves", "Surfaces", "Mesh", "Volume", "Kernel Lab"];
export function FieldWorkspaceHandoffControls({ document, context, onRestore }: {
  document: VectorField3DDocument; context: FieldHandoffContext;
  onRestore: (document: VectorField3DDocument) => void;
}) {
  const [destination, setDestination] = useState<FieldHandoffDestination>("graph2d");
  const [message, setMessage] = useState("");
  const request = useRef(0);
  const latest = useRef({ document, context, onRestore });
  useEffect(() => { latest.current = { document, context, onRestore }; }, [document, context, onRestore]);
  useEffect(() => () => { request.current++; }, []);
  return <details className="fex-analysis"><summary>Cross-module return selection</summary>
    <label>Destination <select value={destination}
      onChange={event => setDestination(event.target.value as FieldHandoffDestination)}>
      {fieldHandoffDestinations.map((module, index) => <option key={module} value={module}>{labels[index]}</option>)}
    </select></label>
    <button type="button" onClick={() => downloadGraph2DResultJson("field-workspace-return.json",
      prepareFieldWorkspaceHandoff(document, destination, context))}>Export return selection</button>
    <label>Restore return selection <input type="file" accept=".json" onChange={event => {
      const file = event.target.files?.[0]; event.target.value = "";
      if (!file) return;
      const ticket = ++request.current;
      if (file.size > 256 * 1024) { setMessage("The return selection exceeds 256 KiB."); return; }
      void file.text().then(text => {
        if (ticket !== request.current) return;
        const active = latest.current;
        active.onRestore(restoreFieldWorkspaceHandoff(active.document, JSON.parse(text), active.context));
        setMessage("Exact return selection restored.");
      }).catch(error => {
        if (ticket === request.current) setMessage(error instanceof Error ? error.message : String(error));
      });
    }} /></label>
    {message && <p role="status">{message}</p>}
  </details>;
}
