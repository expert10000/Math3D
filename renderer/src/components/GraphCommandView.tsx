import {useLatestPreview} from "./useLatestPreview";
import {useId,useMemo,useState} from "react";
import {stageLabDraft} from "../kernel/labDraft";
import {graphReview} from "../kernel/graphReview";
import {structuralHash,prepareNativeCurve,runGraphCommand,type GraphCommandPoint,type NativeGraphPlot,type NativeGraphLayer} from "@math3d/core";
import {recordStudy} from "../kernel/studyHistory";
import {GraphCalculation} from "./GraphCalculation";
import "./GraphCommandView.css";

const colors=["#0369a1","#be365f","#047857","#7c3aed","#c05621","#334155"];
const fmt=(x:number)=>Number(x.toPrecision(6)).toString();
const pair=(p:GraphCommandPoint|null)=>p?"("+p.map(fmt).join(", ")+")":"undefined";
function sample(layer:NativeGraphLayer,index:number,pointsCount:number){
  const color=("color" in layer&&layer.color)||colors[index%colors.length];
  if("expressions" in layer){
    const plan=prepareNativeCurve(layer);
    return {layer,color,plan,...plan.sample(pointsCount-1)};
  }
  const points:GraphCommandPoint[]="points" in layer?layer.points:[
    [layer.center[0]-layer.radius,layer.center[1]-layer.radius],
    [layer.center[0]+layer.radius,layer.center[1]+layer.radius]];
  return {layer,color,segments:[points],plan:null,missing:0,breaks:0,unresolved:[]};
}

function viewport(points:GraphCommandPoint[],range?:readonly [number,number]){
  if(!points.length)return null;
  const xs=points.map(p=>p[0]),ys=points.map(p=>p[1]);
  const left=Math.min(...xs),right=Math.max(...xs),top=range?.[1]??Math.max(...ys),bottom=range?.[0]??Math.min(...ys);
  const scale=Math.min(480/(right-left),240/(top-bottom));
  const unit=scale===Infinity?90:scale;
  if(!Number.isFinite(unit)||unit<=0)return null;
  const x=(v:number)=>280+((v-left)-(right-left)/2)*unit;
  const y=(v:number)=>150-((v-bottom)-(top-bottom)/2)*unit;
  const coord=(p:GraphCommandPoint)=>x(p[0])+","+y(p[1]);
  return {x,y,coord,unit,left,right,top,bottom};
}

export function GraphCommandView({plot,onGraph,keep}:{plot:NativeGraphPlot;onGraph?:()=>void;keep?:(source:string,values:Record<string,number>)=>void}){
  const [kept,confirm]=useState(false);
  const [current,setCurrent]=useState(plot);
  const [error,warn]=useState("");
  const control=current.control?.value;
  const [selected,select]=useState(0),[fraction,move]=useState(.5);
  const [hidden,hide]=useState<number[]>([]);
  const count=current.plotPoints??161;
  const clip=useId();
  const rows=useMemo(()=>current.layers.map((l,i)=>sample(l,i,count)),[current,count]);
  const preview=useLatestPreview();
  const [thumb,setThumb]=useState(control);
  function adjust(value:number){
    setThumb(value);confirm(false);
    preview.submit(()=>runGraphCommand(plot.source,value), next=>{setCurrent(next);warn("")},e=>warn(String(e)));
  }
  const active=rows[selected],layer=active.layer;
  const frame=useMemo(()=>viewport(rows.flatMap((row,i)=>hidden.includes(i)?[]:row.segments.flat()),current.plotRange),[rows,hidden,current.plotRange]);
  const t="min" in layer?fraction===1?layer.max:layer.min+(layer.max-layer.min)*fraction:0;
  const probe=active.plan?.probe(t);
  const slider=plot.control;
  const review=graphReview(current,selected,active.color);
  return <section className="graph-command" aria-label="Graph preview">
    <h4>Graphics · {rows.length} {rows.length===1?"layer":"layers"}</h4>
    {layer.kind==="Plot"&&<p>Source · {plot.source}<br/>Domain · {fmt(layer.min)} … {fmt(layer.max)} · {count} samples</p>}
    {frame?<svg viewBox="0 0 560 300" role="img" aria-label="Native graph with equal axis scales">
      <g stroke="#dce6f0" strokeWidth="1">
        {[0,1,2,3,4].map(i=><path key={i} d={`M${40+120*i} 30v240 M40 ${30+i*60}h480`}/>)}
      </g>
      <g stroke="#64748b">
        {frame.left<=0&&frame.right>=0&&<path d={`M${frame.x(0)} 20v260`}/>}
        {frame.bottom<=0&&frame.top>=0&&<path d={`M30 ${frame.y(0)}h500`}/>}
      </g>
      <g fill="#334155" fontSize="13">
        <text x="20" y="18">y · {fmt(frame.bottom)} … {fmt(frame.top)}</text>
        <text x="540" y="292" textAnchor="end">x · {fmt(frame.left)} … {fmt(frame.right)}</text>
      </g>
      <defs><clipPath id={clip}><rect x="0" y={frame.y(frame.top)} width="560" height={(frame.top-frame.bottom)*frame.unit}/></clipPath></defs>
      <g clipPath={current.plotRange?"url(#"+clip+")":undefined}>
      {rows.map(({layer:l,segments,color},i)=>hidden.includes(i)?null:
        <g key={i} stroke={color} fill="none" strokeWidth={i===selected?3:2} opacity={"opacity" in l?l.opacity:1}>
          {l.kind==="Circle"?<circle cx={frame.x(l.center[0])} cy={frame.y(l.center[1])} r={l.radius*frame.unit}/>:
           l.kind==="Polygon"?<polygon points={l.points.map(frame.coord).join(" ")} fill={color}/>:
           segments.map((s,j)=>l.kind==="ListPlot"||l.kind==="Point"||s.length===1?
            <g key={j} fill={color}>{s.map(([x,y],k)=><circle key={k} cx={frame.x(x)} cy={frame.y(y)} r="3.5"/>)}</g>:
            <polyline key={j} points={s.map(frame.coord).join(" ")} strokeLinejoin="round"/>)}
        </g>)}
      {!hidden.includes(selected)&&probe?.point&&<circle cx={frame.x(probe.point[0])} cy={frame.y(probe.point[1])}
        r="5" stroke="#fff" strokeWidth="2" fill={active.color}/>}
      </g>
    </svg>:<p role="status">{hidden.length===rows.length?"Select a layer to display.":"No drawable samples in range."}</p>}
    <div className="graph-command-legend">{rows.map(({layer:l,color,missing,breaks,unresolved},i)=>
      <label key={i}><input type="checkbox" checked={!hidden.includes(i)} onChange={()=>hide(hidden.includes(i)?
        hidden.filter(k=>k!==i):[...hidden,i])}/><span style={{background:color}}/>{i+1} · {l.kind}
        {missing+breaks>0&&" · "+missing+" missing, "+breaks+" suspected gaps"}
        {unresolved.length>0&&<strong role="status"> · {unresolved.length} unresolved intervals</strong>}</label>)}</div>
    {slider&&<label>Manipulate · {slider.variable} = {fmt(control!)}
      <input aria-label="Manipulate parameter" type="range" value={thumb} min={slider.min} max={slider.max}
        step={slider.step} onChange={e=>adjust(Number(e.target.value))}/></label>}
    {slider&&keep&&<button type="button" disabled={kept||thumb!==control} onClick={()=>{try{keep(plot.source,{[slider.variable]:control!});confirm(true)}catch(e){warn(String(e))}}}>{kept?"Added to Project tools":"Keep as project tool"}</button>}
    {error&&<p role="alert">{error}</p>}
    <label>Inspect layer<select value={selected} onChange={e=>select(Number(e.target.value))}>
      {rows.map(({layer:l},i)=><option key={i} value={i}>{i+1} · {l.kind}</option>)}
    </select></label>
    {"expressions" in layer&&probe?<div>
      <code>{layer.kind==="Plot"?"y = "+layer.expressions[1]:"(x, y) = ("+layer.expressions.map(s=>s.replace(/\bx\b/g,"t")).join(", ")+")"}</code>
      <label>Probe · {layer.kind==="Plot"?"x":"t"} = {fmt(t)}
        <input aria-label="Curve probe" type="range" min="0" max="1" step=".005" value={fraction} onChange={e=>move(Number(e.target.value))}/></label>
      <output aria-label="Curve values">Point {pair(probe.point)} · Tangent {pair(probe.tangent)}</output>
      <button type="button" onClick={()=>recordStudy("Graph probe",{source:plot.source,control,selected,t},probe)}>Save graph probe</button>
      {layer.kind==="Plot" && current.layers.length===1 && !slider && <details><summary>Calculate and compare</summary>
        <GraphCalculation key={plot.source} initial={plot.source} onPlot={onGraph?input=>{
          stageLabDraft("graph",{formula:input.draft.expression,jobId:structuralHash(input.draft.labOrigin!),review:{kind:"explicit",draft:input.draft}});
          onGraph();
        }:undefined}/>
      </details>}
      {onGraph&&review.value&&<p>Graph receives an editable copy of this formula and domain. Session definitions and preview settings stay here.</p>}
      {onGraph&&(review.value?<button type="button" onClick={()=>{
        stageLabDraft("graph",review.value);
        onGraph();
      }}>Review curve in Graph</button>:<p>Graph review unavailable. {review.error}</p>)}
    </div>:"points" in layer?<p>{layer.points.map(pair).join(" · ")}</p>:
      "center" in layer?<p>Center {pair(layer.center)} · Radius {fmt(layer.radius)}</p>:null}
  </section>;
}
