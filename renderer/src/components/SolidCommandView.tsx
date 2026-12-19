import {useMemo,useState} from "react";
import {runSolidCommand,solidMeasures,solidTriangles,solidVectors,type SolidPoint,type NativeSolidScene} from "@math3d/core";
import {recordStudy} from "../kernel/studyHistory";
import "./SolidCommandView.css";

export type OpenSolids=(scene:NativeSolidScene,target:"geometry"|"mesh")=>void;
const palette=["#247db0","#d46a3e","#008875","#8058b1","#ad405e"];
const fmt=(n:number)=>Number(n.toPrecision(6)).toString();
const {sub,cross,dot,mul}=solidVectors;
const meshes=(scene:NativeSolidScene)=>scene.objects.map(s=>solidTriangles(s,s.shape==="Point"?8:16));
function viewBounds(initial:NativeSolidScene){
  // Keep a stable world scale as a control changes radius or placement.
  const vertices=meshes(initial).flatMap(p=>p.vertices);
  if(initial.control){
    try{
      for(const part of meshes(runSolidCommand(initial.source,initial.control.max)))vertices.push(...part.vertices);
    }catch{/* A slider endpoint can lie outside a primitive's domain. */}
  }
  const center=[0,1,2].map(i=>{
    const values=vertices.map(v=>v[i]);
    return (Math.min(...values)+Math.max(...values))/2;
  }) as SolidPoint;
  const radius=Math.max(...vertices.map(v=>Math.hypot(...sub(v,center))))||1;
  return {center,radius};
}
function draw(scene:NativeSolidScene,{center,radius}:ReturnType<typeof viewBounds>){
  const parts=meshes(scene);
  return (yaw:number,pitch:number,zoom:number)=>{
    const a=yaw*Math.PI/180,b=pitch*Math.PI/180;
    const right:SolidPoint=[Math.cos(a),Math.sin(a),0];
    const depth:SolidPoint=[Math.sin(a)*Math.cos(b),-Math.cos(a)*Math.cos(b),Math.sin(b)];
    const up=cross(depth,right);
    function project(v:SolidPoint):SolidPoint{
      const p=mul(sub(v,center),140*zoom/radius);
      return [250+dot(p,right),160-dot(p,up),dot(p,depth)];
    }
    return parts.flatMap(({vertices,faces},index)=>{
      const points=vertices.map(project),obj=scene.objects[index],color=obj.color??palette[index%palette.length];
      return faces.flatMap((face,i)=>{
        const [u,v,w]=face.map(j=>points[j]),n=cross(sub(v,u),sub(w,u)),length=Math.hypot(...n);
        if(!length||(!obj.vertices&&n[2]>=0))return [];
        const light=.66+.55*Math.abs(dot(n,[-.35,-.6,-.72]))/length;
        const fill="#"+[1,3,5].map(k=>Math.min(255,Math.round(parseInt(color.slice(k,k+2),16)*light)).toString(16).padStart(2,"0")).join("");
        return [{key:index+"-"+i,fill,alpha:obj.opacity,depth:(u[2]+v[2]+w[2])/3,
          coords:[u,v,w].map(p=>p[0].toFixed(2)+","+p[1].toFixed(2)).join(" ")}];
      });
    }).sort((a,b)=>a.depth-b.depth);
  };
}

export function SolidCommandView({initial,open}:{initial:NativeSolidScene;open?:OpenSolids}){
  const [scene,show]=useState(initial),[error,fail]=useState("");
  const [yaw,turn]=useState(32),[pitch,tilt]=useState(25),[zoom,magnify]=useState(1);
  const bounds=useMemo(()=>viewBounds(initial),[initial]);
  const project=useMemo(()=>draw(scene,bounds),[scene,bounds]);
  const triangles=useMemo(()=>project(yaw,pitch,zoom),[project,yaw,pitch,zoom]);
  const control=scene.control;
  function attempt(fn:()=>void){try{fn();fail("");}catch(e){fail(String(e));}}
  return <section className="solid-command" aria-label="3D command preview">
    <h4>Graphics3D · {scene.objects.length} {scene.objects.length===1?"object":"objects"}</h4>
    <svg viewBox="0 0 500 320" role="img" aria-label="Orthographic solid preview">
      {triangles.map(t=><polygon key={t.key} points={t.coords} opacity={t.alpha} fill={t.fill} stroke={t.fill} strokeWidth=".6"/>)}
    </svg>
    <div className="solid-camera">{([["Orbit",yaw,turn,-180,180,1],["Elevation",pitch,tilt,-90,90,1],["Zoom",zoom,magnify,.5,3,.05]] as const)
      .map(([name,value,change,min,max,step])=><label key={name}>{name} · {fmt(value)}
        <input type="range" aria-label={name} min={min} max={max} step={step} value={value} onChange={e=>change(Number(e.target.value))}/></label>)}</div>
    {control&&<label>Manipulate · {control.symbol} = {fmt(control.value)}
      <input type="range" aria-label="Solid parameter" min={control.min} max={control.max} step={(control.max-control.min)/180}
        value={control.value} onChange={e=>attempt(()=>show(runSolidCommand(scene.source,Number(e.target.value))))}/></label>}
    {scene.objects.map((s,i)=>{
      const m=solidMeasures(s);
      return <div className="solid-row" key={i}><strong><span style={{background:s.color??palette[i%palette.length]}}/>{s.shape}</strong>
        {m?<span>Volume {fmt(m.volume)} · Area {fmt(m.area)} · Centroid ({m.centroid.map(fmt).join(", ")})</span>:
          <span>{s.vertices?.length} vertices · Mesh representation</span>}</div>;
    })}
    <div className="native-examples">
      <button type="button" onClick={()=>{turn(32);tilt(25);magnify(1);}}>Reset camera</button>
      <button type="button" onClick={()=>recordStudy("3D scene",{source:scene.source,control,yaw,pitch,zoom},scene.objects.map(solidMeasures))}>Save 3D study</button>
      {open&&<>
        <button type="button" onClick={()=>attempt(()=>open(scene,"geometry"))}>Add to Geometry</button>
        <button type="button" onClick={()=>attempt(()=>open(scene,"mesh"))}>Open Mesh snapshot</button>
      </>}
    </div>
    {error&&<p role="alert">{error}</p>}
  </section>;
}
