import {RegionCommandView} from "./RegionCommandView";
import {commandRegistry,type NativeGraphRegion} from "@math3d/core";
import {SpaceCurveView, type CurveTarget} from "./SpaceCurveView";
import type {NativeSpaceCurve} from "@math3d/core";
import {createLanguageSession,LanguageError} from "@math3d/core";
import {previewLanguageScene,sceneRevision,type SceneOwner} from "../geometry/scripting/languageScene";
import type {LabInput} from "../kernel/kernelLab";
import {SymbolicInspector} from "./SymbolicInspector";
import type {NativeSymbolicValue} from "@math3d/core";
import {CommandExplorer} from "./CommandExplorer";
import {CommandPlan} from "./CommandPlan";
import {useMemo,useRef,useState} from "react";
import {SolidCommandView,type OpenSolids} from "./SolidCommandView";
import {GraphCommandView} from "./GraphCommandView";
import {SurfaceCommandView,type OpenCommandSurface} from "./SurfaceCommandView";
import {solidExamples,type NativeSolidScene,graphExamples,type NativeGraphPlot,surfaceExamples,nativeTorusPlot,type NativeSurfacePlot,bellExamples,nativeMatrixExamples,runLanguageCommand,type NativeCommandContext} from "@math3d/core";
import {recordStudy} from "../kernel/studyHistory";
import "./NativeCommandCell.css";

type Session=ReturnType<typeof createLanguageSession>;
type Receipt=ReturnType<Session["run"]>;
const derivative="f=x^3-3*x+1;\nd=D[f,x];\nw=d /. x->2;";
const boxProgram='M3DSceneAdd["box1", M3DBox[{1,2,3}, "Color"->"#ff0000"]];\nM3DSceneSet["box1","Width"->4,"Opacity"->0.5];\nM3DSceneHide["box1"]; M3DSceneShow["box1"]; M3DSelect["box1"]';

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

export function NativeCommandCell({context,onOpen,onCurve,onGraph,onSolids,onCell,geometry}:{onCurve?:CurveTarget;geometry?:SceneOwner;onCell?:(draft:LabInput)=>void;onSolids?:OpenSolids;onGraph?:()=>void;context?:NativeCommandContext;onOpen?:OpenCommandSurface}){
  const pair=context&&"pair" in context,protocol=context&&"message" in context;
  const examples=pair?[...bellExamples,...nativeMatrixExamples]:
    protocol?[...protocolExamples,...nativeMatrixExamples]:nativeMatrixExamples;
  const title=pair?"Bell command":protocol?"Teleportation command":"Native command";
  const editor=useRef<HTMLTextAreaElement>(null);
  const [session,setSession]=useState(createLanguageSession);
  const [bindings,setBindings]=useState<Receipt["bindings"]>([]);
  const [pending,stage]=useState<{preview:ReturnType<typeof previewLanguageScene>; candidate:Session; receipt:Receipt}>();
  const [source,edit]=useState<string>(examples[0]);
  const needsScene=/M3D(Scene|Select)/.test(source);
  const revision=useMemo(()=>geometry && needsScene ? sceneRevision(geometry) : undefined,
    [needsScene,geometry?.objects,geometry?.datasets,geometry?.selectedObjectId,geometry?.locked]);
  const [radii,setRadii]=useState<number[]>();
  const [last,store]=useState<{context?:NativeCommandContext;symbolic?:NativeSymbolicValue;scene?:NativeSolidScene;region?:NativeGraphRegion;curve?:NativeSpaceCurve;graph?:NativeGraphPlot;plot?:NativeSurfacePlot;value?:string;error?:string}>();
  const current=last&&(last.context===context||
    (pair&&last.context&&"pair" in last.context&&last.context.pair===context.pair&&last.context.settings===context.settings)||
    (protocol&&last.context&&"message" in last.context&&last.context.resource===context.resource&&last.context.message===context.message));
  function change(s:string){edit(s);stage(undefined);store(undefined);setRadii(undefined);}
  function torus(R:number,r:number){
    const plot=nativeTorusPlot(R,r);
    stage(undefined);setRadii([R,r]);edit(plot.source);store({plot});
  }
  function run(sourceText=source){
    const source=sourceText;
    try{
      stage(undefined);
      const candidate=session.fork();
      const receipt=context?undefined:candidate.run(source,{expectedRevision:revision,currentRevision:revision});
      const result=receipt?receipt.value:runLanguageCommand(source,context);
      if(receipt?.effects.length){
        if(!geometry)throw Error("Geometry is unavailable.");
        const preview=previewLanguageScene(source,receipt.effects,geometry);
        stage({candidate,receipt,preview});
      }else if(receipt){
        setSession(candidate);
        setBindings(receipt.bindings);
      }
      if(result&&typeof result==="object"&&"kind" in result&&result.kind==="CurveStudy")store({context,value:result.display});
      else if(result&&typeof result==="object"&&"kind" in result&&result.kind==="GraphRegion")store({context,region:result});
      else if(result&&typeof result==="object"&&"kind" in result&&result.kind==="SpaceCurve")store({context,curve:result});
      else if(result&&typeof result==="object"&&"kind" in result&&result.kind==="Graphics3D"&&"document" in result)
        store({context,plot:result});
      else if(result&&typeof result==="object"&&"objects" in result)store({context,scene:result});
      else if(result&&typeof result==="object"&&"kind" in result&&result.kind==="Graphics")
        store({context,graph:result});
      else if(result&&typeof result==="object"&&"kind" in result&&result.kind==="Symbolic")store({context,symbolic:result});
      else if(result&&typeof result==="object"&&"kind" in result&&result.kind==="Rule")store({context,value:result.display});
      else if(result&&typeof result==="object"&&"kind" in result&&result.kind==="M3DBox")store({context,value:"Box at ("+result.position.join(", ")+") · "+JSON.stringify(result.properties)+" · Preview only"});
      else if(result===undefined)store(undefined);
      else store({context,value:printValue(result)});
      if(receipt?.effects.length || (result&&typeof result==="object"&&"kind" in result&&result.kind==="Graphics"))return;
      const inputs=pair?{rho:context.pair,settings:context.settings}:context;
      recordStudy(title,{profile:!context?"Native commands v5":"Native numeric v2",source,...inputs},receipt??result);
    }catch(error){
      if(error instanceof LanguageError){
        editor.current?.focus();
        editor.current?.setSelectionRange(error.span.start,error.span.end);
      }
      store({context,error:String(error)});
    }
  }
  function apply(){
    if(!pending || !geometry)return;
    try{
      pending.preview.apply(geometry);
      setSession(pending.candidate);
      setBindings(pending.receipt.bindings);
      recordStudy("Geometry commands",{source},{...pending.receipt,commands:pending.preview.commands});
    }catch(error){store({context,error:String(error)});}
    stage(undefined);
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
      <div className="native-examples">{commandRegistry.filter(e=>e.handler==="region"||e.handler==="study").map(e=>
        <button type="button" key={e.head} onClick={()=>change(e.example)}>{e.head}</button>)}
        <button type="button" onClick={()=>change("ParametricPlot3D[{Cos[t],Sin[t],t},{t,0,2 Pi}]")}>3D helix</button></div>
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
      {!context&&<p>ParametricPlot3D takes one iterator for Curves or two for Surfaces. Plot3D takes two. Probe a plot with M3DSurfacePoint, M3DCurvature or M3DMeanCurvature and a parameter pair.</p>}
      <p>Real lists, square matrices up to order 16, scalar arithmetic, Pi, Sin, Cos, Sqrt, N, Dot, Tr, Norm, Normalize,
        UnitVector, IdentityMatrix, DiagonalMatrix, Diagonal (real), MatrixPower, KroneckerProduct, PauliMatrix,
        HadamardMatrix[2], Transpose, Conjugate, ConjugateTranspose and Hermitian Eigenvalues.</p>
      <p>Det, LinearSolve, Inverse and negative matrix powers require real matrices.
        Complex results display I. External execution is disabled.</p>
    </details>
    <label>Insert example <select value="" onChange={e=>change(e.target.value)}>
      <option value="" disabled>Choose expression</option>
      {examples.map(s=><option key={s} value={s}>{s}</option>)}
    </select></label>
    {!context&&<>
      <h4>Session and Geometry</h4>
      <p>Assign exact values with = and end a line with a semicolon to hide its result. Definitions last until you clear them or reload.</p>
      <div className="native-examples">
        <button type="button" onClick={()=>change(derivative+"\nw")}>Evaluate derivative at 2</button>
        <button type="button" onClick={()=>change(derivative+"\nPlot[d,{x,-3,3},PlotPoints->121]")}>Plot derivative</button>
        {geometry&&<>
          <button type="button" onClick={()=>change(boxProgram)}>Create box1</button>
          <button type="button" onClick={()=>change(derivative+'\nM3DSceneSet["box1","Width"->w];\nPlot[d,{x,-3,3}]')}>Update box1 and plot</button>
        </>}
      </div>
      {bindings.length>0&&<section aria-label="Session definitions" className="session-definitions">
        {bindings.map(b=><code key={b.name}>{b.name} = {b.display}</code>)}
        <button type="button" onClick={()=>{session.clear();setBindings([]);change(source);}}>Clear definitions</button>
      </section>}
    </>}
    <textarea ref={editor} aria-label={title} spellCheck={false} rows={context?3:6} maxLength={1024} value={source} onChange={e=>change(e.target.value)}/>
    <button className="lab-run" type="button" onClick={()=>run()}>Run native command</button>
    {!context&&<CommandPlan key={source+revision} revision={revision} source={source} locate={s=>{
      const area=editor.current;
      if(area){area.focus();area.setSelectionRange(s.start,s.end);}
    }}/>}
    {pending&&<section className="command-plan" aria-label="Geometry changes">
      <header><strong>Review Geometry changes</strong><span>Selection · {pending.preview.selectedObjectId}</span></header>
      <ol>{pending.preview.commands.map(c=><li key={c.line}><code>{c.raw}</code></li>)}</ol>
      <p>Pending definitions and scene edits take effect together.</p>
      {pending.receipt.bindings.map(b=><code key={b.name}>{b.name} = {b.display}　</code>)}
      <details><summary>Procedural Scene Script snapshot</summary><pre>{pending.preview.snapshot}</pre></details>
      <div className="native-examples">
        <button type="button" className="lab-run" onClick={apply}>Apply to Geometry</button>
        <button type="button" onClick={()=>change(source)}>Discard preview</button>
      </div>
    </section>}
    {current&&(last.region?<RegionCommandView result={last.region} onGraph={onGraph}/>:last.curve?<SpaceCurveView key={last.curve.source} plot={last.curve} onOpen={onCurve}/>:last.symbolic?<SymbolicInspector onCell={onCell} result={last.symbolic} rerun={text=>{change(text);run(text);}}/>:last.scene?<SolidCommandView key={last.scene.source} initial={last.scene} open={onSolids}/>:last.graph?<GraphCommandView key={JSON.stringify(last.graph)} plot={last.graph} onGraph={onGraph}/>:last.plot?<SurfaceCommandView plot={last.plot} onOpen={onOpen}/>:last.error?<p role="alert">{last.error}</p>:<output aria-label="Command result">{last.value}</output>)}
  </section>;
}
