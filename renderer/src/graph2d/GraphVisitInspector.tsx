import {useEffect,useRef,useState} from "react";
import {inspectGraphVisit,type Graph2DDocument,type Graph2DProbe,type VisitRequest} from "@math3d/core";
type Reply=ReturnType<typeof inspectGraphVisit>;
const fmt=(x:number|null|undefined)=>x==null?"Unavailable":String(+x.toPrecision(7));

export function GraphVisitInspector({document,objectId,initial,kind,select}:{
  document:Graph2DDocument; objectId:string; initial:number; kind:string; select:(probe:Graph2DProbe)=>void
}){
  const [coordinate,edit]=useState(String(initial)),[branch,choose]=useState("");
  const [reply,show]=useState<Reply>(),[error,warn]=useState("");
  const worker=useRef<Worker|null>(null),generation=useRef(0);
  useEffect(()=>()=>{generation.current++;worker.current?.terminate();},[]);
  const visit=reply?.visit;
  const cancel=()=>{generation.current++;worker.current?.terminate();show(r=>r&&({...r,visit:null}));warn("");};
  return <details className="graph2d-inspector-more"><summary>Inspect curve visit</summary>
    <form onSubmit={e=>{
      e.preventDefault();cancel();
      const ticket=generation.current;
      const request:VisitRequest={objectId,coordinate:Number(coordinate),branch};
      const receive=(response:Reply|{error:string})=>{
        if(ticket!==generation.current)return;
        worker.current?.terminate();
        if("error" in response){warn(response.error);return;}
        show(response);
        const v=response.visit;
        if(!v){warn(response.paths.length?"Select a sampled walk.":"No regular walk found.");return;}
        select({objectId,x:v.x,y:v.y,...(kind==="implicit"?{}:{parameter:v.coordinate})});
      };
      try{
        const w=new Worker(new URL("./graph2dFunctionInspectorWorker.ts",import.meta.url),{type:"module"});
        worker.current=w;
        w.onmessage=e=>receive(e.data);
        w.onerror=()=>receive({error:"Visit worker failed."});
        w.postMessage({document,visit:request});
      }catch{
        try{receive(inspectGraphVisit(document,request));}catch(e){warn(String(e));}
      }
    }}>
      {reply?.paths.length?<label>Walk<select value={branch} onChange={e=>{cancel();choose(e.target.value);}}>
        <option value="">Choose walk</option>{reply.paths.map(p=><option key={p.key} value={p.key}>{p.walk} · samples 0–{p.last}</option>)}
      </select></label>:null}
      <label>{kind==="polar"?"Angle θ (rad)":kind==="implicit"?"Sample coordinate":"Parameter t"}
        <input required type="number" step="any" value={coordinate} onChange={e=>{cancel();edit(e.target.value);}}/></label>
      <button>Inspect visit</button>
    </form>
    {error&&<p role="status">{error}</p>}
    {visit&&<div aria-live="polite">
      <table><thead><tr><th>{visit.kind}</th><th>x</th><th>y</th></tr></thead>
      <tbody><tr aria-current="true"><td>{fmt(visit.coordinate)}</td><td>{fmt(visit.x)}</td><td>{fmt(visit.y)}</td></tr></tbody></table>
      <p>Unit tangent {visit.tangent?fmt(visit.tangent.x)+", "+fmt(visit.tangent.y):"unavailable"} · dy/dx {fmt(visit.slope)}</p>
      <p>Speed {fmt(visit.speed)} · Curvature {fmt(visit.curvature)}</p>
      {"walk" in visit&&<p>Sampled walk {visit.walk} · segment {visit.segment} + {fmt(visit.local)} · gradient tangent oriented with walk · residual {fmt(visit.residual)}</p>}
    </div>}
  </details>;
}
