import {useState} from "react";
import type {Workbook} from "@math3d/workbook";
import {typedExample,typedWorkbook} from "../kernel/mathTypedNotebook";

export function TypedNotebook({onWorkbook}:{onWorkbook?:(book:Workbook)=>void}){
  const [source,edit]=useState(JSON.stringify(typedExample,null,2));
  const [book,setBook]=useState<Workbook>();
  const [error,setError]=useState("");
  return <details>
    <summary>Typed cells · exact systems and primitives</summary>
    <p>Use earlier cell names and quoted integers. Assumptions apply to all following cells.</p>
    <textarea aria-label="Typed notebook JSON" rows={12} style={{width:"100%"}} maxLength={131072}
      value={source} onChange={e=>{edit(e.target.value);setBook(undefined);setError("");}}/>
    <button type="button" onClick={()=>{
      try{setBook(typedWorkbook(JSON.parse(source)));setError("");}
      catch(e){setBook(undefined);setError(String(e));}
    }}>Check cells</button>
    {error&&<p role="alert">{error}</p>}
    {book&&<>{onWorkbook&&<button type="button" onClick={()=>onWorkbook(book)}>Open in Workbook</button>}
      {book.stages.flatMap(s=>s.blocks).map(b=><pre key={b.id} style={{whiteSpace:"pre-wrap",overflowWrap:"anywhere"}}>{b.text}</pre>)}</>}
  </details>;
}
