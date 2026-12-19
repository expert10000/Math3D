import {CommandNotebook,restoreCommands} from "./CommandNotebook";
import type {CommandRequest} from "./GlobalMathBar";
import type {OpenSolids} from "./SolidCommandView";
import type {OpenCommandSurface} from "./SurfaceCommandView";
import {NativeCommandCell} from "./NativeCommandCell";
import {DensityLab,type DensitySeed} from "./DensityLab";
import {SpectralLab} from "./SpectralLab";
import {QuantumLab} from "./QuantumLab";
import {ArchitectureExplorerPanel} from "./ArchitectureExplorerPanel";
import {FieldExplorerLab} from "./FieldExplorerLab";
import {useEffect, useRef, useState, type ComponentProps} from "react";
import {KernelLab,LabStudies} from "./KernelLab";
import {MathNotebook} from "./MathNotebook";
import {StudyHistory} from "./StudyHistory";
import {readLab, type LabInput} from "../kernel/kernelLab";
import "./KernelLabWorkspace.css";

const views = ["Calculate", "Studies", "Fields", "Quantum", "Spectral", "Density", "Commands", "Notebook", "History"] as const;
type View = typeof views[number];
type Props = ComponentProps<typeof KernelLab> & {request?:CommandRequest;onSolids?:OpenSolids;onCommandSurface?:OpenCommandSurface;active:boolean;architecture:boolean;initialView?:"Calculate"|"Spectral"|"Density";
  openHome:(target:"architecture"|"kernel-lab")=>void;onExit:()=>void};

export function KernelLabWorkspace({request,active, architecture, openHome, onExit, onSolids, onCommandSurface, initialView="Calculate", ...targets}: Props) {
  const [view, setView] = useState<View>(initialView);
  const [density,setDensity]=useState<{seed?:DensitySeed;id:number}>();
  const [xxExample,setXXExample]=useState(0);
  const [densityVisited,visitDensity]=useState(initialView==="Density");
  const [explored,setExplored]=useState(false);
  const [visited, setVisited] = useState(false);
  const [notebook, setNotebook] = useState(false);
  const [example,setExample]=useState<LabInput>();
  const [draft,setDraft] = useState<LabInput>();
  const [commands,changeCommands]=useState<string[]>(restoreCommands);
  const [currentRequest,issue]=useState<CommandRequest>();
  useEffect(()=>{if(request){issue(request);setView("Commands");}},[request]);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if(architecture)setExplored(true);
    if (active) {
      setVisited(true);
      heading.current?.focus({preventScroll:true});
      heading.current?.scrollIntoView({block:"nearest"});
    }
  }, [active,architecture]);
  if (!active && !visited && !architecture && !explored) return null;
  function select(next: View) {
    if (next === "Density") visitDensity(true);
    if (next === "Notebook") setNotebook(true);
    setView(next);
  }
  return <>
    {(architecture||explored)&&<section id="architecture-workspace" hidden={!architecture} aria-label="Architecture workspace">
      <ArchitectureExplorerPanel onReference={kind=>{
        if(kind==="commands")select("Commands");
        else if(kind==="spectral"){setXXExample(n=>n+1);select("Spectral");}
        else {setDensity(previous=>({id:(previous?.id??0)+1}));select("Density");}
        openHome("kernel-lab");
      }} embeddedLab={(target,input)=>{
        if(input)setExample(input);
        select(target);openHome("kernel-lab");
      }}
        onClose={onExit} onGraph={targets.onGraph} onAlgebra={targets.onAlgebra}
        onSurface={targets.onSurface} onOpenWorkbook={targets.onWorkbook}/>
    </section>}
    {(active||visited)&&<section id="kernel-lab-workspace" hidden={!active} aria-label="Kernel Lab workspace"
    onKeyDown={event => event.stopPropagation()}>
    <header className="lab-workspace-header">
      <h2 tabIndex={-1} ref={heading}><span aria-hidden="true">∑</span> Kernel Lab</h2>
      <div role="toolbar" aria-label="Kernel Lab tools" onKeyDown={e => {
        if (!["ArrowLeft","ArrowRight","Home","End"].includes(e.key)) return;
        e.preventDefault();
        const i = e.key==="Home" ? 0 : e.key==="End" ? views.length-1 :
          (views.indexOf(view) + (e.key==="ArrowLeft" ? -1 : 1) + views.length) % views.length;
        select(views[i]);
        e.currentTarget.querySelectorAll("button")[i].focus();
      }}>
        {views.map(name => <button key={name} type="button" aria-pressed={name===view}
          tabIndex={name===view ? 0 : -1} onClick={() => select(name)}>{name}</button>)}
      </div>
      <button type="button" onClick={()=>openHome("architecture")}>Explore architecture</button>
    </header>
    <div hidden={view!=="Calculate"}><KernelLab {...targets} example={example} separateStudies onCell={input=>{setDraft({...input});select("Notebook");}}/></div>
    <div hidden={view!=="Studies"}><LabStudies/></div>
    <div hidden={view!=="Fields"}><FieldExplorerLab active={active&&view==="Fields"}/></div>
    <div hidden={view!=="Quantum"}><QuantumLab/></div>
    <div hidden={view!=="Spectral"}><SpectralLab key={xxExample} reference={xxExample>0} onInspect={seed=>{
      setDensity(previous=>({seed,id:(previous?.id??0)+1}));select("Density");
    }}/></div>
    {densityVisited&&<div hidden={view!=="Density"}><DensityLab key={density?.id??0} seed={density?.seed}/></div>}
    <div hidden={view!=="Commands"}><NativeCommandCell request={currentRequest}
      append={commands.length<64?source=>{changeCommands([...commands,source]);select("Notebook");}:undefined} onSolids={onSolids} onGraph={targets.onGraph} onOpen={onCommandSurface}/></div>
    {notebook && <div hidden={view!=="Notebook"}><MathNotebook draft={draft} onWorkbook={targets.onWorkbook}/>
      <CommandNotebook cells={commands} change={changeCommands} open={source=>{issue({source,run:false});select("Commands");}}/></div>}
    {view==="History" && <RecentStudies/>}
  </section>}
  </>;
}

function RecentStudies() {
  const [saved] = useState(() => {
    try {return readLab(window.localStorage);}
    catch {return null;}
  });
  return <>
    {saved===null && <p role="alert">Saved runs are unavailable. Session history is still shown.</p>}
    <StudyHistory saved={saved??[]} expanded/>
  </>;
}
