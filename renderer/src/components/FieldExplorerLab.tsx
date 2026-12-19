import {useEffect,useRef,useState} from "react";
import {fieldProbe,refinedProbe,type FieldInput,type FieldResult} from "../kernel/fieldStudy";
import {fieldStudyClient,type FieldDelivery} from "../kernel/fieldStudyClient";
import type {ProjectReply,ProjectTask} from "../workers/fieldProjectWorker";
import {recordStudy} from "../kernel/studyHistory";

const fmt=(x:number)=>Number(x.toPrecision(7)).toString();
const initial:FieldInput={n:32,domain:"square",orientation:1};
function FieldMap({result,index,select}:{result:FieldResult;index:number;select:(index:number)=>void}){
  const canvas=useRef<HTMLCanvasElement>(null);
  const [errors,setErrors]=useState(false),[draw,setDraw]=useState(0);
  const {grid:g}=result,rows=g.n-1,p=fieldProbe(result,index);
  const scale=errors?g.maxError:1.02;
  useEffect(()=>{
    const context=canvas.current?.getContext("2d");
    if(!context)return;
    const start=performance.now(),image=context.createImageData(g.width,rows);
    for(let i=0;i<g.size;i++){
      const v=(errors?g.values[i]-g.exact[i]:g.values[i])/scale;
      const offset=4*((rows-1-Math.floor(i/g.width))*g.width+i%g.width);
      const color=v>=0?[4,116,123]:[178,65,21],t=Math.min(1,Math.abs(v));
      for(let k=0;k<3;k++)image.data[offset+k]=245*(1-t)+color[k]*t;
      image.data[offset+3]=255;
    }
    context.putImageData(image,0,0);
    setDraw(performance.now()-start);
  },[g,errors,scale,rows]);
  function probe(e:React.PointerEvent<HTMLCanvasElement>){
    const b=e.currentTarget.getBoundingClientRect();
    const cell=(value:number,n:number)=>Math.max(0,Math.min(n-1,Math.floor(value*n)));
    select(cell((b.bottom-e.clientY)/b.height,rows)*g.width+cell((e.clientX-b.left)/b.width,g.width));
  }
  const x=(i:number)=>20+360*(i+.5)/g.width,y=(v:number)=>90-76*v/scale;
  const profile=Array.from({length:g.width},(_,i)=>{
    const k=p.row*g.width+i;
    return [x(i),y(errors?g.values[k]-g.exact[k]:g.values[k])].join(",");
  });
  return <div className="lab-field-grid">
    <article>
      <h3>{errors?"Signed error":"Numerical solution"} · interior nodes</h3>
      <div className="lab-field-map">
        <canvas aria-label="Poisson field" ref={canvas} width={g.width} height={rows}
          onPointerDown={e=>{e.currentTarget.setPointerCapture(e.pointerId);probe(e);}}
          onPointerMove={e=>{if(e.buttons===1)probe(e);}}/>
        <i style={{left:(p.column+.5)*100/g.width+"%",bottom:(p.row+.5)*100/rows+"%"}}/>
      </div>
      <div className="lab-field-scale"><span>−{fmt(scale)}</span><span>0</span><span>+{fmt(scale)}</span></div>
      <label><input type="checkbox" checked={errors} onChange={e=>setErrors(e.target.checked)}/> Show signed error</label>
      <p>Drag on the map or move the sliders. Canvas update {draw.toFixed(2)} ms.</p>
    </article>
    <article>
      <h3>Row profile · v = {fmt(p.v)}</h3>
      <svg viewBox="0 0 400 180" role="img" aria-label="Selected field row">
        <path stroke="currentColor" opacity=".45" d="M20 10V170M20 90H380"/>
        <polyline stroke="var(--arch-accent)" fill="none" strokeWidth="2" points={profile.join(" ")}/>
        <circle cx={x(p.column)} cy={y(errors?p.error:p.value)} r={5} fill="#e07b2d"/>
      </svg>
      <label>Column<input type="range" min={0} max={g.width-1} value={p.column}
        onChange={e=>select(p.row*g.width+Number(e.target.value))}/></label>
      <label>Row<input type="range" min={0} max={rows-1} value={p.row}
        onChange={e=>select(Number(e.target.value)*g.width+p.column)}/></label>
      <p>Vertex {p.vertex} · XYZ ({p.xyz.map(fmt).join(", ")})</p>
      <p>u = {fmt(p.u)} · v = {fmt(p.v)}</p>
      <dl>
        <dt>Solution</dt><dd>{fmt(p.value)}</dd><dt>Exact</dt><dd>{fmt(p.exact)}</dd>
        <dt>Signed error</dt><dd>{fmt(p.error)}</dd>
        <dt>Maximum error</dt><dd>{fmt(g.maxError)}</dd>
        <dt>Relative residual</dt><dd>{fmt(g.relativeResidual)}</dd>
      </dl>
      <p>{g.size.toLocaleString()} unknowns · {g.nonzeros.toLocaleString()} nonzeros · {g.iterations} CG iterations</p>
    </article>
  </div>;
}

function IntegralTable({identities:r}:{identities:FieldResult["identities"]}){
  return <article>
    <h3>Integral identities · {r.orientation===1?"outward sphere, upward disk, counterclockwise rim":"inward sphere, downward disk, clockwise rim"}</h3>
    <p>Sphere field F = (x, y, z). Disk field G = (−y, x, 0). The ring torus uses unsigned area.</p>
    <div style={{overflowX:"auto"}}><table>
      <thead><tr><th>Quantity</th><th>Reference</th><th>Quadrature</th><th>Estimated error</th><th>Discrete</th><th>Discrete error</th></tr></thead>
      <tbody>{(["sphereFlux","circulation","curlFlux","torusTotalK"] as const).map((key,i)=>{
        const q=r[key];
        return <tr key={key}><th>{["Sphere flux","Rim circulation","Disk curl flux","Torus ∫ K dA"][i]}</th>
          {[q.reference,q.continuous.value,q.continuous.errorEstimate,q.discrete,q.absoluteError].map((v,j)=><td key={j}>{fmt(v)}</td>)}</tr>;
      })}</tbody>
    </table></div>
  </article>;
}

export function FieldExplorerLab({active}:{active:boolean}){
  const [client]=useState(()=>fieldStudyClient());
  const [input,setInput]=useState(initial),[delivery,setDelivery]=useState<FieldDelivery>();
  const [index,select]=useState(0),[busy,setBusy]=useState(false),[message,setMessage]=useState("");
  const projectWorker=useRef<Worker|null>(null);
  function stop(){
    client.cancel();projectWorker.current?.terminate();projectWorker.current=null;
  }
  useEffect(()=>stop,[client]);
  useEffect(()=>{if(!active){stop();setBusy(false);}},[active,client]);
  function clear(){stop();setBusy(false);setMessage("");setDelivery(undefined);}
  function project(task:ProjectTask){
    stop();setMessage("");setBusy(true);
    const start=performance.now();
    function fail(message:string){stop();setBusy(false);setMessage(message);}
    try{
      if("file" in task&&task.file.size>8*1024*1024)throw Error("Field Project exceeds 8 MiB.");
      const worker=new Worker(new URL("../workers/fieldProjectWorker.ts",import.meta.url),{type:"module"});
      projectWorker.current=worker;
      worker.onerror=e=>{if(projectWorker.current===worker)fail(e.message||"Project worker failed.");};
      worker.onmessage=({data}:MessageEvent<ProjectReply>)=>{
        if(projectWorker.current!==worker)return;
        stop();setBusy(false);
        if("error" in data){setMessage(data.error);return;}
        if("raw" in data){
          const a=document.createElement("a");
          a.href=URL.createObjectURL(new Blob([data.raw],{type:"application/json"}));
          a.download="field.math3d.project.json";a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000);
          setMessage("Project exported with mesh and field evidence.");
        }else{
          const now=performance.now();
          setInput(data.result.input);select(data.index);
          setDelivery({result:data.result,cached:false,elapsedMs:now-start,transferMs:Math.max(0,performance.timeOrigin+now-data.sent)});
          recordStudy("Field replay",data.result.input,fieldProbe(data.result,data.index),"matched");
          setMessage("Replay matched the mesh, solution and selected vertex.");
        }
      };
      worker.postMessage(task);
    }catch(error){fail(String(error));}
  }
  function run(next:FieldInput,probe?:number){
    clear();setInput(next);setBusy(true);
    client.run(next,reply=>{
      const g=reply.result.grid;
      setDelivery(reply);select(probe??((g.n/2-1)*g.width+(g.domain==="square"?g.n/2-1:0)));setBusy(false);
      recordStudy("Poisson and integral identities",next,{maxError:g.maxError,rms:g.rms,
        relativeResidual:g.relativeResidual,convergence:reply.result.convergence,identities:reply.result.identities},"completed");
    },error=>{setBusy(false);setMessage(error);});
  }
  return <section className="lab-fields native-study" aria-label="Field laboratory">
    <article>
      <h3>Poisson equation and integral identities</h3>
      <p>{input.domain==="square"?"Unit square · −Δf = 2π² sin(πu) sin(πv) · zero boundary values":
        "Unit cylinder · −Δₛf = (1 + π²) cos(u) sin(πv) · periodic u, zero at both rims"}</p>
      <div className="architecture-nav-actions">
        <label>Domain<select value={input.domain} onChange={e=>{clear();setInput({...input,domain:e.target.value as FieldInput["domain"]});}}>
          <option value="square">Square</option><option value="cylinder">Cylinder</option></select></label>
        <label>Subdivisions<select value={input.n} onChange={e=>{clear();setInput({...input,n:Number(e.target.value)});}}>
          {[8,16,32,64,128,256].map(n=><option key={n}>{n}</option>)}</select></label>
        <label>Integral orientation<select value={input.orientation} onChange={e=>{clear();setInput({...input,orientation:e.target.value==="1"?1:-1});}}>
          <option value={1}>Positive</option><option value={-1}>Reversed</option></select></label>
        <button type="button" className="lab-run" onClick={()=>run(input)}>Solve field</button>
        {delivery&&<button type="button" disabled={input.n>=256} onClick={()=>{
          const next=refinedProbe(delivery.result,index);run(next.input,next.index);
        }}>Refine at probe</button>}
        {delivery&&<button type="button" disabled={busy} onClick={()=>project({result:delivery.result,index})}>Export field Project</button>}
        <label>Replay field Project<input type="file" accept=".json" onChange={e=>{
          const file=e.target.files?.[0];e.target.value="";if(file)project({file});
        }}/></label>
        {busy&&<button type="button" onClick={()=>{stop();setBusy(false);setMessage("Cancelled");}}>Cancel job</button>}
      </div>
      <span role="status">{busy?"Working…":message}</span>
    </article>
    {delivery&&<>
      <FieldMap result={delivery.result} index={index} select={select}/>
      <article>
        <h3>Grid convergence</h3>
        <p>Each row doubles the subdivision count. Order is log₂ of the previous maximum error divided by the current one.</p>
        <div style={{overflowX:"auto"}}><table>
          <thead><tr><th>Grid</th><th>Unknowns</th><th>Maximum error</th><th>RMS error</th><th>Relative residual</th><th>Order</th></tr></thead>
          <tbody>{delivery.result.convergence.map(row=><tr key={row.n}>
            <th>{row.n} × {row.n}</th><td>{row.size}</td><td>{fmt(row.maxError)}</td>
            <td>{fmt(row.rms)}</td><td>{fmt(row.relativeResidual)}</td><td>{row.order?.toFixed(3)??"—"}</td>
          </tr>)}</tbody>
        </table></div>
      </article>
      <IntegralTable identities={delivery.result.identities}/>
      <details><summary>Performance · {delivery.cached?"cache hit":"worker"} · {delivery.elapsedMs.toFixed(1)} ms</summary>
        <p>Original worker timings in ms · {Object.entries(delivery.result.profile).map(([k,v])=>k+" "+v.toFixed(2)).join(" · ")}</p>
        <p>Transfer and delivery {delivery.transferMs.toFixed(2)} ms</p>
      </details>
    </>}
  </section>;
}
