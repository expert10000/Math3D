import {TeleportationLab} from "./TeleportationLab";
import {BellExplorer} from "./BellExplorer";
import {ChannelStudy} from "./ChannelStudy";
import {useMemo,useState} from "react";
import {densityFromState,inspectDensity,reduceDensity,densityEntanglement,type SpectralScalar} from "@math3d/core";
import {recordStudy} from "../kernel/studyHistory";
import "./DensityLab.css";

export type DensitySeed={state:SpectralScalar[];time:number};
const q=Math.SQRT1_2;
const examples=[
  {label:"Bell pair",input:[q,0,0,[0,-q]]},
  {label:"Product state",input:[q,0,[0,q],0]},
  {label:"Classical mixture",input:[[.5,0,0,0],[0,0,0,0],[0,0,0,0],[0,0,0,.5]],mixed:true},
  {label:"Qubit × qutrit",input:[q,0,0,0,0,q]},
];
const fmt=(x:number)=>Math.abs(x)<1e-13?"0":Number(x.toPrecision(6)).toString();
type Density=ReturnType<typeof inspectDensity>;
function MatrixMap({matrix,label}:{matrix:SpectralScalar[][];label:string}){
  const [picked,pick]=useState(0);
  const n=matrix.length,cell=picked<n*n?picked:0;
  const [x,y]=matrix[Math.floor(cell/n)][cell%n];
  return <div className="dm-map">
    <div role="group" aria-label={label} style={{gridTemplateColumns:"repeat("+n+",minmax(24px,1fr))"}}>
      {matrix.flat().map(([re,im],i)=>{
        const value=Math.hypot(re,im),angle=Math.atan2(im,re)*180/Math.PI;
        const name=label+" ["+Math.floor(i/n)+", "+i%n+"]";
        return <button key={i} type="button" aria-pressed={i===cell} aria-label={name}
          title={name+" · magnitude "+fmt(value)} onClick={()=>pick(i)}>
          <span style={{background:"hsl("+(175-angle)+" 67% 39%)",opacity:Math.min(1,Math.sqrt(value))}}/>
          {value>1e-13&&<i style={{transform:"rotate("+(-angle)+"deg)"}}/>}
        </button>;
      })}
    </div>
    <p><code>ρ[{Math.floor(cell/n)}, {cell%n}] = {fmt(x)} {y<0?"−":"+"} {fmt(Math.abs(y))}i</code></p>
  </div>;
}

export function DensityLab({seed}:{seed?:DensitySeed}){
  const [source,setSource]=useState(seed?"Spectral at t = "+fmt(seed.time):examples[0].label);
  const [text,setText]=useState(JSON.stringify(seed?.state??examples[0].input));
  const [mixed,setMixed]=useState(false);
  const [noise,setNoise]=useState(0);
  const [split,setSplit]=useState(2);
  const [saved,setSaved]=useState(false);
  function edit(value:string,label="Custom input",matrix=mixed){
    setSource(label);setMixed(matrix);setText(value);setNoise(0);setSaved(false);
  }
  const calculation=useMemo(()=>{
    try{
      const input=JSON.parse(text);
      if(!mixed)return {value:densityFromState(input,noise)};
      const {matrix}=inspectDensity(input);
      const rho=matrix.map((row,i)=>row.map(([x,y],j)=>[(1-noise)*x+(i===j?noise/matrix.length:0),(1-noise)*y]));
      return {value:inspectDensity(rho)};
    }catch(error){return {error:String(error)};}
  },[text,mixed,noise]);
  const rho=calculation.value;
  const dimensions=rho?.matrix.map((_,i)=>i).filter(i=>i>1&&rho.matrix.length%i===0)??[];
  const dA=dimensions.includes(split)?split:dimensions[0];
  const parts=useMemo(()=>{
    if(!rho||!dA)return;
    try{return {value:reduceDensity(rho.matrix,dA),witness:densityEntanglement(rho.matrix,dA)};}
    catch(error){return {error:String(error)};}
  },[rho,dA]);
  return <section className="dm-lab" aria-label="Density laboratory">
    <article>
      <h3>Prepare a state</h3>
      <div className="dm-actions">{examples.map(item=><button type="button" key={item.label}
        aria-pressed={source===item.label} onClick={()=>edit(JSON.stringify(item.input),item.label,!!item.mixed)}>{item.label}</button>)}</div>
      <p>{source} · Native · ℏ = 1</p>
      <label>Input form <select value={mixed?"matrix":"vector"} onChange={e=>edit(text,"Custom input",e.target.value==="matrix")}>
        <option value="vector">Unit vector ψ</option><option value="matrix">Density matrix ρ</option>
      </select></label>
      <textarea aria-label="State input" rows={3} value={text} maxLength={24000} spellCheck={false} onChange={e=>edit(e.target.value)}/>
      <p>Use JSON numbers or [real, imaginary] pairs. Enter up to 16 amplitudes or a Hermitian, positive semidefinite matrix with trace one.</p>
      <label>White noise <strong>{fmt(noise*100)}%</strong>
        <input type="range" min="0" max="1" step="0.001" value={noise} aria-label="White noise"
          onChange={e=>{setNoise(Number(e.target.value));setSaved(false);}}/></label>
      <p>ρ(p) = (1 − p)ρ + pI/d</p>
      {calculation.error&&<p role="alert">{calculation.error}</p>}
      {rho&&!!dA&&<p><label>Subsystem dimensions <select value={dA} onChange={e=>{
        setSplit(Number(e.target.value));setSaved(false);
      }}>{dimensions.map(d=><option key={d} value={d}>{d} × {rho.matrix.length/d}</option>)}</select></label></p>}
      {rho&&!dA&&<p>Subsystems require a composite dimension, such as 4 or 6.</p>}
      {parts?.error&&<p role="alert">{parts.error}</p>}
      {rho&&<button type="button" className="lab-run" onClick={()=>{
        recordStudy("Density matrix",{source,input:JSON.parse(text),mixed,noise,dA:dA??null},{purity:rho.purity,entropy:rho.entropy,mutualInformation:parts?.value?.mutualInformation??null,negativity:parts?.witness?.negativity??null,probabilities:rho.probabilities},"numerical-agreement");setSaved(true);
      }}>Save to history</button>}
      {saved&&<span role="status"> Saved to history</span>}
    </article>
    {rho&&<DensityView rho={rho}/>}
    {rho?.matrix.length===4&&<article className="dm-bell-panel"><BellExplorer matrix={rho.matrix}/></article>}
    {rho?.matrix.length===4&&<TeleportationLab matrix={rho.matrix}/>}
    {rho&&rho.matrix.length>1&&Number.isInteger(Math.log2(rho.matrix.length))&&<ChannelStudy key={rho.matrix.length} input={rho}/>}
    {parts?.value&&<Subsystems parts={parts.value}/>}
    {parts?.witness&&<Witness witness={parts.witness}/>}
  </section>;
}
function DensityView({rho}:{rho:Density}){
  return <>
    <article>
      <h3>Density matrix · {rho.matrix.length} × {rho.matrix.length}</h3>
      <div className="dm-metrics">{[["Trace",rho.trace],["Purity",rho.purity],["Entropy (bits)",rho.entropy]].map(([label,v])=>
        <div key={label}>{label}<strong>{fmt(Number(v))}</strong></div>)}</div>
      <MatrixMap matrix={rho.matrix} label="Joint state"/>
      <small>Brightness shows magnitude. The line points along the complex phase, with positive real to the right.</small>
      <p>Measurement probabilities · {rho.probabilities.map(fmt).join(" · ")}</p>
    </article>
  </>;
}

function Subsystems({parts}:{parts:ReturnType<typeof reduceDensity>}){
  const [side,choose]=useState<"A"|"B">("A");
  const reduced=side==="A"?parts.a:parts.b;
  return <article aria-label="Subsystem analysis">
    <h3>Subsystems · {parts.dA} × {parts.dB}</h3>
    <p>Basis index = a × {parts.dB} + b. Trace out the other subsystem to obtain its partner’s state.</p>
    <div className="dm-actions">{(["A","B"] as const).map(s=>
      <button key={s} type="button" aria-pressed={side===s} onClick={()=>choose(s)}>Keep {s}</button>)}</div>
    <div className="dm-metrics">
      <div>S(A) bits<strong>{fmt(parts.a.entropy)}</strong></div>
      <div>S(B) bits<strong>{fmt(parts.b.entropy)}</strong></div>
      <div>I(A:B) bits<strong>{fmt(parts.mutualInformation)}</strong></div>
    </div>
    <MatrixMap key={side} matrix={reduced.matrix} label={"Subsystem "+side}/>
    <p>Subsystem {side} · purity {fmt(reduced.purity)} · spectrum {reduced.spectrum.map(fmt).join(", ")}</p>
    <small>Mutual information S(A) + S(B) − S(AB) includes classical and quantum correlations.</small>
  </article>;
}

function Witness({witness:w}:{witness:ReturnType<typeof densityEntanglement>}){
  const maximum=Math.max(...w.values.map(Math.abs));
  const step=344/w.values.length;
  return <article aria-label="Entanglement witness">
    <h3>Partial transpose on B</h3>
    <p><strong>{w.verdict}</strong> · minimum eigenvalue {fmt(w.values[0])}</p>
    <div className="dm-metrics">
      <div>Negativity<strong>{fmt(w.negativity)}</strong></div>
      <div>Log negativity<strong>{fmt(w.logNegativity)}</strong></div>
    </div>
    <svg viewBox="0 0 400 180" role="img" aria-label="Signed partial transpose spectrum" style={{width:"100%"}}>
      <g fill="currentColor" fontSize="11">
        <text x="4" y="16">+{fmt(maximum)}</text><text x="4" y="87">0</text>
        <text x="4" y="155">−{fmt(maximum)}</text>
      </g>
      <path d="M48 84H394" stroke="currentColor" opacity=".5"/>
      {w.values.map((v,i)=>{
        const h=Math.abs(v)*70/maximum;
        return <g key={i}>
          <rect x={50+step*(i+.1)} width={step*.8} y={v<0?84:84-h} height={h}
            fill={v< -w.tolerance?"#cf6327":"var(--arch-accent)"} rx="3"><title>λ{i} = {fmt(v)}</title></rect>
          <text x={50+step*(i+.5)} y="173" textAnchor="middle" fill="currentColor" fontSize="11">λ{i}</text>
        </g>;
      })}
    </svg>
    <p>Eigenvalues · {w.values.map(fmt).join(", ")}</p>
    <small>Values below −10⁻¹² indicate entanglement. Positive partial transpose implies separability only in 2 × 2 and 2 × 3 systems and their reversals. These are numerical checks.</small>
    <details><summary>Inspect transposed cells</summary><MatrixMap label="Partial transpose" matrix={w.transpose}/></details>
  </article>;
}
