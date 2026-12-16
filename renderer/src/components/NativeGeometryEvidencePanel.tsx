import {useMemo,useState} from "react";
import type {NativeGeometryStudy,NativeGeometryLevel} from "../surfaceAnalysis/nativeGeometryStudy";
import {nativeGeometryFieldMap,nativeGeometryFieldColor,type NativeGeometryField} from "../surfaceAnalysis/nativeGeometryFieldMap";
import {analyzeNativeGeometryTopology,nativeTopologyEvidenceHash,type NativeGeometryTopologyEvidence,type NativeTopologyMode} from "../surfaceAnalysis/nativeGeometryTopology";

const fields:readonly [NativeGeometryField,string][]=[
  ["nativeK","Native Gaussian curvature K"],["nativeH","Native mean curvature H"],
  ["meshK","Discrete Gaussian curvature K"],["meshHAligned","Aligned discrete mean curvature H"],
  ["errorK","Gaussian curvature error (mesh − native)"],["errorH","Mean curvature error (mesh − native)"]
];
const fmt=(x:number|null|undefined)=>x===null||x===undefined?"Unavailable":Number(x.toPrecision(6)).toString();
export function NativeGeometryEvidencePanel({study,side}:{study:NativeGeometryStudy;side:NativeGeometryLevel}){
  const [field,setField]=useState<NativeGeometryField>("nativeK"),[probe,setProbe]=useState<readonly[number,number]>([0,0]);
  const [topologyMode,setTopologyMode]=useState<NativeTopologyMode>("open-chart"),[topology,setTopology]=useState<NativeGeometryTopologyEvidence|null>(null);
  const map=useMemo(()=>nativeGeometryFieldMap(study,side,field),[study,side,field]);
  const row=Math.min(side-1,probe[0]),col=Math.min(side-1,probe[1]),sample=map?.cells[row*side+col];
  const current=topology?.studyHash===study.reportHash&&topology.side===side&&topology.mode===topologyMode?topology:null;
  return <section aria-label="Native geometry field and topology evidence" style={{display:"grid",gap:6}}>
    <strong>Curvature field (parameter chart)</strong>
    <label>Field <select aria-label="Field" value={field} onChange={e=>setField(e.target.value as NativeGeometryField)}>{fields.map(([id,label])=><option key={id} value={id}>{label}</option>)}</select></label>
    {map?<><svg role="img" aria-label="Signed UV curvature field; choose a sample or use the row and column controls" viewBox={`-2 -2 ${side+4} ${side+4}`} style={{width:"100%",maxWidth:360,display:"block"}}>
      {map.cells.map(c=><rect key={c.cell} x={c.row} y={side-1-c.column} width={1} height={1}
        fill={nativeGeometryFieldColor(c.value,map.absoluteScale)} stroke="currentColor" strokeOpacity={.13} strokeWidth={.03}
        onClick={()=>setProbe([c.row,c.column])}><title>{`u=${fmt(c.parameter[0])}, v=${fmt(c.parameter[1])}: ${fmt(c.value)} (${c.status})`}</title></rect>)}
      <rect x={row} y={side-1-col} width={1} height={1} stroke="#f59e0b" fill="none" strokeWidth={.15} pointerEvents="none"/>
      <text x={side/2} y={side+1.3} fontSize={1.2} textAnchor="middle" fill="currentColor">u →</text>
      <text x={-1.6} y={side/2} fontSize={1.2} fill="currentColor">v ↑</text>
    </svg>
    <div style={{display:"flex",gap:2,alignItems:"center",fontSize:"0.8em"}}>
      <span>{fmt(map.absoluteScale===null?null:-map.absoluteScale)}</span><span aria-hidden="true" style={{flex:1,height:10,background:"linear-gradient(90deg,#1d4ed8,#f1f5f9,#b91c1c)"}}/><span>{fmt(map.absoluteScale)}</span>
    </div>
    <small>Blue negative · white zero · red positive · gray unavailable. Symmetric scale for this field and grid. {map.qualified}/{map.cells.length} values; range {fmt(map.minimum)} to {fmt(map.maximum)}.</small>
    <div style={{display:"flex",flexWrap:"wrap",gap:6}}>
      <label>u sample <input aria-label="u sample" type="number" min={0} max={side-1} step={1} value={row} onChange={e=>{const n=Number(e.target.value);if(Number.isInteger(n)&&n>=0&&n<side)setProbe([n,col]);}}/></label>
      <label>v sample <input aria-label="v sample" type="number" min={0} max={side-1} step={1} value={col} onChange={e=>{const n=Number(e.target.value);if(Number.isInteger(n)&&n>=0&&n<side)setProbe([row,n]);}}/></label>
    </div>
    {sample&&<small role="status">u={fmt(sample.parameter[0])}, v={fmt(sample.parameter[1])} · {fmt(sample.value)} · {sample.status}. Native values can exist at chart boundaries where discrete/error values are withheld.</small>}
    </>:<p>Field samples unavailable for this study.</p>}
    <strong>Surface topology (MK-D08)</strong>
    <label>Analysis chart <select aria-label="Analysis chart" value={topologyMode} onChange={e=>setTopologyMode(e.target.value as NativeTopologyMode)}>
      <option value="open-chart">Original open chart</option><option value="atlas-periodic">Verified Atlas periodic quotient</option>
    </select></label>
    <button type="button" disabled={!study.artifacts.some(a=>a.side===side)}
      onClick={()=>setTopology(analyzeNativeGeometryTopology(study,study.report.source,side,topologyMode,{deadlineMs:Date.now()+1000}))}>Analyze topology</button>
    {current&&<>
      <p role="status">{current.status} · {current.reason}</p>
      {current.topology?.status==="completed"&&<>
        <small>χ={current.topology.eulerCharacteristic} · {current.topology.components.length} component(s) · {current.topology.boundaryCycles.length} boundary cycle(s) · {current.topology.windingConflicts} input winding conflicts</small>
        <table aria-label="Intrinsic topology and Gauss–Bonnet evidence" style={{width:"100%",fontSize:".8em"}}><thead><tr><th>χ</th><th>Boundary</th><th>Orientable</th><th>Genus / crosscaps</th><th>GB residual</th></tr></thead>
          <tbody>{current.topology.components.map((c,i)=><tr key={i}><td>{c.eulerCharacteristic}</td><td>{c.boundaryLoops}</td><td>{c.orientable?"Yes":"No"}</td><td>{c.genus===null?`crosscaps ${c.crosscaps}`:`genus ${c.genus}`}</td><td>{fmt(c.gaussBonnetResidual)}</td></tr>)}</tbody></table>
        {current.topology.components.map((c,i)=><small key={i}>Component {i+1}: interior angle defect {fmt(c.interiorAngleDefect)} · boundary turning {fmt(c.boundaryTurning)}</small>)}
        <small>Identified seams: {current.identifiedAxes.join(", ")||"none"} · vertices identified: {current.identifiedVertices} · maximum endpoint gap: {fmt(current.maximumSeamGap)}</small>
      </>}
      {current.topology&&current.topology.status!=="completed"&&<small>Nonmanifold edges {current.topology.nonManifoldEdges} · nonmanifold vertices {current.topology.nonManifoldVertices} · isolated vertices {current.topology.isolatedVertices}</small>}
      <small>Piecewise-flat topology only; no continuous curvature-integral, embedding or solid certificate. Original Mesh unchanged. Evidence {nativeTopologyEvidenceHash(current)}</small>
    </>}
  </section>;
}
