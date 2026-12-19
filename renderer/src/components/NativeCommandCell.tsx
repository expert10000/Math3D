import type {LabInput} from "../kernel/kernelLab";
import {SymbolicInspector} from "./SymbolicInspector";
import type {NativeSymbolicValue} from "@math3d/core";
import {CommandExplorer} from "./CommandExplorer";
import {CommandPlan} from "./CommandPlan";
import {useRef,useState} from "react";
import {SolidCommandView,type OpenSolids} from "./SolidCommandView";
import {GraphCommandView} from "./GraphCommandView";
import {SurfaceCommandView,type OpenCommandSurface} from "./SurfaceCommandView";
import {solidExamples,type NativeSolidScene,graphExamples,type NativeGraphPlot,surfaceExamples,nativeTorusPlot,type NativeSurfacePlot,bellExamples,nativeMatrixExamples,runLanguageCommand,type NativeCommandContext} from "@math3d/core";
import {recordStudy} from "../kernel/studyHistory";
import "./NativeCommandCell.css";

const protocolExamples=[
  "M3DQubitFidelity[message, M3DTeleport[message, resource]]",
  "M3DTeleportationAverage[resource]","M3DTeleport[message, resource]",
  "Tr[resource . resource]","Eigenvalues[resource]"
];
function printValue(value:unknown):string{
  if(Array.isArray(value))return "{"+value.map(printValue).join(", ")+"}";
  if(value&&typeof value==="object"&&"complex" in value&&Array.isArray(value.complex)){
    const [re,im]=value.complex;
    return printValue(re)+(im<0?" - ":" + ")+printValue(Math.abs(im))+" I";
  }
  return String(value);
}

export function NativeCommandCell({context,onOpen,onGraph,onSolids,onCell}:{onCell?:(draft:LabInput)=>void;onSolids?:OpenSolids;onGraph?:()=>void;context?:NativeCommandContext;onOpen?:OpenCommandSurface}){
  const pair=context&&"pair" in context,protocol=context&&"message" in context;
  const examples=pair?[...bellExamples,...nativeMatrixExamples]:
    protocol?[...protocolExamples,...nativeMatrixExamples]:nativeMatrixExamples;
  const title=pair?"Bell command":protocol?"Teleportation command":"Native command";
  const editor=useRef<HTMLTextAreaElement>(null);
  const [source,edit]=useState<string>(examples[0]);
  const [radii,setRadii]=useState<number[]>();
  const [last,store]=useState<{context?:NativeCommandContext;symbolic?:NativeSymbolicValue;scene?:NativeSolidScene;graph?:NativeGraphPlot;plot?:NativeSurfacePlot;value?:string;error?:string}>();
  const current=last&&(last.context===context||
    (pair&&last.context&&"pair" in last.context&&last.context.pair===context.pair&&last.context.settings===context.settings)||
    (protocol&&last.context&&"message" in last.context&&last.context.resource===context.resource&&last.context.message===context.message));
  function change(s:string){edit(s);store(undefined);setRadii(undefined);}
  function torus(R:number,r:number){
    const plot=nativeTorusPlot(R,r);
    setRadii([R,r]);edit(plot.source);store({plot});
  }
  function run(sourceText=source){
    const source=sourceText;
    try{
      const result=runLanguageCommand(source,context);
      if(result&&typeof result==="object"&&"kind" in result&&result.kind==="Graphics3D"&&"document" in result)
        store({context,plot:result});
      else if(result&&typeof result==="object"&&"objects" in result)store({context,scene:result});
      else if(result&&typeof result==="object"&&"kind" in result&&result.kind==="Graphics")
        store({context,graph:result});
      else if(result&&typeof result==="object"&&"kind" in result&&result.kind==="Symbolic")store({context,symbolic:result});
      else store({context,value:printValue(result)});
      const inputs=pair?{rho:context.pair,settings:context.settings}:context;
      recordStudy(title,{profile:!context?"Native commands v4":"Native numeric v2",source,...inputs},result);
    }catch(error){store({context,error:String(error)});}
  }
  return <section className="native-cell" aria-label={title+" editor"}>
    <h3>Math3D Language · Native</h3>
    <p>Wolfram syntax · {context?"Machine precision":"Exact arithmetic and symbolic results · Decimals use machine precision"} · M3D commands are extensions.</p>
    {pair&&<p>Use rho for the current matrix, t for its tensor and a, ap, b, bp for the unit axes.</p>}
    {protocol&&<p>Use message for the input qubit and resource for the shared pair including noise.</p>}
    {!context&&<div className="native-examples">{nativeMatrixExamples.map(s=>
      <button key={s} type="button" aria-pressed={source===s} onClick={()=>change(s)}>{s.split("[")[0]}</button>)}</div>}
    {!context&&<>
      <CommandExplorer insert={change}/>
      <h4>3D geometry commands</h4>
      <div className="native-examples">{solidExamples.map((s,i)=>
        <button type="button" key={s} onClick={()=>change(s)}>{["Sphere and cuboid","Cylinder and cone","Tube and polygon","Rotate and translate","Variable sphere"][i]}</button>)}</div>
      <h4>Graph commands</h4>
      <div className="native-examples">{graphExamples.map(s=>
        <button type="button" key={s} onClick={()=>change(s)}>{s.split("[")[0]}</button>)}</div>
      <h4>Surface commands</h4>
      <div className="native-examples">{surfaceExamples.map((s,i)=>
        <button type="button" key={s} onClick={()=>change(s)}>{["ParametricPlot3D · Torus","Catenoid","Bilinear patch","Plot3D · Waves"][i]}</button>)}
        <button type="button" aria-pressed={!!radii} onClick={()=>torus(3,1)}>Atlas torus controls</button>
      </div>
      {radii&&<div className="sc-two">
        <label>Major radius R · {radii[0]}<input type="range" aria-label="Major radius" min={radii[1]+.1} max="8" step=".1" value={radii[0]}
          onChange={e=>torus(Number(e.target.value),radii[1])}/></label>
        <label>Tube radius r · {radii[1]}<input type="range" aria-label="Tube radius" min=".1" max={radii[0]-.1} step=".1" value={radii[1]}
          onChange={e=>torus(radii[0],Number(e.target.value))}/></label>
      </div>}
      <p>Choose an example and run it, or use the live Atlas controls. Editing a formula detaches the controls.</p>
    </>}
    <details><summary>Supported operations</summary>
      {!context&&<p>Plot3D and ParametricPlot3D accept two bounded parameters. Probe a plot with M3DSurfacePoint, M3DCurvature or M3DMeanCurvature and a parameter pair.</p>}
      <p>Real lists, square matrices up to order 16, scalar arithmetic, Pi, Sin, Cos, Sqrt, N, Dot, Tr, Norm, Normalize,
        UnitVector, IdentityMatrix, DiagonalMatrix, Diagonal (real), MatrixPower, KroneckerProduct, PauliMatrix,
        HadamardMatrix[2], Transpose, Conjugate, ConjugateTranspose and Hermitian Eigenvalues.</p>
      <p>Det, LinearSolve, Inverse and negative matrix powers require real matrices.
        Complex results display I. No assignments or external execution.</p>
    </details>
    <label>Insert example <select value="" onChange={e=>change(e.target.value)}>
      <option value="" disabled>Choose expression</option>
      {examples.map(s=><option key={s} value={s}>{s}</option>)}
    </select></label>
    <textarea ref={editor} aria-label={title} spellCheck={false} rows={3} maxLength={1024} value={source} onChange={e=>change(e.target.value)}/>
    <button className="lab-run" type="button" onClick={()=>run()}>Run native command</button>
    {!context&&<CommandPlan key={source} source={source} locate={s=>{
      const area=editor.current;
      if(area){area.focus();area.setSelectionRange(s.start,s.end);}
    }}/>}
    {current&&(last.symbolic?<SymbolicInspector onCell={onCell} result={last.symbolic} rerun={text=>{change(text);run(text);}}/>:last.scene?<SolidCommandView key={last.scene.source} initial={last.scene} open={onSolids}/>:last.graph?<GraphCommandView key={last.graph.source} plot={last.graph} onGraph={onGraph}/>:last.plot?<SurfaceCommandView plot={last.plot} onOpen={onOpen}/>:last.error?<p role="alert">{last.error}</p>:<output aria-label="Command result">{last.value}</output>)}
  </section>;
}
