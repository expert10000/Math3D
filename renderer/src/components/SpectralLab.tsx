import {useMemo,useState} from "react";
import {hermitianSpectrum,spectralExponential, type SpectralScalar} from "@math3d/core";
import {recordStudy} from "../kernel/studyHistory";
import "./SpectralLab.css";

const presets={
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

export function SpectralLab(){
  const [text,setText]=useState(JSON.stringify(presets["Three-site chain"]));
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
      <Dynamics spectrum={result}/>
    </>}
  </section>;
}

function Dynamics({spectrum}:{spectrum:Spectrum}){
  const [time,setTime]=useState("1");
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
      <label>Matrix time <input type="number" step="any" value={time} onChange={e=>setTime(e.target.value)}/></label>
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
