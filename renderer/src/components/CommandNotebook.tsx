import {useState} from "react";
import {createNativeCommandSession,readCommandHistory} from "@math3d/core";
import {recordStudy} from "../kernel/studyHistory";
import {CommandHelp} from "./GlobalMathBar";
export const commandHistoryKey="math3d.commands.source.v1";
export function restoreCommands(){
  try{return readCommandHistory(localStorage.getItem(commandHistoryKey)??"");}catch{return [];}
}
type BookProps={cells:string[];change:(cells:string[])=>void;open:(source:string)=>void};
export function CommandNotebook({cells,change,open}:BookProps){
  const [results,set]=useState<{cells:string[];values:string[]}>();
  const [error,warn]=useState("");
  function replay(){
    const session=createNativeCommandSession(),values:string[]=[];
    warn("");
    try{
      for(const source of cells){
        const r=session.run(source);
        values.push(r&&typeof r==="object"&&"kind" in r?r.kind==="Symbolic"?
          [r.text,...(r.conditions??[])].join(" · "):r.kind+" · open source in Commands for preview":JSON.stringify(r));
      }
      recordStudy("Command notebook",{cells},values);
    }catch(e){warn("Cell "+(values.length+1)+" · "+String(e));}
    set({cells,values});
  }
  function save(){
    try{
      localStorage.setItem(commandHistoryKey,JSON.stringify({grammar:"math3d",version:1,cells}));
      warn("Saved source on this device.");
    }catch{warn("Could not save on this device.");}
  }
  return <section className="native-cell" aria-label="Command notebook">
    <h3>Math3D command cells</h3>
    <p>Run from the top in a fresh session. Saving keeps source only.</p>
    {cells.map((source,i)=>{
      const edit=(s:string)=>{warn("");change(cells.map((v,k)=>k===i?s:v));};
      const combined=cells.slice(0,i+1).join("; ");
      return <div key={i}>
        <label>Command cell {i+1}<textarea spellCheck={false} rows={2} value={source} maxLength={1024} onChange={e=>edit(e.target.value)}/></label>
        <CommandHelp source={source} edit={edit}/>
        <div className="native-examples">
          <button type="button" onClick={()=>open(source)}>Edit in Commands</button>
          {i>0&&combined.length<=1024&&<button type="button" onClick={()=>open(combined)}>Edit with preceding cells</button>}
          <button type="button" onClick={()=>{warn("");change(cells.filter((_,k)=>k!==i));}}>Remove cell {i+1}</button>
        </div>
        {results?.cells===cells&&results.values[i]!==undefined&&<output aria-label={"Command output "+(i+1)}>{results.values[i]}</output>}
      </div>;
    })}
    <div className="native-examples">
      <button type="button" disabled={cells.length>=64} onClick={()=>{warn("");change([...cells,""]);}}>New command cell</button>
      <button type="button" disabled={!cells.length} onClick={replay}>Run command cells</button>
      <button type="button" onClick={save}>Save command source</button>
    </div>
    {error&&<p role="status">{error}</p>}
  </section>;
}
