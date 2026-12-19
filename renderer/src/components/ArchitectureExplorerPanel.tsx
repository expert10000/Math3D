import {ArchitectureReferences} from "./ArchitectureReferences";
import {ArchitectureEngines} from "./ArchitectureEngines";
import type {LabInput} from "../kernel/kernelLab";
import { MathNotebook } from "./MathNotebook";
import { CapabilityExplorer } from "./CapabilityExplorer";
import { ReproducibilityDashboard } from "./ReproducibilityDashboard";
import { JourneyBuilder } from "./JourneyBuilder";
import { TheoremExplorer } from "./TheoremExplorer";
import { KernelLab } from "./KernelLab";
import { ProviderExplorer } from "./ProviderExplorer";
import { AlgorithmExplorer } from "./AlgorithmExplorer";
import React, { useEffect, useState } from "react";
import { ARCHITECTURE_PROJECTION, architectureEntriesForNode, ARCHITECTURE_DOMAIN_LABELS, ARCHITECTURE_FAMILY_LABELS,
  atlasSurfaceReferenceFromSearch, type ArchitectureNodeId, type AtlasSurfaceReference } from "@math3d/core";
import { architectureBack, architectureLink, architectureNavigate, architectureUp,
  DEFAULT_ARCHITECTURE_SELECTION, matchingArchitectureEntries, readArchitectureLink,
  type ArchitectureSelection, type ArchitectureNavigation } from "./architectureNavigation";
import type { Workbook } from "@math3d/workbook";
import { ArchitectureBackendMatrix } from "./ArchitectureBackendMatrix";
import { ArchitectureCapabilityInspector } from "./ArchitectureCapabilityInspector";
import { ArchitectureAstExplorer } from "./ArchitectureAstExplorer";
import { ArchitectureAssumptionsInspector } from "./ArchitectureAssumptionsInspector";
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

const familyLabel = (id: string) => ARCHITECTURE_FAMILY_LABELS[id] ?? id;
const getInitialLocation = () => typeof window === "undefined"
  ? { selection: DEFAULT_ARCHITECTURE_SELECTION, invalid: false }
  : readArchitectureLink(window.location.href);

export function ArchitectureExplorerPanel({ embeddedLab, onReference, expand, onClose, initialSelection, initialAtlas, onOpenWorkbook, startLab, onGraph, onSurface, onAlgebra }: { onReference?:(kind:"spectral"|"density"|"commands")=>void; embeddedLab?:(target:"Notebook"|"Calculate"|"Spectral",example?:LabInput)=>void; expand?:(target:"architecture"|"kernel-lab")=>void; startLab?:boolean; onGraph?:()=>void; onSurface?:()=>void; onAlgebra?:()=>void; onClose: () => void; initialSelection?:ArchitectureSelection; initialAtlas?:AtlasSurfaceReference; onOpenWorkbook?:(workbook:Workbook)=>void }) {
  const [initial] = useState(getInitialLocation);
  const [linkedAtlas]=useState<AtlasSurfaceReference|undefined>(()=>{
    if(initialAtlas)return initialAtlas;
    try{return typeof window==="undefined"?undefined:atlasSurfaceReferenceFromSearch(window.location.search)??undefined;}catch{return undefined;}
  });
  const [navigation,setNavigation] = useState<ArchitectureNavigation>(()=>({current:initialSelection??initial.selection,history:[]}));
  const [query,setQuery] = useState("");
  const [example,setExample]=useState<LabInput>();
  const [view,setView] = useState<"symbolic-references"|"solid-references"|"graph-references"|"surface-references"|"references"|"engines"|"notebook"|"api"|"dashboard"|"journeys"|"theorems"|"lab"|"comparison"|"steps"|"architecture"|"backends"|"ast"|"assumptions">(startLab?"lab":"architecture");
  const [stepsOpened,setAlgorithmExplorerOpened]=useState(false);
  const [comparisonOpened,setProviderExplorerOpened]=useState(false);
  const [referencesOpened,setReferencesOpened]=useState(false);
  const [notebookOpened,setNotebookOpened]=useState(false);
  const [labOpened,setKernelLabOpened]=useState(!!startLab);
  const [theoremsOpened,setTheoremExplorerOpened]=useState(false);
  const [journeysOpened,setJourneyBuilderOpened]=useState(false);
  const [dashboardOpened,setReproducibilityDashboardOpened]=useState(false);
  const [apiOpened,setCapabilityExplorerOpened]=useState(false);
  const [backendsOpened,setBackendsOpened]=useState(false);
  const [astOpened,setAstOpened]=useState(false);
  const [assumptionsOpened,setAssumptionsOpened]=useState(false);
  const [linkUnavailable,setLinkUnavailable] = useState(false);
  const selected = navigation.current;
  const node = model.nodes.find(n=>n.id===selected.node)!;
  const entries = architectureEntriesForNode(selected.node);
  const matching = matchingArchitectureEntries(selected,query);
  const domains=[...new Set(entries.map(e=>e.module))];
  const families=[...new Set(entries.filter(e=>e.module===selected.module).map(e=>e.category))];
  const capability=entries.find(e=>e.id===selected.capability);
  const navigate=(selection:ArchitectureSelection)=>{
    setQuery(""); setNavigation(state=>architectureNavigate(state,selection));
  };
  const close=()=>{
    if(!embeddedLab&&typeof window!=="undefined") {
      try { window.history.replaceState(window.history.state,"",architectureLink(window.location.href,null)); }
      catch { /* File URL or host-controlled history; close remains available. */ }
    }
    onClose();
  };
  useEffect(()=>{
    if(embeddedLab)return;
    try { window.history.replaceState(window.history.state,"",architectureLink(window.location.href,selected)); }
    catch { setLinkUnavailable(true); }
  },[selected]);
  return <section className="architecture-explorer-panel" aria-label="Architecture and capabilities"
    data-testid={embeddedLab?"architecture-workspace-panel":"architecture-explorer-panel"} onKeyDown={event=>{if(event.key==="Escape")close();}}>
    <header className="architecture-header">
      <div><h2>{embeddedLab?"Architecture Explorer":"Architecture & capabilities"}</h2><p>Explore the two kernels and registered scientific capabilities.</p></div>
      {expand&&<button type="button" onClick={()=>{close();expand(view==="lab"?"kernel-lab":"architecture");}}>
        {view==="lab"?"Open Kernel Lab workspace":"Open Architecture workspace"}
      </button>}
      <button type="button" onClick={close} aria-label="Close architecture">Close</button>
    </header>
    <nav className="architecture-view-tabs" aria-label="Architecture explorer views">
      <button type="button" aria-pressed={view==="architecture"} onClick={()=>setView("architecture")}>Architecture</button>
      <button type="button" aria-pressed={view==="backends"} onClick={()=>{setBackendsOpened(true);setView("backends");}}>Backend matrix</button>
      <button type="button" aria-pressed={view==="engines"} onClick={()=>setView("engines")}>Engine diagnostics</button>
      <button type="button" aria-pressed={view==="references"} onClick={()=>{setReferencesOpened(true);setView("references");}}>Quantum checks</button>
      <button type="button" aria-pressed={view==="surface-references"} onClick={()=>setView("surface-references")}>Surface checks</button>
      <button type="button" aria-pressed={view==="graph-references"} onClick={()=>setView("graph-references")}>Graph checks</button>
      <button type="button" aria-pressed={view==="symbolic-references"} onClick={()=>setView("symbolic-references")}>Symbolic checks</button>
      <button type="button" aria-pressed={view==="solid-references"} onClick={()=>setView("solid-references")}>Solid checks</button>
      <button type="button" aria-pressed={view==="ast"} onClick={()=>{setAstOpened(true);setView("ast");}}>AST explorer</button>
      <button type="button" aria-pressed={view==="assumptions"} onClick={()=>{setAssumptionsOpened(true);setView("assumptions");}}>Assumptions &amp; domain</button>
      <button type="button" aria-pressed={view==="steps"} onClick={()=>{setAlgorithmExplorerOpened(true);setView("steps");}}>Algorithm steps</button>
      <button type="button" aria-pressed={view==="comparison"} onClick={()=>{setProviderExplorerOpened(true);setView("comparison");}}>Compare engines</button>
      <button type="button" aria-pressed={view==="lab"} onClick={()=>{if(embeddedLab)return embeddedLab("Calculate");setKernelLabOpened(true);setView("lab");}}>Kernel Lab</button>
      <button type="button" aria-pressed={view==="notebook"} onClick={()=>{if(embeddedLab)return embeddedLab("Notebook");setNotebookOpened(true);setView("notebook");}}>Notebook</button>
      <button type="button" aria-pressed={view==="theorems"} onClick={()=>{setTheoremExplorerOpened(true);setView("theorems");}}>Theorem graph</button>
      <button type="button" aria-pressed={view==="journeys"} onClick={()=>{setJourneyBuilderOpened(true);setView("journeys");}}>Journey builder</button>
      <button type="button" aria-pressed={view==="dashboard"} onClick={()=>{setReproducibilityDashboardOpened(true);setView("dashboard");}}>Reproducibility</button>
      <button type="button" aria-pressed={view==="api"} onClick={()=>{setCapabilityExplorerOpened(true);setView("api");}}>API & CLI</button>
    </nav>
    <div className="architecture-ast-container" hidden={view!=="steps"}>
      {stepsOpened&&<AlgorithmExplorer/>}
    </div>
    <div className="architecture-ast-container" hidden={view!=="comparison"}>
      {comparisonOpened&&<ProviderExplorer/>}
    </div>
    <div className="architecture-ast-container" hidden={view!=="lab"}>
      {labOpened&&<KernelLab example={example} onWorkbook={onOpenWorkbook?book=>{onOpenWorkbook(book);close();}:undefined} onSurface={onSurface?()=>{onSurface();close();}:undefined} onGraph={onGraph?()=>{onGraph();close();}:undefined} onAlgebra={onAlgebra?()=>{onAlgebra();close();}:undefined}/>}
    </div>
    <div className="architecture-ast-container" hidden={view!=="notebook"}>
      {notebookOpened&&<MathNotebook onWorkbook={onOpenWorkbook?book=>{onOpenWorkbook(book);close();}:undefined}/>}
    </div>
    <div className="architecture-ast-container" hidden={view!=="theorems"}>
      {theoremsOpened&&<TheoremExplorer/>}
    </div>
    <div className="architecture-ast-container" hidden={view!=="journeys"}>
      {journeysOpened&&<JourneyBuilder atlas={linkedAtlas} targets={{
        graph:onGraph?()=>{onGraph();close();}:undefined,surface:onSurface?()=>{onSurface();close();}:undefined,
        algebra:onAlgebra?()=>{onAlgebra();close();}:undefined}} onWorkbook={onOpenWorkbook?book=>{onOpenWorkbook(book);close();}:undefined}/>}
    </div>
    <div className="architecture-ast-container" hidden={view!=="dashboard"}>
      {dashboardOpened&&<ReproducibilityDashboard/>}
    </div>
    <div className="architecture-ast-container" hidden={view!=="api"}>
      {apiOpened&&<CapabilityExplorer/>}
    </div>
    {view==="symbolic-references"&&<div className="architecture-ast-container">
      <ArchitectureReferences symbolic open={onReference}/>
    </div>}
    {view==="solid-references"&&<div className="architecture-ast-container">
      <ArchitectureReferences solids open={onReference}/>
    </div>}
    {view==="graph-references"&&<div className="architecture-ast-container">
      <ArchitectureReferences graphs open={onReference}/>
    </div>}
    {view==="surface-references"&&<div className="architecture-ast-container">
      <ArchitectureReferences surfaces open={onReference}/>
    </div>}
    <div className="architecture-ast-container" hidden={view!=="references"}>
      {referencesOpened&&<ArchitectureReferences open={onReference}/>}
    </div>
    {view==="engines"&&<div className="architecture-ast-container">
      <ArchitectureEngines open={input=>{
        if(embeddedLab)return embeddedLab("Calculate",input);
        setExample(input);setKernelLabOpened(true);setView("lab");
      }} openSpectral={embeddedLab?()=>embeddedLab("Spectral"):undefined}/>
    </div>}
    <div className="architecture-matrix-container" hidden={view!=="backends"}>
      {backendsOpened&&<ArchitectureBackendMatrix onNavigateCapability={id=>{
        const target=model.entries.find(e=>e.id===id);
        if(!target)return;
        navigate({node:"mathematical-kernel",module:target.module,family:target.category,capability:id});setView("architecture");
      }}/>}
    </div>
    <div className="architecture-ast-container" hidden={view!=="ast"}>
      {astOpened&&<ArchitectureAstExplorer/>}
    </div>
    <div className="architecture-assumptions-container" hidden={view!=="assumptions"}>
      {assumptionsOpened&&<ArchitectureAssumptionsInspector/>}
    </div>
    {view==="architecture"&&<div className="architecture-body">
      <ArchitectureMap selected={selected.node} onSelect={id=>navigate({node:id})}/>
      <section className="architecture-details" aria-label="Architecture node details">
        <nav className="architecture-breadcrumbs" aria-label="Architecture breadcrumb">
          <button type="button" onClick={()=>navigate({node:selected.node})}>{node.title}</button>
          {selected.module&&<button type="button" onClick={()=>navigate({node:selected.node,module:selected.module})}>{ARCHITECTURE_DOMAIN_LABELS[selected.module]}</button>}
          {selected.family&&<button type="button" onClick={()=>navigate({node:selected.node,module:selected.module,family:selected.family})}>{familyLabel(selected.family)}</button>}
          {capability&&<span aria-current="page">{capability.title}</span>}
        </nav>
        <div className="architecture-nav-actions">
          <button type="button" disabled={!navigation.history.length} onClick={()=>{setQuery("");setNavigation(architectureBack);}}>Back</button>
          <button type="button" disabled={!architectureUp(selected)} onClick={()=>{const up=architectureUp(selected);if(up)navigate(up);}}>Up</button>
        </div>
        {initial.invalid&&<p role="status">Unknown or invalid architecture link. Opened the Mathematical Kernel.</p>}
        {linkUnavailable&&<p role="status">This host does not support URL selection persistence.</p>}
        {capability ? <ArchitectureCapabilityInspector key={capability.id} capability={capability} initialAtlas={capability.id===(initialSelection??initial.selection).capability?linkedAtlas:undefined} onOpenWorkflow={close} onOpenWorkbook={onOpenWorkbook?workbook=>{onOpenWorkbook(workbook);close();}:undefined} onNavigateCapability={id=>{
          const target=model.entries.find(e=>e.id===id);
          if(!target)return;
          const scope=entries.some(e=>e.id===id)?selected.node:"mathematical-kernel";
          navigate({node:scope,module:target.module,family:target.category,capability:id});
        }}/> : <>
          <h3>{selected.family?familyLabel(selected.family):selected.module?ARCHITECTURE_DOMAIN_LABELS[selected.module]:node.title}</h3>
          {!selected.module&&<><p>{node.description}</p><p>{entries.length} catalogue entries in this scope</p>
            {node.sourceReferences.length>0&&<ul>{node.sourceReferences.map(ref=><li key={ref}><code>{ref}</code></li>)}</ul>}</>}
          {entries.length>0&&<>
            <label className="architecture-search">Search in this scope
              <input value={query} onChange={event=>setQuery(event.target.value)} placeholder="Search capabilities or IDs" />
            </label>
            {!query.trim()&&!selected.module&&<div className="architecture-choice-list" aria-label="Mathematical domains">
              {domains.map(module=><button type="button" key={module} data-testid={`architecture-domain-${module}`}
                onClick={()=>navigate({node:selected.node,module})}>{ARCHITECTURE_DOMAIN_LABELS[module]}</button>)}
            </div>}
            {!query.trim()&&selected.module&&!selected.family&&<div className="architecture-choice-list" aria-label="Capability families">
              {families.map(family=><button type="button" key={family} data-testid={`architecture-family-${family}`}
                onClick={()=>navigate({node:selected.node,module:selected.module,family})}>{familyLabel(family)}</button>)}
            </div>}
            {(query.trim()||selected.family)&&<div className="architecture-choice-list" aria-label="Mathematical capabilities">
              {matching.length===0&&<p>No matching capabilities.</p>}
              {matching.map(entry=><button type="button" key={entry.id} data-testid={`architecture-capability-${entry.id}`}
                onClick={()=>navigate({node:selected.node,module:entry.module,family:entry.category,capability:entry.id})}>{entry.title}<small>{entry.id}</small></button>)}
            </div>}
          </>}
          {!entries.length&&<p>No capability links are catalogued for this architecture node.</p>}
        </>}
      </section>
    </div>}
  </section>;
}
