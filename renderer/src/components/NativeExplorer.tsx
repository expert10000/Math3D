import {useState} from "react";
import {matrixStudy} from "../kernel/nativeExplorer";
import "./NativeExplorer.css";

export const fmt=(n:number)=>String(Number(n.toPrecision(7)));
export const list=(a:readonly number[])=>a.map(fmt).join(", ");
export function MatrixExplorer(){
  const [text,setText]=useState("1 2 3\n2 4 6\n0 0 1"),[tol,setTol]=useState("1e-10");
  const [r,setResult]=useState<ReturnType<typeof matrixStudy>>(),[error,setError]=useState("");
  return <details className="lab-card native-study"><summary>Matrix and SVD Explorer</summary>
    <form onChange={()=>{setResult(undefined);setError("");}} onSubmit={e=>{
      e.preventDefault();
      try{setResult(matrixStudy(text,tol));}catch(e){setError(String(e));}
    }}>
      <label>Matrix · one row per line<textarea rows={4} maxLength={4096} value={text} spellCheck={false}
        onChange={e=>setText(e.target.value)}/></label>
      <label>Relative rank threshold<input type="number" step="any" min="1e-13" max=".999999" required value={tol}
        onChange={e=>setTol(e.target.value)}/></label>
      <button className="lab-run">Decompose matrix</button>
    </form>
    {error&&<p role="alert">{error}</p>}
    {r&&<section aria-live="polite">
      <h4>{r.rows} × {r.columns} · retained singular values</h4>
      {!r.numericalRank&&<p>No retained directions.</p>}
      {r.singularValues.map((s,i)=><details key={i}>
        <summary>σ{i+1} · {fmt(s)} <meter min={0} max={r.singularValues[0]} value={s}/></summary>
        <p>Left vector ({list(r.left[i])})</p><p>Right vector ({list(r.right[i])})</p>
      </details>)}
      <dl><dt>Exact rank over ℚ</dt><dd>{r.exactRank??"Unresolved"}</dd>
        <dt>Numerical rank</dt><dd>{r.numericalRank}</dd>
        <dt>Absolute cutoff</dt><dd>{fmt(r.absoluteThreshold)}</dd>
        <dt>Condition estimate κ₂</dt><dd>{r.conditionEstimate===null?"Rank deficient at cutoff":fmt(r.conditionEstimate)}</dd>
        <dt>Relative reconstruction error</dt><dd>{fmt(r.reconstructionResidual)}</dd>
        <dt>Orthogonality error</dt><dd>{fmt(r.orthogonalityResidual)}</dd></dl>
      {r.exactRank!==null&&r.exactRank!==r.numericalRank&&<p>Some exact directions fell below the numerical cutoff. Try a smaller threshold.</p>}
    </section>}
  </details>;
}
