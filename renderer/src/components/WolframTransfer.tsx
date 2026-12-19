import {useState} from "react";
import {fieldTransfers} from "../kernel/wolframField";
import {stageLabDraft} from "../kernel/labDraft";

export function WolframTransfer({onGraph}:{onGraph?:()=>void}){
  const [data,setData]=useState<ReturnType<typeof fieldTransfers>>(),[message,setMessage]=useState("");
  async function load(file:File){
    setData(undefined);
    try{
      if(file.size>65536)throw Error("Receipt too large.");
      const record=JSON.parse(await file.text());
      if(record?.schemaVersion!==1||record.name!=="field-transfer")throw Error("Expected field-transfer.json.");
      setData(fieldTransfers(record.result.wire));
      setMessage("Native checked · D(1/x) on [−4,4] excluding zero · ∇(x²+y²+z²) · F = (−y,x,0)");
    }catch(e){setMessage(String(e));}
  }
  return <details className="lab-card"><summary>Wolfram · Graph and Field Explorer</summary>
    <label>Open field-transfer.json<input type="file" accept=".json" onChange={e=>{
      const file=e.target.files?.[0];if(file)void load(file);e.target.value="";
    }}/></label>
    <p role="status">{message}</p>
    {data&&onGraph&&<>
      {(["derivative","divergence"] as const).map(k=><button type="button" key={k}
        onClick={()=>{stageLabDraft("graph",data[k]);onGraph();}}>Review {k} in Graph · {data[k].formula}</button>)}
      {(["gradient","curl"] as const).map(k=><button type="button" key={k}
        onClick={()=>{stageLabDraft("graph",{field:data[k],formula:k,jobId:data[k].identity.id});onGraph();}}>
        Open {k} in Field Explorer</button>)}
    </>}
  </details>;
}
