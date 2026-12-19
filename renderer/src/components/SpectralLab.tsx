import {referenceHamiltonian} from "../kernel/wolframSpectral";
import type {DensitySeed} from "./DensityLab";
import {useMemo,useState} from "react";
import {hermitianSpectrum,spectralExponential,evolveSpectralState, type SpectralScalar} from "@math3d/core";
import {recordStudy} from "../kernel/studyHistory";
import "./SpectralLab.css";

const presets={
  "Two qubits XX":referenceHamiltonian,
  "Three-site chain":[[0,1,0],[1,0,1],[0,1,0]],
  "Complex coupling":[[0,[0,-1],0],[[0,1],0,1],[0,1,0]],
  "Repeated levels":[[2,1,0],[1,2,0],[0,0,1]],
  "Four-site ring":[[0,1,0,1],[1,0,1,0],[0,1,0,1],[1,0,1,0]],
};
const fmt=(x:number)=>Number(x.toPrecision(7)).toString();
const complex=([x,y]:SpectralScalar)=>fmt(x)+(y?(y<0?" − ":" + ")+fmt(Math.abs(y))+"i":"");
type Spectrum=ReturnType<typeof hermitianSpectrum>;

function Vector({entries}:{entries:SpectralScalar[]}){
  return <div className="sl-vector">{entries.map(([x,y],i)=><div key={i}>
    <svg viewBox="-20 -20 40 40" width="48" height="48" role="img" aria-label={"Component "+i+" phase and magnitude"}>
      <circle r="17" fill="none" stroke="currentColor" opacity=".3"/>
      <path d="M-17 0H17M0 -17V17" stroke="currentColor" opacity=".2"/>
      <line x2={17*x} y2={-17*y} stroke="var(--arch-accent)" strokeWidth="2"/>
      <circle cx={17*x} cy={-17*y} r="2.6" fill="var(--arch-accent)"/>
    </svg>
    <span>|{i}⟩</span><code>{complex([x,y])}</code>
  </div>)}</div>;
}

type InspectProps={onInspect?:(seed:DensitySeed)=>void};
export function SpectralLab({onInspect,reference}:InspectProps&{reference?:boolean}){
  const [text,setText]=useState(JSON.stringify(reference?referenceHamiltonian:presets["Three-site chain"]));
  const [result,setResult]=useState<Spectrum>();
  const [selected,select]=useState(0);
  const [error,setError]=useState("");
  function edit(value:string){setText(value);setResult(undefined);select(0);setError("");}
  function solve(){
    try{
      const study=hermitianSpectrum(JSON.parse(text));
      setResult(study);select(0);setError("");
      recordStudy("Hermitian eigensystem",study.matrix,study,"numerical-agreement");
    }catch(e){setResult(undefined);setError(String(e));}
  }
  return <section className="sl-study" aria-label="Spectral laboratory">
    <article>
      <h3>Eigenvalue and eigenvector explorer</h3>
      <div className="sl-bar">{Object.entries(presets).map(([name,value])=>
        <button type="button" key={name} onClick={()=>edit(JSON.stringify(value))}>{name}</button>)}</div>
      <label>Hermitian matrix H<textarea rows={3} value={text} maxLength={24000} spellCheck={false}
        onChange={e=>edit(e.target.value)}/></label>
      <p>Enter a square JSON array of order 1–16. Use real numbers or [real, imaginary] pairs. Indices start at zero.</p>
      <button className="lab-run" type="button" onClick={solve}>Resolve spectrum</button>
      {error&&<p role="alert">{error}</p>}
    </article>
    {result&&<>
      <article>
        <h3>Energy levels</h3>
        <div className="sl-bar" role="group" aria-label="Select eigenvector">
          {result.values.map((v,i)=><button type="button" key={i} aria-pressed={i===selected}
            onClick={()=>select(i)}>λ{ i } = {fmt(v)}</button>)}
        </div>
        <p>Eigenvector {selected} · real axis horizontal, imaginary axis vertical</p>
        <Vector entries={result.vectors.map(row=>row[selected])}/>
        <p>Complex Jacobi · {result.sweeps} sweeps · relative residual {fmt(result.residual)} · orthogonality error {fmt(result.orthogonality)}</p>
        <small>Within a repeated level, any orthonormal basis of its eigenspace is valid.</small>
      </article>
      <Trajectory spectrum={result} onInspect={onInspect} isXX={text===JSON.stringify(referenceHamiltonian)}/>
    </>}
  </section>;
}

function Dynamics({spectrum,linkedTime}:{spectrum:Spectrum;linkedTime?:number}){
  const [manual,setTime]=useState("1");
  const time=linkedTime===undefined?manual:String(linkedTime);
  const [unitary,setUnitary]=useState(true);
  const [cell,setCell]=useState(0);
  const data=useMemo(()=>{
    try{
      if(!time.trim())throw Error("Enter a time.");
      return {value:spectralExponential(spectrum.matrix,Number(time),unitary)};
    }catch(e){return {error:String(e)};}
  },[spectrum,time,unitary]);
  const result=data.value,n=spectrum.values.length;
  const entries=result?.matrix.flat()??[];
  const peak=Math.max(...entries.map(z=>Math.hypot(...z)));
  return <article>
    <h3>Matrix exponential</h3>
    <div className="sl-bar">
      <label>Evolution operator <select value={unitary?"U":"E"} onChange={e=>setUnitary(e.target.value==="U")}>
        <option value="U">exp(−itH)</option><option value="E">exp(tH)</option>
      </select></label>
      <label>Matrix time <input type="number" step="any" readOnly={linkedTime!==undefined} value={time} onChange={e=>setTime(e.target.value)}/></label>
    </div>
    {data.error&&<p role="alert">{data.error}</p>}
    {result&&<>
      <p>V diag(f(λ)) V† · select a cell to inspect its complex value.</p>
      <div className="sl-grid" style={{gridTemplateColumns:"repeat("+n+", minmax(28px,1fr))"}}>
        {entries.map((z,i)=>{
          const label="Row "+Math.floor(i/n)+", column "+i%n;
          return <button type="button" key={i} title={label+" · "+complex(z)} aria-label={label}
            aria-pressed={cell===i} onClick={()=>setCell(i)}>
            <span style={{opacity:.08+.92*Math.hypot(...z)/peak}}/>
          </button>;
        })}
      </div>
      <p><code>A[{Math.floor(cell/n)}, {cell%n}] = {complex(entries[cell])}</code> · peak magnitude {fmt(peak)}</p>
      <p>Relative difference from scaling and squaring {fmt(result.relativeError)} · {result.squarings} squarings
        {result.unitarity!==null&&" · unitarity error "+fmt(result.unitarity)}</p>
    </>}
  </article>;
}

function Trajectory({spectrum,onInspect,isXX}:{spectrum:Spectrum;isXX:boolean}&InspectProps){
  const [initial,setInitial]=useState(JSON.stringify(spectrum.values.map((_,i)=>Number(i===0))));
  const [duration,setDuration]=useState(String(isXX?Math.PI/2:Math.PI));
  const [index,select]=useState(0);
  const [focus,setFocus]=useState(0);
  const [run,setRun]=useState<ReturnType<typeof evolveSpectralState>>();
  const [error,setError]=useState("");
  const sample=run?.samples[index];
  function reset(){setRun(undefined);setError("");select(0);}
  function evolve(){
    reset();
    try{
      const input=JSON.parse(initial);
      const data=evolveSpectralState(spectrum.matrix,input,Number(duration));
      setRun(data);
      recordStudy("Multi-state evolution",{matrix:spectrum.matrix,input,end:Number(duration)},
        {normDrift:data.normDrift,energyDrift:data.energyDrift,endpointError:data.endpointError,
          final:data.samples.at(-1)},"numerical-agreement");
    }catch(e){setError(String(e));}
  }
  const colour=(i:number)=>"hsl("+(i*137+186)%360+" 71% 44%)";
  return <>
    <Dynamics spectrum={spectrum} linkedTime={sample?.time}/>
    <article>
      <h3>Multi-state quantum explorer</h3>
      <p>Constant H · ℏ = 1 · dimensionless time · unit norm</p>
      <label>Initial amplitudes<textarea rows={2} maxLength={1500} value={initial}
        onChange={e=>{reset();setInitial(e.target.value);}}/></label>
      <div className="sl-bar">
        <label>Duration <input type="number" step="any" value={duration} onChange={e=>{reset();setDuration(e.target.value);}}/></label>
        <button type="button" className="lab-run" onClick={evolve}>Evolve amplitudes</button>
        {run&&<button type="button" onClick={reset}>Unlink time</button>}
      </div>
      {error&&<p role="alert">{error}</p>}
      {run&&sample&&<>
        <div className="sl-bar">{sample.probabilities.map((p,i)=><button type="button" key={i}
          style={{borderBottom:"4px solid "+colour(i)}} aria-pressed={i===focus} onClick={()=>setFocus(i)}>
          P({i}) = {fmt(p)}</button>)}</div>
        <svg viewBox="0 0 480 196" role="img" aria-label="State probabilities against time" style={{width:"100%",cursor:"crosshair"}}
          onPointerDown={e=>{
            const box=e.currentTarget.getBoundingClientRect();
            select(Math.min(128,Math.max(0,Math.round(((e.clientX-box.left)*480/box.width-28)/440*128))));
          }}>
          {[0,.5,1].map(p=><g key={p}><text x={2} y={172-152*p} fill="currentColor" fontSize={12}>{p}</text>
            <path d={"M28 "+(168-152*p)+"H468"} stroke="currentColor" opacity=".22"/></g>)}
          {sample.state.map((_,i)=>i).sort((a,b)=>Number(a===focus)-Number(b===focus)).map(i=>
            <polyline key={i} points={run.samples.map((s,k)=>[28+440*k/128,168-152*s.probabilities[i]].join(",")).join(" ")}
              stroke={colour(i)} opacity={i===focus?1:.45} strokeWidth={i===focus?3:2} fill="none"/>)}
          <path d={"M"+(28+440*index/128)+" 10V170"} stroke="currentColor" strokeDasharray="4 3"/>
          <circle cx={28+440*index/128} cy={168-152*sample.probabilities[focus]} r={5} fill={colour(focus)}/>
          <text x="28" y="188" fill="currentColor" fontSize={12}>0</text>
          <text x="468" y="188" textAnchor="end" fill="currentColor" fontSize={12}>{fmt(Number(duration))}</text>
        </svg>
        <label>Linked time sample <input type="range" min={0} max={128} value={index} style={{width:"100%"}}
          onChange={e=>select(Number(e.target.value))}/></label>
        <p>t = {fmt(sample.time)} · energy {fmt(sample.energy)} · norm squared {fmt(sample.normSquared)}</p>
        <Vector entries={sample.state}/>
        {onInspect&&<button type="button" onClick={()=>onInspect({time:sample.time,state:sample.state})}>Inspect snapshot in Density</button>}
        <p>Maximum norm drift {fmt(run.normDrift)} · energy drift {fmt(run.energyDrift)} · endpoint error {fmt(run.endpointError)}</p>
      </>}
    </article>
  </>;
}
