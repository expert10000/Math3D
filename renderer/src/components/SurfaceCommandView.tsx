import {useMemo,useState} from "react";
import {createSurfaceDocument,prepareNativeSurface,type NativeSurfacePlot,type SurfaceCommandPoint,type SurfaceDocument} from "@math3d/core";
import {recordStudy} from "../kernel/studyHistory";
import "./SurfaceCommandView.css";

export type OpenCommandSurface=(document:SurfaceDocument,point:SurfaceCommandPoint,target?:"surface"|"mesh"|"geometry",origin?:"gallery"|"command")=>void;
type Grid=ReturnType<ReturnType<typeof prepareNativeSurface>["sample"]>;
type Probe=Grid["points"][number];
const fmt=(x:number|null)=>x===null?"Unavailable":Math.abs(x)<1e-12?"0":Number(x.toPrecision(6)).toString();
const angle=Math.PI/180;
function projectGrid(grid:Grid,yaw:number,tilt:number){
  const vertices=grid.points.flatMap(p=>p.position?[p.position]:[]);
  if(!vertices.length)return null;
  const center=[0,1,2].map(i=>{
    const values=vertices.map(v=>v[i]);
    return Math.max(...values)/2+Math.min(...values)/2;
  });
  const radius=Math.max(...vertices.map(v=>Math.hypot(...v.map((x,i)=>x-center[i]))));
  if(!Number.isFinite(radius)||radius===0)return null;
  const c=Math.cos(yaw*angle),s=Math.sin(yaw*angle),ct=Math.cos(tilt*angle),st=Math.sin(tilt*angle);
  function project(v:readonly number[]){
    const [x,y,z]=v.map((k,i)=>(k-center[i])/radius);
    const depth=s*x+c*y;
    return [220+151*(c*x-s*y),166-151*(ct*z+st*depth),st*z-ct*depth];
  }
  const points=grid.points.map(p=>p.position?project(p.position):null);
  const limit=Math.max(1e-15,...grid.points.map(p=>Math.abs(p.K??0)));
  const faces=grid.faces.map(face=>{
    const corners=face.map(i=>points[i]!);
    const ks=face.map(i=>grid.points[i].K);
    const k=ks.includes(null)?null:ks.reduce<number>((total,v)=>total+v!/4,0);
    const fill=k===null?"#9aa4ac":"hsl("+(k<0?15:178)+" 64% "+(88-53*Math.sqrt(Math.abs(k)/limit))+"%)";
    return {path:corners.map(([x,y])=>x.toFixed(2)+","+y.toFixed(2)).join(" "),
      depth:corners.reduce((sum,p)=>sum+p[2],0),fill};
  }).sort((a,b)=>a.depth-b.depth);
  return {faces,project};
}

function Chart({grid,sample}:{grid:Grid;sample:Probe}){
  const [yaw,rotate]=useState(32),[tilt,elevate]=useState(32);
  const view=useMemo(()=>projectGrid(grid,yaw,tilt),[grid,yaw,tilt]);
  const marker=sample.position&&view?.project(sample.position);
  return <div>
    {view?.faces.length?<svg viewBox="0 0 440 332" role="img" aria-label="Surface colored by Gaussian curvature">
      <g stroke="currentColor" strokeOpacity=".24" strokeWidth=".6">
        {view.faces.map((f,i)=><polygon key={i} points={f.path} fill={f.fill}/>)}
      </g>
      {marker&&<g transform={"translate("+marker[0]+" "+marker[1]+")"}>
        <circle r="7" stroke="white" fill="#192d48" strokeWidth="2"/><circle r="2" fill="white"/>
      </g>}
    </svg>:<p role="alert">No drawable surface at this resolution. Check the domain or formulas.</p>}
    <div className="sc-legend"><span>Negative K</span><i/><span>Positive K</span></div>
    <div className="sc-two">
      <label>Rotate · {yaw}°<input type="range" min="0" max="360" value={yaw}
        aria-label="Surface rotation" onChange={e=>rotate(Number(e.target.value))}/></label>
      <label>Tilt · {tilt}°<input type="range" min="-90" max="90" value={tilt}
        aria-label="Surface tilt" onChange={e=>elevate(Number(e.target.value))}/></label>
    </div>
    <small>Faces use sampled curvature. Gray indicates unavailable curvature. The probe stays visible on the far side.</small>
  </div>;
}

export function SurfaceCommandView({plot,onOpen}:{plot:NativeSurfacePlot;onOpen?:OpenCommandSurface}){
  const plan=useMemo(()=>prepareNativeSurface(plot.document),[plot.document]);
  const [side,resample]=useState(21);
  const [fractions,move]=useState([.5,.5]);
  const [error,setError]=useState("");
  const [saved,save]=useState<Probe>();
  const grid=useMemo(()=>plan.sample(side),[plan,side]);
  const sample=useMemo(()=>{
    const [u,v]=plan.axes.map(({min,max},i)=>fractions[i]===1?max:min+fractions[i]*(max-min));
    return plan.probe([u,v]);
  },[plan,fractions]);
  const [u,v]=sample.point;
  const values=[["Gaussian K",sample.K],["Mean H",sample.H],["Principal k₁",sample.k1],
    ["Principal k₂",sample.k2],["Area element",sample.area]] as const;
  const drawable=grid.faces.length>0&&grid.points.some(p=>p.regularity==="regular");
  function open(target:"surface"|"mesh"|"geometry"){
    try{
      const {source,metadata}=plot.document;
      const copy=createSurfaceDocument({source,metadata,stableKey:{command:plot.source,instance:globalThis.crypto?.randomUUID?.()??String(Date.now())+"-"+String(Math.random())}});
      onOpen?.(target==="surface"?copy:plot.document,sample.point,target);
    }catch(e){setError(String(e));}
  }
  return <section className="sc-chart" aria-label="Analytic Surface preview">
    <div className="sc-columns">
      <Chart grid={grid} sample={sample}/>
      <div>
        <h4>Analytic probe · {sample.regularity}</h4>
        {plan.axes.map((a,i)=><label key={a.id}>{a.id} = {fmt(sample.point[i])}
          <input type="range" min="0" max="1" step=".001" value={fractions[i]} aria-label={"Surface parameter "+a.id}
            onChange={e=>move(fractions.map((x,j)=>j===i?Number(e.target.value):x))}/>
        </label>)}
        <p>Position · {sample.position?.map(fmt).join(", ")??"Undefined"}</p>
        <p>Normal · {sample.normal?.map(fmt).join(", ")??"Unavailable"}</p>
        <dl>{values.map(([label,value])=><div key={label}><dt>{label}</dt><dd>{fmt(value)}</dd></div>)}</dl>
        {sample.K===null&&<p role="status">{sample.reason}</p>}
        <label>Preview resolution <select value={side} onChange={e=>resample(Number(e.target.value))}>
          {[13,21,29].map(n=><option key={n} value={n}>{n} × {n}</option>)}
        </select></label>
        <small>{grid.faces.length} faces · {grid.missing} unavailable samples. The probe uses automatic differentiation independently of the grid.</small>
      </div>
    </div>
    <div className="native-examples">
      {onOpen&&<button type="button" className="lab-run" disabled={!drawable||!sample.position} onClick={()=>open("surface")}>Open editable Surface copy</button>}
      {onOpen&&<>
        <button type="button" disabled={!drawable} onClick={()=>open("mesh")}>Open snapshot in Mesh</button>
        <button type="button" disabled={!drawable} onClick={()=>open("geometry")}>Add snapshot to Geometry</button>
        <small>Snapshots use a 17 × 17 open chart. Seam endpoints stay separate. Edit the formula in Surface.</small>
      </>}
      <button type="button" onClick={()=>{
        recordStudy("Surface probe",{source:plot.source,document:plot.document,point:[u,v],side},sample);
        save(sample);
      }}>Save surface probe</button>
      {saved===sample&&<span role="status">Saved to history</span>}
    </div>
    {error&&<p role="alert">{error}</p>}
  </section>;
}
