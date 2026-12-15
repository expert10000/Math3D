import { useMemo, useState } from "react";
import { prepareMathExpressionWithPortableAst, type MathExpressionProfile } from "@math3d/core";

/** Read-only, per-dialog opt-in. Never writes the portable text back into the authored expression. */
export function MathematicalPortableInspector({source,profile,variables}: {
  source:string; profile:Extract<MathExpressionProfile,"graph"|"real">; variables:readonly string[];
}) {
  const [enabled,setEnabled]=useState(false);
  const bridge=useMemo(()=>enabled?prepareMathExpressionWithPortableAst(source,profile,variables,true):null,
    [enabled,source,profile,variables]);
  return <section className="graph2d-preview-inspector math3d-portable-inspector" aria-label="Portable mathematical AST">
    <label><input type="checkbox" checked={enabled} onChange={event=>setEnabled(event.target.checked)}/> Inspect portable AST (experimental)</label>
    {bridge && <>
      <p role="status">{bridge.mode==="portable-inspection"?"Portable AST available · legacy numerical preview":bridge.mode==="invalid"?"Invalid legacy expression":"Legacy fallback"}{bridge.reason?": "+bridge.reason:""}</p>
      {bridge.portable && <details open><summary>Translated mathematical expression</summary>
        <pre>{bridge.portable.text}</pre>
        <details><summary>AST JSON</summary><pre>{JSON.stringify(bridge.portable.ast,null,2)}</pre></details>
        <details><summary>LaTeX source</summary><pre>{bridge.portable.latex}</pre></details>
        <small>Legacy numeric literals are approximate. Inspection does not change saved formulas or evaluation.</small>
      </details>}
    </>}
  </section>;
}
