import {useMemo,useRef,useState} from "react";
import {createRoot} from "react-dom/client";
import {SurfaceViewer, type CameraSyncState, type SurfacePerformanceSnapshot, type ViewportDebugSnapshot} from "../../src/components/SurfaceViewer";
import {useComparisonDisplay} from "../../src/mesh/useComparisonDisplay";

const query=new URLSearchParams(location.search);
const samples: [SurfacePerformanceSnapshot[],SurfacePerformanceSnapshot[]]=[[],[]];
Reflect.set(window,"comparisonPerf",samples);
const record=[0,1].map(i=>(sample:SurfacePerformanceSnapshot)=>{
  if(samples[i].length<200)samples[i].push(sample);
});

const rows=new Map([[50000,100],[250000,500],[1000000,2000]]);
function surfaces(count:number){
  const height=rows.get(count)!;
  const width=250;
  const index=new Uint32Array(count*3);
  const a=new Float32Array((height+1)*(width+1)*3),b=new Float32Array(a.length);
  for(let y=0;y<=height;y++)for(let x=0;x<=width;x++){
    const i=3*(y*(width+1)+x);
    const u=2*x/width-1,v=2*y/height-1;
    const z=.2*Math.sin(5*u)*Math.cos(5*v);
    a.set([u,v,z],i);b.set([u,v,z+.05*(1-u*u)*(1-v*v)],i);
    if(x===width || y===height)continue;
    const j=y*(width+1)+x;
    index.set([j,j+1,j+width+1,j+1,j+width+2,j+width+1],6*(y*width+x));
  }
  return [a,b].map((positions,i)=>({id:"comparison-"+i,positions,indices:index,immutableBuffers:true,color:0x16877c}));
}
function Fixture(){
  const count=Number(query.get("triangles"));
  const meshes=useMemo(()=>{
    performance.mark("fixture-source-start");
    const result=surfaces(count);
    performance.measure("fixture-source","fixture-source-start");
    return result;
  },[count]);
  const display=useComparisonDisplay(meshes,query.has("adaptive"));
  const shown=useMemo(()=>meshes.map((mesh,i)=>({...mesh,comparisonDisplay:display[i]})),[meshes,display]);
  const [visible,show]=useState(true);
  const [linked,link]=useState(false),[leader,lead]=useState(0),[single,setSingle]=useState(false);
  const [face,setFace]=useState<number|null>(null);
  const manual=query.has("exercise");
  const panes=useRef<(HTMLDivElement|null)[]>([]);
  const sync=useMemo(()=>[0,1].map(i=>(pose:CameraSyncState)=>{
    const state=display[i];
    if(state)state.motion.camera=pose;
  }),[display]);
  const observe=useMemo(()=>[0,1].map(i=>(sample:ViewportDebugSnapshot)=>{
    const pane=panes.current[i];
    if(pane)pane.dataset.camera=JSON.stringify(sample.camera.position);
  }),[]);
  const overlay=useMemo(()=>{
    if(face===null)return null;
    const m=meshes[0];
    return [{lines:[[0,1,2,0].map(k=>{
      const i=m.indices[3*face+k]*3;
      return {x:m.positions[i],y:m.positions[i+1],z:m.positions[i+2]};
    })],color:0xff9c18,widthPixels:3,renderOrder:950}];
  },[meshes,face]);
  return <><button onClick={()=>show(!visible)}>{visible?"Release viewers":"Open viewers"}</button>
    {manual && <>
      <label><input type="checkbox" checked={linked} onChange={e=>{
        if(!e.target.checked && display[0])display[0].motion.camera=null;
        link(e.target.checked);
      }}/> Link fixture cameras</label>
      <label><input type="checkbox" checked={single} onChange={e=>setSingle(e.target.checked)}/> Single pane</label>
      <output aria-label="Exact source face">{face ?? "No pick"}</output>
    </>}
    <div style={{display:"grid",gridTemplateColumns:single?"1fr":"1fr 1fr",gap:10}}>
      {visible && shown.slice(0,single||query.has("onePane")?1:2).map((m,i)=><div key={m.id} data-testid={"comparison-pane-"+i}
        ref={el=>{panes.current[i]=el;}} onPointerDownCapture={()=>lead(i)} style={{height:460,position:"relative"}}>
        <SurfaceViewer surfaceId="surface_mesh" surfaceMeshOverride={m} colorMode="solid"
          wireframe={query.has("edges")} meshInteractionQualityMode="full" showOverlayControls={false}
          inspectEnabled={manual} onInspectPick={p=>{if(i===0 && p.faceIndex!==undefined)setFace(p.faceIndex);}}
          overlayPolylineGroups={i===0?overlay:null} onViewportDebug={manual?observe[i]:undefined}
          isCameraLeader={linked && i===leader} onCameraSync={manual?sync[i]:undefined}
          onPerformanceSnapshot={record[i]} />
      </div>)}</div></>;
}
createRoot(document.getElementById("root")!).render(<Fixture/>);
