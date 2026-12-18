import React,{useId,useState} from "react";
import { ARCHITECTURE_DEPENDENCY_GRAPH, ARCHITECTURE_DEPENDENCY_KINDS, exploreArchitectureDependencies,
  architectureSourceUrl,type ArchitectureCapability,type ArchitectureDependencyKind } from "@math3d/core";
const labels:Record<ArchitectureDependencyKind,string>={requires:"Mathematical / source prerequisite",
  "declares-implementation":"Implementation declaration","declares-provider":"Canonical provider declaration"};
const shorten=(value:string)=>value.length>27?value.slice(0,24)+"…":value;
export function ArchitectureDependencyExplorer({capability,onNavigateCapability,graph=ARCHITECTURE_DEPENDENCY_GRAPH}:{
  graph?:typeof ARCHITECTURE_DEPENDENCY_GRAPH;capability:ArchitectureCapability;onNavigateCapability?:(id:string)=>void;
}){
  const [direction,setDirection]=useState<"prerequisites"|"dependents">("prerequisites");
  const [kind,setKind]=useState<ArchitectureDependencyKind|"all">("requires");
  const [depth,setDepth]=useState(3);
  const [selectedId,setSelectedId]=useState("");
  const markerId=useId().replace(/:/g,"");
  const result=exploreArchitectureDependencies(graph,capability.id,{
    direction,kinds:kind==="all"?ARCHITECTURE_DEPENDENCY_KINDS:[kind],depth,maxNodes:24,
  });
  const selected=result.nodes.find(n=>n.id===selectedId)??result.nodes[0];
  const layers=[...new Set(result.nodes.map(n=>n.level))];
  const W=layers.length*208+16,H=Math.max(100,...layers.map(level=>result.nodes.filter(n=>n.level===level).length*70+16));
  const boxes=result.nodes.map(node=>({node,x:8+node.level*208,y:12+result.nodes.filter(n=>n.level===node.level).findIndex(n=>n.id===node.id)*70}));
  const positions=new Map(boxes.map(box=>[box.node.id,box]));
  return <section data-testid="architecture-dependency-explorer">
    <h3>Dependency graph</h3>
    <p>Reviewed mathematical prerequisites and declared links, not a complete runtime call trace.</p>
    <div className="architecture-dependency-controls">
      <label>Direction<select value={direction} onChange={e=>{setDirection(e.target.value==="dependents"?"dependents":"prerequisites");setSelectedId("");}}>
        <option value="prerequisites">Prerequisites / outgoing</option><option value="dependents">Dependents / incoming</option>
      </select></label>
      <label>Relationships<select value={kind} onChange={e=>{setKind(e.target.value as typeof kind);setSelectedId("");}}>
        <option value="all">All relation types</option>{ARCHITECTURE_DEPENDENCY_KINDS.map(k=><option key={k} value={k}>{labels[k]}</option>)}
      </select></label>
      <label>Depth<select value={depth} onChange={e=>setDepth(Number(e.target.value))}>{[1,2,3,4,5].map(d=><option key={d}>{d}</option>)}</select></label>
    </div>
    <p>{result.nodes.length} visible nodes · {result.edges.length} relations{result.truncated?" · depth or view limit reached":""}</p>
    {result.edges.length===0&&<p>No reviewed relations in this direction and filter.</p>}
    <div className="architecture-dependency-scroll">
      <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} role="group" aria-label="Scientific dependency map">
        <defs><marker id={markerId} markerWidth="7" markerHeight="7" refX="6" refY="3" orient="auto" markerUnits="strokeWidth"><path d="M0 0 L6 3 L0 6Z" fill="#7894b5"/></marker></defs>
        {result.edges.map(edge=>{
          const a=positions.get(edge.from)!,b=positions.get(edge.to)!;
          const forward=b.x>a.x, x1=forward?a.x+190:a.x,y1=a.y+25,x2=forward?b.x:b.x+190,y2=b.y+25;
          return <path key={edge.from+edge.to+edge.kind} className="architecture-edge"
            strokeDasharray={edge.kind==="requires"?undefined:"5 3"}
            markerEnd={`url(#${markerId})`} d={`M${x1} ${y1} C${(x1+x2)/2} ${y1} ${(x1+x2)/2} ${y2} ${x2} ${y2}`}><title>{labels[edge.kind]}: {edge.reason}</title></path>;
        })}
        {boxes.map(({node,x,y})=><g key={node.id} tabIndex={0} role="button" aria-label={node.title}
          className="architecture-svg-node" aria-pressed={selected?.id===node.id} onClick={()=>setSelectedId(node.id)}
          onKeyDown={e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();setSelectedId(node.id);}}}>
          <title>{node.title}</title><rect x={x} y={y} width="190" height="50" rx="6"/>
          <text x={x+10} y={y+20} fontSize="12" fontWeight="600">{shorten(node.title)}</text>
          <text x={x+10} y={y+37} fontSize="11">{node.kind}</text>
        </g>)}
      </svg>
    </div>
    <div className="architecture-choice-list" aria-label="Dependency nodes">{result.nodes.map(node=><button type="button" key={node.id}
      aria-pressed={selected?.id===node.id} onClick={()=>setSelectedId(node.id)}>{node.title}<small>{node.kind}</small></button>)}</div>
    {selected&&<div className="architecture-source-reference" data-testid="architecture-dependency-details">
      <strong>{selected.title}</strong><code>{selected.id}</code>
      {selected.capabilityId&&onNavigateCapability&&selected.capabilityId!==capability.id&&
        <button type="button" onClick={()=>onNavigateCapability(selected.capabilityId!)}>Open capability</button>}
      {selected.sourceLinks?.map(ref=><div key={ref.path+ref.symbol}><code>{ref.path}#{ref.symbol}</code></div>)}
      <h4>Visible relationships</h4>
      {result.edges.filter(e=>e.from===selected.id||e.to===selected.id).map(edge=>{
        const url=edge.evidence&&architectureSourceUrl(edge.evidence);
        return <div key={edge.from+edge.to+edge.kind}><strong>{labels[edge.kind]}</strong>
          <p>{positions.get(edge.from)?.node.title} → {positions.get(edge.to)?.node.title}</p>
          <p>{edge.reason}</p>{url&&<a href={url} target="_blank" rel="noopener noreferrer">Reviewed source</a>}</div>;
      })}
    </div>}
  </section>;
}
