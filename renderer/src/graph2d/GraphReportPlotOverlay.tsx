import { graph2DWorldToScreen, graphReportResultCurrent, graphReportSingularityEvents, projectSingularityTangent, type Graph2DDocument, type GraphReportResult, type GraphReportTarget,
  type Graph2DSampleSegment, type Graph2DScreenSize, type Graph2DViewport, type SingularityBranchInspection } from "@math3d/core";
export type GraphReportPlotLocation = { source: GraphReportResult["source"]; target: GraphReportTarget;
  segments: readonly Graph2DSampleSegment[]; method: string; singularity?: { result: GraphReportResult; inspection: SingularityBranchInspection } };

export function GraphReportPlotOverlay({ document, location, size, viewport, onDismiss, onSelectEvent, onSelectBranch }: {
  document: Graph2DDocument; location: GraphReportPlotLocation | null; size: Graph2DScreenSize; viewport: Graph2DViewport; onDismiss: () => void;
  onSelectEvent?: (id: string) => void; onSelectBranch?: (index: number) => void;
}) {
  if (!location || !graphReportResultCurrent(document, location)) return null;
  const project = (point: { x: number; y: number }) => {
    try { const p = graph2DWorldToScreen(viewport, size, point); return Number.isFinite(p.x) && Number.isFinite(p.y) ? p : null; } catch { return null; }
  };
  const pathParts = (points: readonly { x: number; y: number }[]) => {
    const parts: {x:number;y:number}[][] = []; let part: {x:number;y:number}[] = [];
    for (const point of points) {
      const p = project(point);
      if (p) part.push(p); else { if (part.length > 1) parts.push(part); part = []; }
    }
    if (part.length > 1) parts.push(part);
    return parts;
  };
  const singularity = location.singularity, selected = singularity?.inspection;
  if (singularity && selected) {
    if (!document.display.objects.find(o => o.objectId === location.target.objectId)?.visible) return null;
    const events = graphReportSingularityEvents(document, singularity.result);
    if (!events.some(e => e.id === selected.event.id)) return null;
    const p = selected.point && project(selected.point);
    const tangent = selected.point && selected.tangent ? projectSingularityTangent(viewport,size,selected.point,selected.tangent) : null;
    const retrace = selected.event.kind === "retraced-segment";
    const n = retrace ? 2 : selected.event.parameters.length;
    const color = (i: number) => i === 0 ? "#0f766e" : "#b45309";
    const format = (v: number | null) => v === null ? "Unavailable" : Number(v.toPrecision(8)).toString();
    return <>
      <svg className="graph2d-report-plot-overlay" viewBox={`0 0 ${size.width} ${size.height}`} aria-label="Located parametric singularity" data-testid="graph2d-report-plot-overlay">
        <defs>{[0,1].map(i => <marker key={i} id={`singularity-arrow-${i}`} markerWidth="7" markerHeight="7" refX="5" refY="3" orient="auto" markerUnits="strokeWidth"><path d="M0 0L6 3L0 6Z" fill={color(i)}/></marker>)}</defs>
        {selected.paths.flatMap((path,i) => pathParts(path.points).map((part,j) =>
          <g key={`${i}-${j}`} data-testid="singularity-branch-path" data-branch={path.branch+1}>
            <polyline points={part.map(q=>`${q.x},${q.y}`).join(" ")} fill="none" stroke={color(path.branch % 2)} strokeWidth={path.branch===selected.branchIndex?5:3} strokeDasharray={retrace ? path.branch===0?"8 5":"2 5" : "none"} opacity=".9"/>
            {retrace && part.length > 2 && (() => { const i = Math.floor(part.length/2), a = part[i-1]!, b = part[i]!;
              return <path d={`M${a.x} ${a.y}L${b.x} ${b.y}`} stroke={color(path.branch % 2)} strokeWidth="2" markerEnd={`url(#singularity-arrow-${path.branch % 2})`}/>; })()}
          </g>))}
        {tangent && <line data-testid="singularity-tangent" data-tangent-kind={selected.tangentKind}
          x1={tangent.anchor.x-54*tangent.unit.x} y1={tangent.anchor.y-54*tangent.unit.y} x2={tangent.anchor.x+54*tangent.unit.x} y2={tangent.anchor.y+54*tangent.unit.y}
          stroke="#2563eb" strokeWidth="2.5" strokeDasharray={selected.tangentKind==="limiting"?"5 3":undefined}/>}
        {events.map(e => {
          const at = e.point && project(e.point); if (!at) return null;
          const active = e.id === selected.event.id, candidate = e.evidence === "candidate", c = candidate ? "#b45309" : "#0f766e";
          const shape = e.kind.includes("cusp") ? "triangle" : e.kind.includes("tangential") ? "diamond" : e.kind === "multibranch-meeting" ? "square" : "circle";
          return <g key={e.id} transform={`translate(${at.x} ${at.y})`} data-testid="singularity-marker" data-kind={e.kind} data-selected={active} role="button" tabIndex={0}
            aria-label={`Locate ${e.kind} (${e.parameters.join(", ")})${candidate?" candidate":""}`}
            className="graph2d-singularity-marker" onPointerDown={e=>e.stopPropagation()} onClick={ev=>{ev.stopPropagation();onSelectEvent?.(e.id);}}
            onKeyDown={ev=>{if(ev.key==="Enter"||ev.key===" "){ev.preventDefault();ev.stopPropagation();onSelectEvent?.(e.id);}}}>
            <title>{`${e.kind} · ${candidate?"candidate":"numerically supported"} · t=${e.parameters.join(", ")}`}</title>
            {active && <circle r="13" fill="none" stroke={c} strokeWidth="2.5"/>}
            <g fill="#fff" stroke={c} strokeWidth="2.5" strokeDasharray={candidate?"3 2":undefined}>
              {shape === "triangle" ? <path d="M0 -8L8 7H-8Z"/> : shape === "diamond" ? <path d="M0 -8L8 0L0 8L-8 0Z"/> : shape === "square" ? <rect x="-7" y="-7" width="14" height="14"/> : <circle r="7"/>}
            </g>
          </g>;
        })}
        {p && <circle data-testid="singularity-visit-point" cx={p.x} cy={p.y} r="3.5" fill="#2563eb" stroke="white" strokeWidth="1"/>}
      </svg>
      <aside className="graph2d-report-location graph2d-singularity-inspector" aria-label="Singularity branch inspection" data-testid="singularity-inspector">
        <strong>{selected.event.kind} · {selected.event.evidence === "candidate" ? "candidate" : "numerically supported"}</strong>
        <small>{retrace ? `${selected.event.orientation} traversal · dashed paths are sampled interval candidates` : "Diamond: tangency · triangle: cusp · square: multibranch · dashed: candidate"}</small>
        <div className="graph2d-singularity-branches" role="group" aria-label="Select parameter visit">
          {Array.from({length:Math.min(n,256)},(_,i)=><button key={i} aria-pressed={i===selected.branchIndex} onClick={()=>onSelectBranch?.(i)}>{retrace?`Interval ${i+1}`:`t = ${format(selected.event.parameters[i] ?? null)}`}</button>)}
        </div>
        {retrace && <small>{selected.event.intervals!.map((r,i)=>`Visit ${i+1}: [${format(r.min)}, ${format(r.max)}]`).join(" · ")}</small>}
        <small>t = {format(selected.parameter)} · x = {format(selected.point?.x ?? null)} · y = {format(selected.point?.y ?? null)}</small>
        <small>Speed {format(selected.speed)} · {selected.tangentKind==="limiting"?"Limiting tangent (not a regular derivative)":selected.tangentKind==="regular"?"Regular tangent":"Tangent unavailable"} · curvature {format(selected.curvature)}</small>
        <small>Separate local source probe ({selected.evaluations}/256 raw evaluations); {selected.method}. {retrace?"Not a certified overlap.":"Classification unchanged."}</small>
        <button onClick={onDismiss}>Dismiss report highlight</button>
      </aside>
    </>;
  }
  const point = location.target.point ? project(location.target.point) : null;
  const kind = document.source.objects.find(o => o.id === location.target.objectId)?.kind;
  const interval = kind === "polar" || kind === "parametric" ? undefined : location.target.interval, a = interval ? project({ x: interval.min, y: 1 }) : null,
    b = interval ? project({ x: interval.max, y: 1 }) : null;
  return <>
    <svg className="graph2d-report-plot-overlay" viewBox={`0 0 ${size.width} ${size.height}`} aria-label="Located Graph report result" data-testid="graph2d-report-plot-overlay">
      {a && b && <rect x={Math.min(a.x, b.x)} y="0" width={Math.abs(b.x - a.x)} height={size.height} fill="#0f766e" opacity=".08" />}
      {location.segments.flatMap((segment,i)=>pathParts(segment.points).map((part,j)=><polyline key={`${i}-${j}`} points={part.map(p=>`${p.x},${p.y}`).join(" ")} fill="none" stroke="#0f766e" strokeWidth="3" strokeDasharray="7 3"/>))}
      {point && <g><circle cx={point.x} cy={point.y} r="12" fill="#fff" stroke="#0f766e" strokeWidth="3" />
        <path d={`M${point.x - 18} ${point.y}H${point.x + 18}M${point.x} ${point.y - 18}V${point.y + 18}`} stroke="#0f766e" strokeWidth="1.5" /></g>}
    </svg>
    <aside className="graph2d-report-location" role="status"><strong>Report: {location.target.label}</strong><small>Numerical · {location.method} · source r{location.source.revision}</small>
      <button onClick={onDismiss}>Dismiss report highlight</button></aside>
  </>;
}
