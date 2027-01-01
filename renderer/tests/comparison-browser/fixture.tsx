import {useMemo,useState} from "react";
import {createRoot} from "react-dom/client";
import {SurfaceViewer} from "../../src/components/SurfaceViewer";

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
  const count=Number(new URLSearchParams(location.search).get("triangles"));
  const meshes=useMemo(()=>surfaces(count),[count]);
  const [visible,show]=useState(true);
  return <><button onClick={()=>show(!visible)}>{visible?"Release viewers":"Open viewers"}</button>
    <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:10}}>
      {visible && meshes.map(m=><div key={m.id} style={{height:460,position:"relative"}}>
        <SurfaceViewer surfaceId="surface_mesh" surfaceMeshOverride={m} colorMode="solid"
          meshInteractionQualityMode="full" showOverlayControls={false} />
      </div>)}</div></>;
}
createRoot(document.getElementById("root")!).render(<Fixture/>);
