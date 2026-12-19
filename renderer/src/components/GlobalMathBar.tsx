import {useEffect,useRef,useState} from "react";
import {commandRegistry,suggestCommands} from "@math3d/core";
import "./GlobalMathBar.css";
export type CommandRequest={source:string;run:boolean};

export function CommandHelp({source,edit}:{source:string;edit:(source:string)=>void}){
  const prefix=source.trim().match(/^[A-Za-z][A-Za-z0-9]*/)?.[0]??"";
  const exact=commandRegistry.find(d=>d.head===prefix);
  const hits=prefix?suggestCommands(prefix).slice(0,7):[];
  return <div className="language-help">
    <pre aria-label="Syntax preview">{source.split(/([A-Za-z][A-Za-z0-9]*|\d+(?:\.\d+)?)/g).map((token,i)=>{
      const descriptor=commandRegistry.find(d=>d.head===token);
      return <span key={i} className={descriptor?descriptor.handler?"lang-head":"lang-disabled":/^\d/.test(token)?"lang-number":""}>{token}</span>;
    })}</pre>
    {exact&&<p>{exact.help} · {exact.profile} · {exact.precision}</p>}
    <div className="native-examples">{hits.map(d=><button type="button" key={d.id} title={d.help}
      aria-label={"Insert "+d.head} onClick={()=>edit(d.examples[0]??d.head+"[]")}>{d.head}{d.handler?"":" · unavailable"}</button>)}</div>
  </div>;
}

export function GlobalMathBar({send}:{send:(request:CommandRequest)=>void}){
  const dialog=useRef<HTMLDialogElement|null>(null);
  const [source,edit]=useState("");
  useEffect(()=>{
    function key(e:KeyboardEvent){
      if((e.ctrlKey||e.metaKey)&&e.shiftKey&&e.key.toLowerCase()==="k"&&!dialog.current?.open){
        e.preventDefault();dialog.current?.showModal();
      }
    }
    window.addEventListener("keydown",key);
    return ()=>window.removeEventListener("keydown",key);
  },[]);
  function submit(run:boolean){
    if(!source.trim())return;
    dialog.current?.close();send({source,run});
  }
  return <>
    <button className="global-math-trigger" type="button" aria-label="Math command bar"
      title="Math command bar · Ctrl+Shift+K" onClick={()=>dialog.current?.showModal()}>ƒx</button>
    <dialog ref={dialog} className="global-math-bar" aria-label="Math3D command bar" onKeyDown={e=>e.stopPropagation()}>
      <header><strong>Math3D Language</strong><button type="button" onClick={()=>dialog.current?.close()}>Close</button></header>
      <input autoFocus aria-label="Global command" spellCheck={false} value={source} maxLength={1024}
        placeholder="D[Sin[x],x]" onChange={e=>edit(e.target.value)}
        onKeyDown={e=>{if(e.key==="Enter"&&!e.nativeEvent.isComposing){e.preventDefault();submit(true);}}}/>
      <CommandHelp source={source} edit={edit}/>
      <div className="native-examples">{["D[Sin[x],x]","Expand[(x+1)^5]","Solve[x^2==4,x]","Plot[Sin[x],{x,0,2 Pi}]","Graphics3D[Sphere[]]"].map(s=>
        <button key={s} type="button" onClick={()=>edit(s)}>{s}</button>)}</div>
      <footer><button type="button" disabled={!source.trim()} onClick={()=>submit(false)}>Edit in Kernel Lab</button>
        <button type="button" disabled={!source.trim()} onClick={()=>submit(true)}>Run in Kernel Lab</button></footer>
    </dialog>
  </>;
}
