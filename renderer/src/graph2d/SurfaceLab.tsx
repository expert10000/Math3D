import {useMemo,useState} from "react"
import {makeSurface,plots,camera,type Surface,type XYZ} from "./linkedSurface"
const fmt=(x:number|null|undefined)=>x==null?"—":String(+x.toPrecision(5))
export function SurfaceLab(){
 const [source,edit]=useState<string>(plots[0]),[yaw,rotate]=useState(35),[index,pick]=useState(220)
 const [layout,arrange]=useState(2),[views,choose]=useState(["Surface","Height","Curvature","Table"])
 const model=useMemo(()=>{try{return makeSurface(source)}catch(e){return String(e)}},[source])
 return <>
 <h3>Graph 3D</h3>
 <div className="gux-controls">
 {plots.map((p,i)=><button type="button" key={p} onClick={()=>{edit(p);pick(220)}}>{["Saddle","Paraboloid","Parametric torus"][i]}</button>)}
 </div>
 <label>Surface command<input maxLength={1024} value={source} onChange={e=>{edit(e.target.value);pick(220)}}/></label>
 {typeof model==="string"?<p role="alert">{model}</p>:<>
 <label>Camera azimuth · {yaw}°<input type="range" min="-180" max="180" value={yaw} onChange={e=>rotate(+e.target.value)}/></label>
 <div className="gux-controls">
 <label>Linked layout<select value={layout} onChange={e=>arrange(+e.target.value)}><option value="1">Single</option><option value="2">Split</option><option value="4">Quad</option></select></label>
 {["u","v"].map((k,i)=><label key={k}>{k} = {fmt(model.grid.points[index].point[i])}<input type="range" min="0" max="20" aria-label={"Probe "+k} value={i?index%21:Math.floor(index/21)} onChange={e=>pick(i?index-index%21+(+e.target.value):21*(+e.target.value)+index%21)}/></label>)}
 </div>
 <output aria-label="Surface location">XYZ ({model.grid.points[index].position?.map(fmt).join(", ")??"undefined"}) · K {fmt(model.grid.points[index].K)} · unitless</output>
 <div className="gux-tiles">
 {views.slice(0,layout).map((pane,i)=><div key={i}>
 <label>View {i+1}<select aria-label={"View "+(i+1)} value={pane} onChange={e=>choose(views.map((v,j)=>j===i?e.target.value:v))}>{panes.map(v=><option key={v}>{v}</option>)}</select></label>
 {pane==="Surface"?<Scene model={model} yaw={yaw} point={model.grid.points[index].position} pick={pick}/>:<Profile model={model} index={index} pick={pick} name={pane}/>}
 </div>)}
 </div>
 <small>Shared sample on the same surface · {model.grid.missing} undefined samples. Coordinates from other units or data sources stay independent.</small>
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
const panes=["Surface","Height","Curvature","Table","Derivative","Section"]
function Profile({model,index,pick,name}:{model:Surface;index:number;pick:(i:number)=>void;name:string}){
 const row=index%21
 const data=model.grid.points.filter((_,k)=>k%21===row)
 const values=data.map(p=>{
 if(!p.position)return null
 if(name==="Curvature")return p.K
 if(name==="Derivative"){
 const t=model.evaluator.probe(p.point)
 return t.normal&&Math.abs(t.normal[2])>1e-10?-t.normal[0]/t.normal[2]:null
 }
 return p.position[2]
 })
 if(name==="Table")return <div style={{maxHeight:224,overflow:"auto"}}><table><thead><tr><th>u</th><th>z</th><th>K</th></tr></thead><tbody>
 {data.map((p,i)=><tr key={i}><td><button type="button" aria-pressed={i===Math.floor(index/21)} onClick={()=>pick(i*21+row)}>{fmt(p.point[0])}</button></td><td>{fmt(p.position?.[2])}</td><td>{fmt(p.K)}</td></tr>)}</tbody></table></div>
 const numbers=values.filter((v):v is number=>v!==null&&Number.isFinite(v))
 if(!numbers.length)return <p>No regular samples here.</p>
 const min=Math.min(...numbers),max=Math.max(...numbers)
 const sy=(v:number)=>max===min?60:106-92*(v-min)/(max-min)
 return <><svg viewBox="0 0 230 120" role="img" aria-label={name+" along u"}>
 {values.map((v,i)=>{const a=values[i-1]
 return v==null?null:<g key={i}>
 {a!=null&&<line x1={5+i*10} x2={15+i*10} y1={sy(a)} y2={sy(v)} stroke="#278e9b" strokeWidth="1.7"/>}
 <circle cx={15+i*10} cy={sy(v)} r="3.7" fill={i===Math.floor(index/21)?"#e2822f":"#278e9b"} onClick={()=>pick(i*21+row)}/>
 </g>})}</svg>
 <small>{name==="Derivative"?"Local ∂z/∂x at fixed y":name==="Curvature"?"Gaussian K":"Height z"} along u · [{fmt(min)}, {fmt(max)}]</small></>
}
