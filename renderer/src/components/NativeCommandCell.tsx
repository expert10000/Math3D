import {CommandHelp,type CommandRequest} from "./GlobalMathBar";
import {createNativeCommandSession,evaluateCommandControl,type SymbolicValue} from "@math3d/core";
import {useState,useEffect,useRef} from "react";
import {SolidCommandView,type OpenSolids} from "./SolidCommandView";
import {GraphCommandView} from "./GraphCommandView";
import {SurfaceCommandView,type OpenCommandSurface} from "./SurfaceCommandView";
import {solidExamples,type NativeSolidScene,graphExamples,type NativeGraphPlot,surfaceExamples,nativeTorusPlot,type NativeSurfacePlot,bellExamples,nativeMatrixExamples,runNativeCommand,type NativeCommandContext} from "@math3d/core";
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

function LanguageSlider({value}:{value:SymbolicValue}){
  const c=value.control!;
  const [at,setAt]=useState(c.initial);
  let preview;
  try{preview=<output aria-label="Command result">{evaluateCommandControl(value,at)}</output>;}
  catch(error){preview=<span role="alert">{String(error)}</span>;}
  return <div className="native-controls">
    <label>{c.name} = {at}<input type="range" aria-label="Command parameter"
      min={c.min} max={c.max} step={c.step} value={at} onChange={event=>setAt(Number(event.target.value))}/></label>
    {preview}
  </div>;
}

export function NativeCommandCell({append,request,context,onOpen,onGraph,onSolids}:{append?:(source:string)=>void;request?:CommandRequest;onSolids?:OpenSolids;onGraph?:()=>void;context?:NativeCommandContext;onOpen?:OpenCommandSurface}){
  const pair=context&&"pair" in context,protocol=context&&"message" in context;
  const examples=pair?[...bellExamples,...nativeMatrixExamples]:
    protocol?[...protocolExamples,...nativeMatrixExamples]:nativeMatrixExamples;
  const title=pair?"Bell command":protocol?"Teleportation command":"Native command";
  const [copy,setCopy]=useState("");
  const [source,edit]=useState<string>(examples[0]);
  const [radii,setRadii]=useState<number[]>();
  const [last,store]=useState<{context?:NativeCommandContext;control?:SymbolicValue;scene?:NativeSolidScene;graph?:NativeGraphPlot;plot?:NativeSurfacePlot;value?:string;error?:string}>();
  const current=last&&(last.context===context||
    (pair&&last.context&&"pair" in last.context&&last.context.pair===context.pair&&last.context.settings===context.settings)||
    (protocol&&last.context&&"message" in last.context&&last.context.resource===context.resource&&last.context.message===context.message));
  function change(s:string){setCopy("");edit(s);store(undefined);setRadii(undefined);}
  function torus(R:number,r:number){
    const plot=nativeTorusPlot(R,r);
    setRadii([R,r]);edit(plot.source);store({plot});
  }
  const [session]=useState(()=>createNativeCommandSession());
  const handled=useRef<CommandRequest|undefined>(undefined);
  useEffect(()=>{
    if(!request||request===handled.current||context)return;
    handled.current=request;change(request.source);
    if(request.run)run(request.source);
  },[request,context]);
  function run(source:string){
    try{
      const result=context?runNativeCommand(source,context):session.run(source);
      if(result&&typeof result==="object"&&"kind" in result&&result.kind==="Graphics3D"&&"document" in result)
        store({context,plot:result});
      else if(result&&typeof result==="object"&&"objects" in result)store({context,scene:result});
      else if(result&&typeof result==="object"&&"kind" in result&&result.kind==="Graphics")
        store({context,graph:result});
      else if(result&&typeof result==="object"&&"kind" in result&&result.kind==="Symbolic"){
        store({context,control:result.control?result:undefined,value:result.text+(result.conditions?.length?" · Conditions "+result.conditions.join(", "):"")});
      }else store({context,value:printValue(result)});
      const inputs=pair?{rho:context.pair,settings:context.settings}:context;
      recordStudy(title,{profile:!context?"Math3D Language v1":"Native numeric v2",source,...inputs},result);
    }catch(error){store({context,error:String(error)});}
  }
  return <section className="native-cell" aria-label={title+" editor"}>
    <h3>Math3D Language · Native</h3>
    <p>Wolfram syntax · Symbolic operations and machine-precision previews · M3D extensions</p>
    {pair&&<p>Use rho for the current matrix, t for its tensor and a, ap, b, bp for the unit axes.</p>}
    {protocol&&<p>Use message for the input qubit and resource for the shared pair including noise.</p>}
    {!context&&<div className="native-examples">{nativeMatrixExamples.map(s=>
      <button key={s} type="button" aria-pressed={source===s} onClick={()=>change(s)}>{s.split("[")[0]}</button>)}</div>}
    {!context&&<>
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
        Complex results display I. {context?"Context variables are read-only.":"Bindings are local to the command session."} No external execution.</p>
    </details>
    <label>Insert example <select value="" onChange={e=>change(e.target.value)}>
      <option value="" disabled>Choose expression</option>
      {examples.map(s=><option key={s} value={s}>{s}</option>)}
    </select></label>
    <textarea aria-label={title} spellCheck={false} rows={3} maxLength={1024} value={source} onChange={e=>change(e.target.value)}/>
    {!context&&<><CommandHelp source={source} edit={change}/>
      <div className="native-examples">
        <button type="button" onClick={()=>change("a=3; f[x_] := a x^2 + Sin[x]; D[f[x],x]")}>Function study</button>
        <button type="button" onClick={()=>change("Solve[x^2-5 x+6==0,x]")}>Solve polynomial</button>
        <button type="button" onClick={()=>change("Manipulate[a^2,{{a,2},1,4,1}]")}>Scalar slider</button>
        <button type="button" onClick={()=>{session.clear();store(undefined);}}>Clear bindings</button>
        {append&&<button type="button" onClick={()=>append(source)}>Add command to notebook</button>}
        <button type="button" onClick={async()=>{
          try{await navigator.clipboard.writeText(source);setCopy("Command copied.");}
          catch{setCopy("Select the source above and copy it manually.");}
        }}>Copy as command</button>
        {copy&&<span role="status">{copy}</span>}
        <span>Session · {session.names().join(", ")||"empty"}</span>
      </div></>}
    <button className="lab-run" type="button" onClick={()=>run(source)}>Run native command</button>
    {current&&(last.control?<LanguageSlider key={source+last.control.text} value={last.control}/>:last.scene?<SolidCommandView key={last.scene.source} initial={last.scene} open={onSolids}/>:last.graph?<GraphCommandView key={last.graph.source} plot={last.graph} onGraph={onGraph}/>:last.plot?<SurfaceCommandView plot={last.plot} onOpen={onOpen}/>:last.error?<p role="alert">{last.error}</p>:<output aria-label="Command result">{last.value}</output>)}
  </section>;
}
