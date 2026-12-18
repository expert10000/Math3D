import {useState} from "react";
import {torusControl,replayExperiment,saveExperiment} from "../projects/geometryExperiment";

function download(raw:string,name:string){
  const a=document.createElement("a");
  a.href=URL.createObjectURL(new Blob([raw],{type:"application/json"}));
  a.download=name+".math3d.json";a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
}
export function GeometryExperiments(){
  const [major,setMajor]=useState("3"),[minor,setMinor]=useState("1");
  const [runs,setRuns]=useState<ReturnType<typeof torusControl>[]>([]),[message,setMessage]=useState("");
  const run=runs.at(-1),d=run?.data;
  const select=(next:typeof runs)=>{
    setRuns(next.slice(-8));setMessage("");
    const last=next.at(-1)!.data;
    setMajor(String(last.R));setMinor(String(last.r));
  };
  async function replay(file:File){
    try{
      if(file.size>8*1024*1024)throw Error("Maximum file size is 8 MiB.");
      const restored=replayExperiment(await file.text());
      select([...runs,restored]);setMessage("Offline replay matched the saved Project.");
    }catch(e){setMessage(String(e));}
  }
  return <details className="lab-card"><summary>Geometry studies · Atlas torus</summary>
    <form onSubmit={e=>{e.preventDefault();try{select([...runs,torusControl(Number(major),Number(minor))]);}
      catch(e){setMessage(String(e));}}}>
      <label>Major radius R<input required type="number" step="any" value={major} onChange={e=>setMajor(e.target.value)}/></label>
      <label>Tube radius r<input required type="number" step="any" value={minor} onChange={e=>setMinor(e.target.value)}/></label>
      <button>Compute torus</button>
      <button type="button" disabled={runs.length<2} onClick={()=>select(runs.slice(0,-1))}>Undo run</button>
    </form>
    {d&&run&&<>
      <p>Computed R = {d.R}, r = {d.r} · {d.orientation} · χ = {d.topology.chi} · genus {d.topology.genus}</p>
      <p>Outer K {d.map[0].K.toPrecision(6)} · inner K {d.map[8].K.toPrecision(6)}</p>
      <table><thead><tr><th>Measure</th><th>Reference</th><th>Mesh</th></tr></thead><tbody>
        <tr><th>Area</th><td>{d.area.toPrecision(7)}</td><td>{d.meshArea.toPrecision(7)}</td></tr>
        <tr><th>Volume</th><td>{d.volume.toPrecision(7)}</td><td>{d.meshVolume.toPrecision(7)}</td></tr>
      </tbody></table>
      <p>{Object.entries(d.checks).map(([k,v])=>k+" "+(v?"✓":"failed")).join(" · ")}</p>
      {(["K","H"] as const).map(f=><svg key={f} viewBox="0 0 340 66" width="100%" aria-label={f+" signed map"}>
        <text fill="currentColor" x={0} y={16}>{f}</text>
        {d.map.map((p,i)=><rect key={i} x={24+(i%17)*18} y={Math.floor(i/17)*3.8} width={18} height={4}
          fill={Math.abs(p[f])<1e-12?"#cbd5e1":p[f]>0?"#0f988c":"#ca6e36"}><title>{p.uv.join(", ")} · {p[f]}</title></rect>)}
      </svg>)}
      <small>Teal positive · orange negative · grey zero · 17 × 17 samples</small>
      <button type="button" onClick={()=>download(saveExperiment(run),"torus")}>Save torus Project</button>
    </>}
    <label>Replay offline<input type="file" accept=".json" onChange={e=>{const f=e.target.files?.[0];if(f)void replay(f);e.target.value="";}}/></label>
    <p role="status">{message}</p>
  </details>;
}
