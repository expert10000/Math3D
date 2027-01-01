import {useMemo,useRef,useState} from "react";
import {SurfaceViewer,type CameraSyncState} from "../components/SurfaceViewer";
import {useComparisonDisplay} from "../mesh/useComparisonDisplay";
import type {SurfaceMeshData} from "../mesh/surfaceMesh";
import type {SavedMeshChoice} from "./SavedMeshAnalysisPanel";

export function SavedMeshNativePair({left,right}:{left:{choice:SavedMeshChoice;mesh:SurfaceMeshData};right:{choice:SavedMeshChoice;mesh:SurfaceMeshData}}){
  const pair=useMemo(()=>[left,right],[left,right]);
  const meshes=useMemo(()=>pair.map(({mesh,choice},i)=>({...mesh,id:choice.id+"/"+i,immutableBuffers:true,color:i?0x16877c:0x386092})),[pair]);
  const display=useComparisonDisplay(meshes);
  const frames=useMemo(()=>meshes.map((mesh,i)=>({...mesh,comparisonDisplay:display[i]})),[meshes,display]);
  const [linked,link]=useState(false),[leader,lead]=useState(0);
  const [camera,setCamera]=useState<CameraSyncState|null>(null);
  const [picked,pick]=useState<[number|null,number|null]>([null,null]);
  const shared=display.every(Boolean)?display[0]?.motion:undefined;
  const wire=useRef({shared,linked});
  wire.current={shared,linked};
  const publish=useMemo(()=>[0,1].map(()=> (pose:CameraSyncState)=>{
    if(!wire.current.linked)return;
    const target=wire.current.shared;
    if(target)target.camera=pose;
    else setCamera(pose);
  }),[]);
  const markers=useMemo(()=>pair.map(({mesh},i)=>{
    const face=picked[i];
    if(face===null)return null;
    const points=[0,1,2,0].map(k=>{
      const vertex=mesh.indices?.[face*3+k] ?? face*3+k;
      const p=mesh.positions;
      return {x:p[vertex*3],y:p[vertex*3+1],z:p[vertex*3+2]};
    });
    return [{lines:[points],color:0xff9c18,widthPixels:3,renderOrder:950}];
  }),[pair,picked]);
  return <section aria-label="Saved native mesh views">
    <label><input type="checkbox" checked={linked} onChange={e=>{
      if(!e.target.checked && shared)shared.camera=null;
      link(e.target.checked);
    }}/> Link view cameras</label>
    <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(100%,320px),1fr))",gap:12}}>
      {frames.map((frame,i)=><article key={frame.id} onPointerDownCapture={()=>lead(i)} onFocusCapture={()=>lead(i)}>
        <h3>{pair[i].choice.title} · revision {pair[i].choice.revision}</h3>
        <p>{(frame.indices?.length??frame.positions.length/3)/3} source triangles{picked[i]===null?"":" · source face "+picked[i]}</p>
        <div style={{height:380,position:"relative"}}>
          <SurfaceViewer surfaceId="surface_mesh" surfaceMeshOverride={frame} colorMode="solid"
            meshInteractionQualityMode="full" showOverlayControls={false} inspectEnabled overlayPolylineGroups={markers[i]}
            isCameraLeader={linked && leader===i} onCameraSync={publish[i]} cameraSync={linked && !shared?camera:null}
            onInspectPick={p=>{if(p.faceIndex!==undefined)pick(previous=>i===0?[p.faceIndex!,previous[1]]:[previous[0],p.faceIndex!]);}} />
        </div>
      </article>)}
    </div>
  </section>;
}
