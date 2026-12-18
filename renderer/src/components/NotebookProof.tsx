import {useMemo,useState} from "react";
import type {Cell,Result} from "../kernel/mathNotebook";
import {checkClaim} from "../kernel/mathNotebookProof";
import {traceAlgorithm} from "../kernel/algorithmTrace";
import {TraceInspector} from "./AlgorithmExplorer";
import {MathExpressionEditor} from "./MathExpressionEditor";

export function NotebookProof({cell,result}:{cell:Cell;result:Result}) {
  const [open,setOpen]=useState(false);
  const [claim,setClaim]=useState("");
  const [message,setMessage]=useState("");
  const trace=useMemo(()=>{
    if(!open) return null;
    try{return traceAlgorithm(result.input,cell.method,"real");}
    catch{return null;}
  },[open,result,cell.method]);
  return <details onToggle={event=>setOpen(event.currentTarget.open)}>
    <summary>Explore proof and derivation</summary>
    {open&&<>
      <p>{cell.method} · {result.input} → {result.formula}</p>
      <p>Check a polynomial identity by comparing exact rational coefficients.
        {cell.method==="integrate"&&" Use the primitive with zero constant."}
        {cell.method==="factor"&&" This checks the product only."}</p>
      <MathExpressionEditor polynomial label="Proposed result" value={claim}
        onChange={value=>{setClaim(value);setMessage("");}}/>
      <button type="button" onClick={()=>{
        try {setMessage(checkClaim(cell,result,claim).detail);}
        catch(e){setMessage((e as Error).message);}
      }}>Check identity</button>
      <p role="status">{message}</p>
      {trace?<TraceInspector key={trace.traceHash} trace={trace}/>:<p>No native trace available.</p>}
    </>}
  </details>;
}
