import React,{useState} from "react";
import {ARCHITECTURE_PROJECTION} from "@math3d/core";
import {theorems,theoremGraph} from "../kernel/mathTheorems";
import {ArchitectureDependencyExplorer} from "./ArchitectureDependencyExplorer";

export function TheoremExplorer(){
  const [selected,setSelected]=useState(theorems[0]);
  const [root,setRoot]=useState<string>(selected.uses[0]);
  const capability=ARCHITECTURE_PROJECTION.entries.find(e=>e.id===root)!;
  return <section className="lab-card" aria-label="Mathematical theorems">
    <h3>Theorems and conditions</h3>
    <p>These links explain mathematical justification. Each run needs its own verification.</p>
    <div className="architecture-choice-list">{theorems.map(t=><button type="button" key={t.id}
      aria-pressed={selected.id===t.id} onClick={()=>{setSelected(t);setRoot(t.uses[0]);}}>{t.title}</button>)}</div>
    <h4>{selected.statement}</h4><p>{selected.requires}</p>
    <div className="architecture-choice-list">{selected.uses.map(id=><button type="button" key={id}
      aria-pressed={root===id} onClick={()=>setRoot(id)}>{ARCHITECTURE_PROJECTION.entries.find(e=>e.id===id)?.title}</button>)}</div>
    <ArchitectureDependencyExplorer key={root} graph={theoremGraph} capability={capability} onNavigateCapability={setRoot}/>
  </section>;
}
