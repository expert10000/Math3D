import {recordStudy} from "../kernel/studyHistory";
import {useState,useMemo} from "react";
import {movingSection,torusControl,replayExperiment,saveExperiment} from "../projects/geometryExperiment";

function download(raw:string,name:string){
  const a=document.createElement("a");
  a.href=URL.createObjectURL(new Blob([raw],{type:"application/json"}));
  a.download=name+".math3d.json";a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
}
export function GeometryExperiments(){
  const [height,setHeight]=useState(1);
  const [index,setIndex]=useState(0);
  const section=useMemo(()=>movingSection(height,index),[height,index]);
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
      if("surface" in restored)select([...runs,restored]);
      else {setHeight(restored.data.plane.c);setIndex(restored.data.probe?.index??0);}
      recordStudy("Offline replay",restored.data.kind,restored.data,"matched");
      setMessage("Offline replay matched the saved Project.");
    }catch(e){setMessage(String(e));}
  }
  return <details className="lab-card"><summary>Geometry studies · Torus and moving section</summary>
    <form onSubmit={e=>{e.preventDefault();try{
        const run=torusControl(Number(major),Number(minor));select([...runs,run]);
        const {map,...summary}=run.data;
        recordStudy("Atlas torus",{major,minor},summary,Object.values(summary.checks).every(Boolean)?"passed":"failed");
      }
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
    <h4>Moving section · z = 5 − x² − y²</h4>
    <label>Plane z = {height}<input type="range" min={-4} max={8} step={.05} value={height}
      onChange={e=>{setHeight(Number(e.target.value));setIndex(0);setMessage("");}}/></label>
    <SectionView data={section.data} select={setIndex}/>
    <button type="button" onClick={()=>{download(saveExperiment(section),"section");
      recordStudy("Moving section",{height,index},{kind:section.data.section,radius:section.data.radius,probe:section.data.probe},"exported");}}>Save section Project</button>
    <label>Replay offline<input type="file" accept=".json" onChange={e=>{const f=e.target.files?.[0];if(f)void replay(f);e.target.value="";}}/></label>
    <p role="status">{message}</p>
  </details>;
}

function SectionView({data:d,select}:{data:ReturnType<typeof movingSection>["data"];select:(i:number)=>void}){
  const [yaw,setYaw]=useState(0);
  const c=d.plane.c;
  const project=([x,y,z]:number[])=>{
    const a=x*Math.cos(yaw)-y*Math.sin(yaw),b=x*Math.sin(yaw)+y*Math.cos(yaw);
    return [120+22*(a-.55*b),110+9*b-11*z];
  };
  const plane=[[-3,-3,c],[3,-3,c],[3,3,c],[-3,3,c]];
  return <>
    <p>{d.section} · {d.radius===null?"No intersection": "radius "+d.radius.toPrecision(5)+" · area "+d.area!.toPrecision(5)}</p>
    <label>Rotate world view<input type="range" min={0} max={6.28} step={.02} value={yaw}
      onChange={e=>setYaw(Number(e.target.value))}/></label>
    {d.probe&&<p>Probe {d.probe.index} · XYZ ({d.probe.world.map(v=>v.toPrecision(5)).join(", ")})</p>}
    {d.section==="circle"&&<label>Section sample<input type="range" min={0} max={127} value={d.probe!.index}
      onChange={e=>select(Number(e.target.value))}/></label>}
    <svg viewBox="0 0 436 218" width="100%" aria-label="World surface and linked XY section">
      <text x="12" y="16" fill="currentColor">World XYZ</text>
      {Array.from({length:17},(_,j)=>{
        const y=(j-8)/4;
        const curve=Array.from({length:41},(_,i)=>{const x=(i-20)/8;return project([x,y,5-x*x-y*y]);});
        return <polyline points={curve.join(" ")} key={j} stroke="currentColor" opacity={.35} fill="none"/>;
      })}
      <polygon points={plane.map(project).join(" ")} fill="#0891b2" fillOpacity=".16" stroke="#0891b2"/>
      {d.contour.length>1&&<polygon points={d.contour.map(project).join(" ")} fill="none" stroke="#ea7a22" strokeWidth={3}/>}
      {d.section==="point"&&<circle cx={120} cy={55} r={4} fill="#ea7a22"/>}
      <text x="261" y="16" fill="currentColor">XY · z = {c}</text>
      <path d="M253 110H427M340 23V197" stroke="currentColor" opacity=".4"/>
      {d.radius!==null&&<circle cx={340} cy={110} r={d.radius===0?3:d.radius*27}
        stroke="#ea7a22" strokeWidth={2} fill="#ea7a22" fillOpacity={d.radius===0?1:.13}/>}
      {d.probe&&<>
        <circle cx={project(d.probe.world)[0]} cy={project(d.probe.world)[1]} r={4} fill="#0f988c"/>
        <circle cx={340+27*d.probe.xy[0]} cy={110-27*d.probe.xy[1]} r={4} fill="#0f988c"/>
      </>}
      {d.section==="circle"&&<rect x={250} y={20} width={180} height={180} fill="transparent"
        style={{cursor:"crosshair",touchAction:"none"}} onPointerDown={e=>e.currentTarget.setPointerCapture(e.pointerId)}
        onPointerMove={e=>{if(e.buttons!==1)return;
          const b=e.currentTarget.getBoundingClientRect();
          select((Math.round(Math.atan2(b.top+b.height/2-e.clientY,e.clientX-b.left-b.width/2)*64/Math.PI)+128)%128);
        }}/>}
    </svg>
  </>;
}
