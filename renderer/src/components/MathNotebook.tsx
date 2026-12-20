import {SpaceCurveCell,type CurveTarget} from "./SpaceCurveView";
import {commandNotebookCell} from "../kernel/commandNotebook";
import type {LabInput} from "../kernel/kernelLab";
import {recordStudy} from "../kernel/studyHistory";
import {TypedNotebook} from "./TypedNotebook";
import {exportNotebook,notebookKey,replayNotebook,sizeLimit} from "../kernel/mathNotebookProject";
import {NotebookProof} from "./NotebookProof";
import {NotebookViews} from "./NotebookViews";
import {useEffect, useRef, useState} from "react";
import {calculate, example, methods, type Cell, type Notebook, type Result} from "../kernel/mathNotebook";
import {MathExpressionEditor} from "./MathExpressionEditor";

export function MathNotebook(props:Parameters<typeof TypedNotebook>[0] & {draft?:LabInput;onCurve?:CurveTarget}) {
  const [command,setCommand]=useState("D[x^3-3*x+1,x]");
  const [selected,setSelected]=useState(0);
  const [book,setBook]=useState<Notebook>(example);
  const [results,setResults]=useState<Result[]>([]);
  const [message,setMessage]=useState("Ready");
  const pending=useRef<AbortController|null>(null);
  const restored=useRef<Notebook|null>(null);
  const cache=useRef<Result[]>([]);
  useEffect(()=>{
    if(restored.current===book) return ()=>pending.current?.abort();
    const timer=setTimeout(()=>void run(true),180);
    return ()=>{clearTimeout(timer);pending.current?.abort();};
  },[book]);
  const consumed=useRef<LabInput|undefined>(undefined);
  useEffect(()=>{
    const draft=props.draft;
    if(!draft||consumed.current===draft)return;
    consumed.current=draft;
    const method=methods.find(m=>m===draft.method);
    if(!method||draft.domain!=="real"||book.cells.length>=16){
      setMessage("Cannot add this calculation. Use a real polynomial and at most 16 cells.");
      return;
    }
    append({method,text:draft.text});
  },[props.draft]);
  function edit(next:Notebook) {
    pending.current?.abort();
    setResults([]); setMessage("Changed"); setBook(next);
  }
  function change(index:number,patch:Partial<Cell>) {
    edit({...book,cells:book.cells.map((c,i)=>i===index?{...c,...patch}:c)});
  }
  async function run(reuse=false) {
    if(reuse && pending.current && !pending.current.signal.aborted)return;
    pending.current?.abort();
    const job=new AbortController();
    pending.current=job;
    setResults([]);setMessage("Calculating…");
    try {
      const completed=await calculate(book,job.signal,reuse?cache.current:[]);
      if(!job.signal.aborted) {
        if(!reuse)recordStudy("Notebook · "+book.title,book,completed.map(({id,formula})=>({id,formula})),"proven");
        cache.current=completed;setResults(completed);setMessage("Verified all cells");}
    } catch (e) {if(!job.signal.aborted)setMessage((e as Error).message);}
  }
  function save(download:boolean) {
    try {
      const raw=exportNotebook(book,results,selected);
      if(download) {
        const link=document.createElement("a");
        const url=URL.createObjectURL(new Blob([raw],{type:"application/json"}));
        link.href=url;
        link.download="notebook.resources.math3d.project.json";
        link.click();
        setTimeout(()=>URL.revokeObjectURL(url),30000);
        setMessage("Project exported · open in Projects to inspect the three documents");
      } else {
        window.localStorage.setItem(notebookKey,raw);
        setMessage("Notebook saved locally");
      }
    } catch(e) {setMessage((e as Error).message);}
  }
  async function reopen(file?:File) {
    pending.current?.abort();
    const job=new AbortController();
    pending.current=job;
    setMessage("Replaying saved study…");
    try {
      if(file&&file.size>sizeLimit) throw Error("Notebook file is too large");
      const raw=file?await file.text():window.localStorage.getItem(notebookKey);
      if(!raw) throw Error("No saved notebook");
      const fresh=await replayNotebook(raw,job.signal);
      job.signal.throwIfAborted();
      restored.current=fresh.book;
      cache.current=fresh.results;
      setBook(fresh.book);setSelected(fresh.selected);setResults(fresh.results);
      setMessage("Replay matched · cells, evidence and all three documents");
    } catch(e) {if(!job.signal.aborted)setMessage((e as Error).message);}
  }
  function append(cell:Omit<Cell,"id">={method:"simplify",text:"x^2"}) {
    let n=1;
    while(book.cells.some(c=>c.id==="c"+n)) n++;
    setSelected(book.cells.length);
    edit({...book,cells:[...book.cells,{id:"c"+n,...cell}]});
  }
  return <section className="math-notebook" aria-label="Symbolic notebook">
    <TypedNotebook {...props}/>
    <SpaceCurveCell onOpen={props.onCurve}/>
    <div className="architecture-nav-actions">
      <label>Notebook title <input maxLength={100} value={book.title} onChange={e=>edit({...book,title:e.target.value})}/></label>
      <button type="button" disabled={book.cells.length>=16} onClick={()=>append()}>Add cell</button>
      <button type="button" onClick={()=>void run()}>Run all</button>
    </div>
    <div className="architecture-nav-actions">
      <button type="button" disabled={!results[selected]} onClick={()=>save(false)}>Save notebook</button>
      <button type="button" onClick={()=>void reopen()}>Reopen notebook</button>
      <button type="button" disabled={!results[selected]} onClick={()=>save(true)}>Export Math3D project</button>
      <label>Open notebook project <input type="file" accept=".json" onChange={event=>{
        const file=event.target.files?.[0];
        event.target.value="";
        if(file) void reopen(file);
      }}/></label>
    </div>
    <details>
      <summary>Insert Math3D command</summary>
      <p>Keep the original polynomial editable. Each new cell recomputes and verifies its result.</p>
      <div className="architecture-nav-actions">
        {["Factor[x^2-1]","Simplify[2*x+3*x]"].map(s=>
          <button type="button" key={s} onClick={()=>setCommand(s)}>{s}</button>)}
      </div>
      <div className="architecture-nav-actions">
        <label>Polynomial command <input value={command} maxLength={1024} onChange={e=>setCommand(e.target.value)}/></label>
        <button type="button" disabled={book.cells.length>=16} onClick={()=>{
          try{
            const input=commandNotebookCell(command);
            const method=methods.find(m=>m===input.method);
            if(method)append({method,text:input.text});
          }catch(error){setMessage((error as Error).message);}
        }}>Insert as editable cell</button>
      </div>
    </details>
    <p>Native · Exact polynomials in x over ℚ · Real domain · Ctrl+Enter to run</p>
    <p>Use a cell name inside another formula, for example <code>f + x</code>. Editing refreshes dependent cells automatically.</p>
    <div className="architecture-nav-actions">
      {(["a","b"] as const).map(name=><label key={name}>{name} = {book.parameters[name]}
        <input aria-label={"Parameter "+name} type="range" min={name==="a"?1:-10} max={10}
          value={book.parameters[name]} onChange={e=>edit({...book,parameters:{...book.parameters,[name]:Number(e.target.value)}})}/>
      </label>)}
      <label>Plot cell <select value={selected} onChange={e=>{setSelected(Number(e.target.value));setMessage("Plot selection changed");}}>
        {book.cells.map((c,i)=><option key={i} value={i}>{c.id}</option>)}
      </select></label>
    </div>
    <p role="status">{message}</p>
    {results[selected]&&<NotebookViews book={book} result={results[selected]}/>}
    {book.cells.map((cell,i)=>{
      const result=results[i];
      return <article key={i} className="notebook-cell" aria-label={"Cell "+(i+1)}
        onKeyDown={e=>{if(e.ctrlKey&&e.key==="Enter"){e.preventDefault();void run();}}}>
        <div>
          <div className="architecture-nav-actions">
            <label>Name <input size={8} maxLength={12} value={cell.id} onChange={e=>change(i,{id:e.target.value})}/></label>
            <label>Operation <select value={cell.method} onChange={e=>change(i,{method:e.target.value as Cell["method"]})}>
              {methods.map(m=><option key={m}>{m}</option>)}</select></label>
            <button type="button" disabled={book.cells.length===1}
              onClick={()=>{setSelected(0);edit({...book,cells:book.cells.filter((_,k)=>k!==i)});}}>Remove cell</button>
          </div>
          <MathExpressionEditor polynomial symbols={["a","b",...new Set(book.cells.map(c=>c.id).filter(name=>!["a","b",cell.id].includes(name)&&!!name))]} label={"Formula "+(i+1)} value={cell.text} onChange={text=>change(i,{text})}/>
        </div>
        {result&&<div><h4>{cell.id}(x)</h4><output>{result.formula}</output>
          <p>{result.dependencies.length?"Uses "+result.dependencies.join(", ")+" → "+result.input:"Independent cell"}</p>
          <p>{result.run.primary.evidence.check.detail}</p><NotebookProof cell={cell} result={result}/></div>}
      </article>;
    })}
  </section>;
}
