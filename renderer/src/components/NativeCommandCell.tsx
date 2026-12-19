import {useState} from "react";
import {bellExamples,nativeMatrixExamples,runNativeCommand,type NativeCommandContext} from "@math3d/core";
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

export function NativeCommandCell({context}:{context?:NativeCommandContext}){
  const pair=context&&"pair" in context,protocol=context&&"message" in context;
  const examples=pair?[...bellExamples,...nativeMatrixExamples]:
    protocol?[...protocolExamples,...nativeMatrixExamples]:nativeMatrixExamples;
  const title=pair?"Bell command":protocol?"Teleportation command":"Native command";
  const [source,edit]=useState<string>(examples[0]);
  const [last,store]=useState<{context?:NativeCommandContext;value?:string;error?:string}>();
  const current=last&&(last.context===context||
    (pair&&last.context&&"pair" in last.context&&last.context.pair===context.pair&&last.context.settings===context.settings)||
    (protocol&&last.context&&"message" in last.context&&last.context.resource===context.resource&&last.context.message===context.message));
  function change(s:string){edit(s);store(undefined);}
  function run(){
    try{
      const result=runNativeCommand(source,context);
      store({context,value:printValue(result)});
      const inputs=pair?{rho:context.pair,settings:context.settings}:context;
      recordStudy(title,{profile:"Native numeric v2",source,...inputs},result);
    }catch(error){store({context,error:String(error)});}
  }
  return <section className="native-cell" aria-label={title+" editor"}>
    <h3>Math3D Language · Native</h3>
    <p>Wolfram syntax · Machine precision · M3D commands are extensions.</p>
    {pair&&<p>Use rho for the current matrix, t for its tensor and a, ap, b, bp for the unit axes.</p>}
    {protocol&&<p>Use message for the input qubit and resource for the shared pair including noise.</p>}
    {!context&&<div className="native-examples">{nativeMatrixExamples.map(s=>
      <button key={s} type="button" aria-pressed={source===s} onClick={()=>change(s)}>{s.split("[")[0]}</button>)}</div>}
    <details><summary>Supported operations</summary>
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
    <textarea aria-label={title} spellCheck={false} rows={3} maxLength={1024} value={source} onChange={e=>change(e.target.value)}/>
    <button className="lab-run" type="button" onClick={run}>Run native command</button>
    {current&&(last.error?<p role="alert">{last.error}</p>:<output aria-label="Command result">{last.value}</output>)}
  </section>;
}
