import React,{useEffect,useRef,useState,useSyncExternalStore} from "react";
import {archive,auditReceipt} from "../kernel/mathArchive";
import {readLab} from "../kernel/kernelLab";
import {runJourney,type Receipt} from "../kernel/mathJourney";
import {runtimeSnapshot,subscribeRuntime} from "../kernel/mathPreferences";

export function ReproducibilityDashboard(){
  const {inventory,policy}=useSyncExternalStore(subscribeRuntime,runtimeSnapshot,runtimeSnapshot);
  const [items,setItems]=useState<Receipt[]>([]),[lab,setLab]=useState(0),[message,setMessage]=useState("");
  const job=useRef<AbortController|null>(null);
  useEffect(()=>{
    function refresh(){
      job.current?.abort();
      try{setItems(archive(localStorage));setLab(readLab(localStorage).length);setMessage("");}
      catch(e){setItems([]);setMessage(String(e));}
    }
    refresh();window.addEventListener("journey-saved",refresh);window.addEventListener("storage",refresh);
    return ()=>{job.current?.abort();window.removeEventListener("journey-saved",refresh);window.removeEventListener("storage",refresh);};
  },[]);
  async function replay(item:Receipt){
    const p=item.journey.policy;
    if((["offline","openSource","exact","highPrecision","verify"] as const).some(k=>policy[k]&&!p[k]))
      return setMessage("Current runtime restrictions prevent replay");
    job.current?.abort();
    const c=new AbortController();job.current=c;
    const snapshot=runtimeSnapshot();
    setMessage("Replaying…");
    try{
      await runJourney(item.journey,{inventory,bridge:window.mathExecution,signal:c.signal,replay:item.manifest,
        current:()=>snapshot===runtimeSnapshot()?item.manifest.sourceHash:null});
      setMessage("Replay matched · "+item.manifest.sourceHash);
    }catch(e){if(job.current===c)setMessage(c.signal.aborted?"Cancelled":String(e));}
  }
  return <section className="kernel-lab" aria-label="Reproducibility dashboard"><article className="lab-card">
    <h3>Reproducibility</h3><p>{items.length} saved journeys · {lab} saved Lab runs</p>
    <p>Save a completed journey to keep its receipt. Up to ten recent receipts are retained locally.</p>
    <p role="status">{message}</p><button type="button" onClick={()=>job.current?.abort()}>Cancel replay</button>
    </article><div>{items.map((item,i)=>{
      const {checked,status}=auditReceipt(item,inventory);
      return <article className="lab-card" key={i}><h4>{item.manifest.backend} {item.manifest.backendVersion} · {status}</h4>
        <p>Revision {item.journey.revision} · {checked} checked operations · {item.records.length} steps</p>
        <code>{item.manifest.sourceHash}</code>
        <p>{item.journey.outputs.join(", ")}</p>
        <button type="button" disabled={status!=="Ready to replay"} onClick={()=>void replay(item)}>Replay receipt</button>
        <a download="receipt.json" href={"data:application/json,"+encodeURIComponent(JSON.stringify(item))}>Export receipt</a>
      </article>;
    })}</div></section>;
}
