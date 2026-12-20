import {useMemo,useState} from "react"
import {makeSurface,plots,camera,type Surface,type XYZ} from "./linkedSurface"
const fmt=(x:number|null|undefined)=>x==null?"—":String(+x.toPrecision(5))
export function SurfaceLab(){
 const [source,edit]=useState<string>(plots[0]),[yaw,rotate]=useState(35),[index,pick]=useState(220)
 const model=useMemo(()=>{try{return makeSurface(source)}catch(e){return String(e)}},[source])
 return <>
 <h3>Graph 3D</h3>
 <div className="gux-controls">
 {plots.map((p,i)=><button type="button" key={p} onClick={()=>{edit(p);pick(220)}}>{["Saddle","Paraboloid","Parametric torus"][i]}</button>)}
 </div>
 <label>Surface command<input maxLength={1024} value={source} onChange={e=>{edit(e.target.value);pick(220)}}/></label>
 {typeof model==="string"?<p role="alert">{model}</p>:<>
 <label>Camera azimuth · {yaw}°<input type="range" min="-180" max="180" value={yaw} onChange={e=>rotate(+e.target.value)}/></label>
 <Scene model={model} yaw={yaw} point={model.grid.points[index].position} pick={pick}/>
 </>}
 </>
}
function Scene({model,yaw,point,pick}:{model:Surface;yaw:number;point:XYZ|null;pick:(i:number)=>void}){
 const {faces,project}=useMemo(()=>camera(model.grid,yaw),[model,yaw])
 const selected=point?project(point):null
 return <svg viewBox="0 0 240 200" role="img" aria-label="Rotatable surface">
 {faces.map(f=><polygon key={f.id} points={f.points} stroke="#186d86" strokeWidth=".38" fill={"hsl("+(192-25*f.shade)+" 56% "+(67-26*f.shade)+"%)"} onClick={()=>pick(f.id)}/>)}
 {selected&&<circle cx={selected[0]} cy={selected[1]} r="3.5" stroke="white" fill="#df7520"/>}
 </svg>
}
