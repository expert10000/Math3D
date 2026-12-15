import React, { useState } from "react";
import { ARCHITECTURE_PROJECTION, architectureEntriesForNode,
  type ArchitectureNodeId } from "@math3d/core";
import "./ArchitectureExplorerPanel.css";

const model = ARCHITECTURE_PROJECTION;
const W = 940, H = 550, rowHeight = 91, nodeHeight = 62;
const boxes = model.nodes.map(node => {
  const row = model.nodes.filter(n => n.row === node.row);
  const slot = W / row.length, width = Math.min(slot - 20, 850);
  return { node, x: (row.indexOf(node) + .5) * slot - width / 2,
    y: 8 + node.row * rowHeight, width, height: nodeHeight };
});
const boxById = new Map(boxes.map(box => [box.node.id, box]));
export function ArchitectureMap({ selected, onSelect }: {
  selected: ArchitectureNodeId; onSelect: (id: ArchitectureNodeId) => void;
}) {
  return <div className="architecture-map">
    <svg viewBox={`0 0 ${W} ${H}`} role="group" aria-label="Conceptual Math3D architecture"
      data-testid="architecture-svg">
      <title>Conceptual Math3D scientific architecture</title>
      <desc>Choose a layer to explore the existing scientific capability catalogue. Connections represent conceptual flow, not runtime dependency evidence.</desc>
      {model.edges.map(edge => {
        const a = boxById.get(edge.from)!, b = boxById.get(edge.to)!;
        const x1=a.x+a.width/2, y1=a.y+a.height, x2=b.x+b.width/2, y2=b.y, mid=(y1+y2)/2;
        return <path key={edge.from+":"+edge.to} data-testid="architecture-edge"
          className="architecture-edge" d={`M${x1} ${y1} V${mid} H${x2} V${y2}`} />;
      })}
      {boxes.map(({node,x,y,width,height}) => <g key={node.id} tabIndex={0} role="button"
        aria-label={node.title} aria-pressed={selected === node.id} className="architecture-svg-node"
        data-testid={`architecture-node-${node.id}`} onClick={()=>onSelect(node.id)}
        onKeyDown={event=>{ if(event.key==="Enter" || event.key===" ") {event.preventDefault();onSelect(node.id);} }}>
        <rect x={x} y={y} width={width} height={height} rx={8}/>
        <text x={x+width/2} y={y+25} textAnchor="middle" className="architecture-node-title">{node.title}</text>
        <text x={x+width/2} y={y+44} textAnchor="middle" className="architecture-node-subtitle">{node.subtitle}</text>
      </g>)}
    </svg>
    <div className="architecture-node-list" role="group" aria-label="Architecture layer list">
      {model.nodes.map(node => <button type="button" key={node.id} onClick={()=>onSelect(node.id)}
        data-testid={`architecture-list-${node.id}`} aria-pressed={selected===node.id}>{node.title}</button>)}
    </div>
  </div>;
}

export function ArchitectureExplorerPanel({ onClose }: { onClose: () => void }) {
  const [selected,setSelected] = useState<ArchitectureNodeId>("mathematical-kernel");
  const node = model.nodes.find(n=>n.id===selected)!;
  const entries = architectureEntriesForNode(selected);
  return <section className="architecture-explorer-panel" aria-label="Architecture and capabilities"
    data-testid="architecture-explorer-panel" onKeyDown={event=>{if(event.key==="Escape")onClose();}}>
    <header className="architecture-header">
      <div><h2>Architecture &amp; capabilities</h2><p>Explore the two kernels and registered scientific capabilities.</p></div>
      <button type="button" onClick={onClose} aria-label="Close architecture">Close</button>
    </header>
    <div className="architecture-body">
      <ArchitectureMap selected={selected} onSelect={setSelected}/>
      <section className="architecture-details" aria-label="Architecture node details">
        <h3>{node.title}</h3><p>{node.description}</p>
        <p>{entries.length} catalogue entries in this scope</p>
        {node.sourceReferences.length>0&&<ul>{node.sourceReferences.map(ref=><li key={ref}><code>{ref}</code></li>)}</ul>}
      </section>
    </div>
  </section>;
}
