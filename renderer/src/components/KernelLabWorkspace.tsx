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

const views = ["Calculate", "Studies", "Fields", "Quantum", "Spectral", "Notebook", "History"] as const;
type View = typeof views[number];
type Props = ComponentProps<typeof KernelLab> & {active:boolean;architecture:boolean;
  openHome:(target:"architecture"|"kernel-lab")=>void;onExit:()=>void};

export function KernelLabWorkspace({active, architecture, openHome, onExit, ...targets}: Props) {
  const [view, setView] = useState<View>("Calculate");
  const [explored,setExplored]=useState(false);
  const [visited, setVisited] = useState(false);
  const [notebook, setNotebook] = useState(false);
  const [example,setExample]=useState<LabInput>();
  const [draft,setDraft] = useState<LabInput>();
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
    if (next === "Notebook") setNotebook(true);
    setView(next);
  }
  return <>
    {(architecture||explored)&&<section id="architecture-workspace" hidden={!architecture} aria-label="Architecture workspace">
      <ArchitectureExplorerPanel embeddedLab={(target,input)=>{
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
    <div hidden={view!=="Spectral"}><SpectralLab/></div>
    {notebook && <div hidden={view!=="Notebook"}><MathNotebook draft={draft} onWorkbook={targets.onWorkbook}/></div>}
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
