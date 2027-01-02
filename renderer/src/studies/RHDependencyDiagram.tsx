import { useState } from "react";
import { RH_THEORY_KINDS, type TheoryNode } from "./rhTheoryAdapter";

export function RHDependencyDiagram({ nodes, selected, select }: {
  nodes: readonly TheoryNode[]; selected: string; select: (id:string)=>void;
}) {
  const [filter,setFilter] = useState("");
  const [zoom,setZoom] = useState(1);
  const remaining = new Set(nodes.map(node=>node.reference.checksum));
  const ranks = new Map<string,number>();
  while (remaining.size) {
    const layer = nodes.filter(node=>remaining.has(node.reference.checksum) &&
      node.prerequisites.every(prerequisite=>ranks.has(prerequisite)));
    if (!layer.length) break;
    for (const node of layer) {
      const id=node.reference.checksum;
      ranks.set(id,Math.max(-1,...node.prerequisites.map(key=>ranks.get(key)!))+1);
      remaining.delete(id);
    }
  }
  const columns = new Map<number,number>();
  const entries = nodes.filter(node=>!filter || node.kind === filter).map(node=>{
    const column = Math.min(7,ranks.get(node.reference.checksum) ?? 7);
    const row = columns.get(column) ?? 0;
    columns.set(column,row+1);
    return {node,x:18+column*230,y:16+row*66};
  });
  const byId = new Map(entries.map(entry=>[entry.node.reference.checksum,entry]));
  const width = Math.max(240,...entries.map(entry=>entry.x+224)), height = Math.max(95,...entries.map(entry=>entry.y+65));
  return <section aria-label="Theory dependency diagram">
    <div className="rhw-tools"><label>Dependency type <select value={filter} onChange={e=>setFilter(e.target.value)}>
      <option value="">All</option>{RH_THEORY_KINDS.map(kind=><option key={kind}>{kind}</option>)}</select></label>
      <label>Diagram zoom <input type="range" min=".5" max="2" step=".1" value={zoom}
        onChange={e=>setZoom(e.target.valueAsNumber)} /></label></div>
    {!entries.length && <p>No entries match this type.</p>}
    {!!remaining.size && <p>The supplied data contains circular dependencies. A separate column shows unresolved ranks.</p>}
    <div style={{overflow:"auto",maxHeight:340,border:"1px solid #c6d6db",borderRadius:8}}>
      <svg width={width*zoom} height={height*zoom} viewBox={`0 0 ${width} ${height}`} aria-label="Declared prerequisite graph">
        {entries.flatMap(({node,x,y})=>node.prerequisites.map(id=>{
          const first=byId.get(id);
          return first && <path key={node.reference.checksum+id}
            d={`M${first.x+192},${first.y+24} C${first.x+215},${first.y+24} ${x-26},${y+24} ${x},${y+24}`}
            stroke="#587480" strokeWidth="1.4" fill="none" />;
        }))}
        {entries.map(({node,x,y})=>{
          const id=node.reference.checksum, active=id===selected;
          const name=node.title ?? node.reference.declaration?.name ?? node.reference.chapterId;
          return <g key={id} role="button" aria-label={name} aria-pressed={active} tabIndex={0} style={{cursor:"pointer"}}
            onClick={()=>select(id)} onKeyDown={e=>{if(e.key==="Enter" || e.key===" "){e.preventDefault();select(id);}}}>
            <title>{name}</title><rect x={x} y={y} width={192} height={48} rx={7}
              fill={active?"#c9eeea":"#f2f7f8"} stroke={active?"#005f73":"#91aab3"} strokeWidth={active?2:1} />
            <text x={x+10} y={y+16} fill="#315963" fontSize="11">{node.kind ?? "Pinned chapter"}</text>
            <text x={x+10} y={y+34} fill="#17283c" fontSize="13">{name.length > 24 ? name.slice(0,23)+"…" : name}</text>
          </g>;
        })}
      </svg>
    </div>
  </section>;
}
