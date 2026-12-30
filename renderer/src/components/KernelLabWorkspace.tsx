import {SectionLab} from "./SectionLab";
import {ExperimentNotebook} from "./ExperimentNotebook";
import {CommandBar,NotebookPrograms,type BarRequest} from "./CommandBar";
import {useCommandWorkspace} from "./CommandWorkspace";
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
import type { LinkedProfileEvidence } from "../studies/studyProfile";
import { MAX_PROFILE_EVIDENCE_BYTES, readProfileEvidence } from "../studies/profileEvidenceArchive";
import { GuidedReportArchive } from "../studies/GuidedReportArchive";
import { RHFieldExplorer, type RHFieldHandoff } from "../studies/RHFieldExplorer";
import type { RHStudyState } from "@math3d/core";
import "./KernelLabWorkspace.css";

const views = ["Calculate", "Studies", "Fields", "Quantum", "Spectral", "Density", "Commands", "Notebook", "History"] as const;
type View = typeof views[number];
type Props = ComponentProps<typeof KernelLab> & {bar?:BarRequest|null;closeBar?:()=>void;geometry?:ComponentProps<typeof NativeCommandCell>["geometry"];onSolids?:OpenSolids;onCommandSurface?:OpenCommandSurface;onCommandCurve?:import("./SpaceCurveView").CurveTarget;active:boolean;architecture:boolean;initialView?:"Calculate"|"Spectral"|"Density";
  profile?: LinkedProfileEvidence; downloadProfile?: (evidence: LinkedProfileEvidence) => void;
  notebookProgram?: NonNullable<ComponentProps<typeof NotebookPrograms>["seed"]>;
  rhField?: { delivery: RHFieldHandoff; returnToStudy: (state: RHStudyState) => void; close: () => void };
  openHome:(target:"architecture"|"kernel-lab")=>void;onExit:()=>void};

export function KernelLabWorkspace({active, architecture, bar, closeBar, openHome, onExit, geometry, onSolids, onCommandSurface, onCommandCurve, profile, downloadProfile, notebookProgram, rhField, initialView="Calculate", ...targets}: Props) {
  const workspace=useCommandWorkspace();
  const [view, setView] = useState<View>(initialView);
  const [density,setDensity]=useState<{seed?:DensitySeed;id:number}>();
  const [xxExample,setXXExample]=useState(0);
  const [densityVisited,visitDensity]=useState(initialView==="Density");
  const [explored,setExplored]=useState(false);
  const [visited, setVisited] = useState(false);
  const [notebook, setNotebook] = useState(false);
  const [example,setExample]=useState<LabInput>();
  const [draft,setDraft] = useState<LabInput>();
  const [importedProfile, setImportedProfile] = useState<LinkedProfileEvidence>();
  const [profileError, setProfileError] = useState("");
  const importAttempt = useRef(0);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if(architecture)setExplored(true);
    if (active) {
      setVisited(true);
      heading.current?.focus({preventScroll:true});
      heading.current?.scrollIntoView({block:"nearest"});
    }
  }, [active,architecture]);
  useEffect(() => {
    if (!profile && !notebookProgram) return;
    setNotebook(true);
    setView("Notebook");
  }, [profile, notebookProgram]);
  useEffect(() => { if (rhField) setView("Fields"); }, [rhField?.delivery]);
  if (!bar && !active && !visited && !architecture && !explored) return null;
  function select(next: View) {
    if (next === "Density") visitDensity(true);
    if (next === "Notebook") setNotebook(true);
    setView(next);
  }
  return <>
    {bar&&closeBar&&<CommandBar onOpen={onCommandSurface} request={bar} close={closeBar} workspace={workspace} geometry={geometry}/>}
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
    <div hidden={view!=="Fields"}>
      <div hidden={!!rhField}><FieldExplorerLab active={active&&view==="Fields"&&!rhField}/></div>
      {rhField && active && view === "Fields" && <RHFieldExplorer
        key={rhField.delivery.grid.revision} {...rhField} />}
    </div>
    <div hidden={view!=="Quantum"}><QuantumLab/></div>
    <div hidden={view!=="Spectral"}><SpectralLab key={xxExample} reference={xxExample>0} onInspect={seed=>{
      setDensity(previous=>({seed,id:(previous?.id??0)+1}));select("Density");
    }}/></div>
    {densityVisited&&<div hidden={view!=="Density"}><DensityLab key={density?.id??0} seed={density?.seed}/></div>}
    <div hidden={view!=="Commands"}><NativeCommandCell onCurve={onCommandCurve} workspace={workspace} geometry={geometry} onCell={input=>{setDraft({...input});select("Notebook");}} onSolids={onSolids} onGraph={targets.onGraph} onOpen={onCommandSurface}/></div>
    {notebook && <div hidden={view!=="Notebook"}>
      <label>Open profile evidence <input type="file" accept=".json,application/json" onChange={async event => {
        const file = event.currentTarget.files?.[0];
        event.currentTarget.value = "";
        if (!file) return;
        const attempt = ++importAttempt.current;
        try {
          if (file.size > MAX_PROFILE_EVIDENCE_BYTES) throw Error("Profile evidence exceeds 6 MiB.");
          const value = readProfileEvidence(await file.text());
          if (attempt === importAttempt.current) { setImportedProfile(value); setProfileError(""); }
        } catch (error) {
          if (attempt === importAttempt.current) setProfileError((error as Error).message);
        }
      }}/></label>
      {profileError && <p role="alert">{profileError}</p>}
      {profile && <NotebookProfile profile={profile} download={downloadProfile} onExit={onExit}/>}
      {importedProfile && <NotebookProfile profile={importedProfile} download={downloadProfile}/>}
      <GuidedReportArchive/>
      <details><summary>Scientific experiments</summary>{active&&view==="Notebook"&&<ExperimentNotebook/>}</details><details><summary>Sections and continuation</summary>{active&&view==="Notebook"&&<SectionLab/>}</details><NotebookPrograms geometry={geometry} workspace={workspace} seed={notebookProgram}/><MathNotebook onCurve={onCommandCurve} draft={draft} onWorkbook={targets.onWorkbook}/></div>}
    {view==="History" && <RecentStudies/>}
  </section>}
  </>;
}

function NotebookProfile({ profile, download, onExit }: {
  profile: LinkedProfileEvidence; download?: (evidence: LinkedProfileEvidence) => void; onExit?: () => void;
}) {
  const { origin, selection, series, historical } = profile;
  const row = selection.kind === "none" ? null : selection;
  const title = onExit ? "Linked Graph profile" : "Offline profile snapshot";
  return <section className="lab-card" aria-label={title}>
    <h3>{title}</h3>
    <p>{origin.source} · {origin.sourceId} · r{origin.sourceRevision}</p>
    {origin.axes && <p>{origin.axes.x} · {origin.axes.yUnit}</p>}
    {row && <p>Graph selection {row.rowId} · {row.kind} · x = {row.x}</p>}
    <table aria-label="Verified profile series">
      <thead><tr><th scope="col">Series</th><th scope="col">Rows</th><th scope="col">Gaps</th><th scope="col">Selected row value</th></tr></thead>
      <tbody>{series.map(column => <tr key={column.id}>
        <th scope="row">{column.label}</th><td>{column.rows.length}</td>
        <td>{column.rows.filter(sample => sample.y === null).length}</td>
        <td>{(row ? column.rows.find(sample => sample.id === row.rowId)?.y : null) ?? "—"}</td>
      </tr>)}{historical && origin.historical && <tr>
        <th scope="row">{historical.label} · historical grid</th><td>{historical.rows.length}</td>
        <td>{historical.rows.filter(sample => sample.y === null).length}</td><td>—</td>
      </tr>}</tbody>
    </table>
    {origin.historical && <p>Historical source {origin.historical.sourceId} · r{origin.historical.revision} · independent station grid</p>}
    <div className="architecture-nav-actions">
      {download && <button type="button" onClick={() => download(profile)}>Download profile evidence</button>}
      {onExit && <button type="button" onClick={onExit}>Return to Graph</button>}
    </div>
  </section>;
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
