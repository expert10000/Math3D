import {useMemo,useState} from "react";
import {densityFromState,noisyPair,phiPlusResource,teleportQubit,teleportationBenchmark,
  type SpectralScalar} from "@math3d/core";
import {NativeCommandCell} from "./NativeCommandCell";
import {recordStudy} from "../kernel/studyHistory";
import "./TeleportationLab.css";

type Matrix=SpectralScalar[][];
type Result=ReturnType<typeof teleportQubit>;
const fmt=(x:number)=>Math.abs(x)<1e-12?"0":Number(x.toPrecision(6)).toString();
const stages=["Input","CNOT","Hadamard","Measure","Correct"];
const presets=["Ideal Φ+","Prepared pair","Product |00⟩"];
const rad=Math.PI/180;

export function TeleportationLab({matrix}:{matrix:Matrix}){
  const [open,toggle]=useState<boolean>();
  return <article className="tp-lab" aria-label="Teleportation laboratory">
    <button type="button" aria-expanded={!!open} onClick={()=>toggle(!open)}>Quantum teleportation</button>
    {open!==undefined&&<div hidden={!open}><Protocol matrix={matrix}/></div>}
  </article>;
}
function Protocol({matrix}:{matrix:Matrix}){
  const [theta,polar]=useState(90),[phi,azimuth]=useState(90);
  const [source,choose]=useState(0),[noise,mix]=useState(0);
  const [branch,pick]=useState(0),[step,seek]=useState(4);
  const [saved,save]=useState<{run:Result;branch:number;step:number}>();
  const data=useMemo(()=>{
    try{
      const a=theta*rad/2,b=phi*rad;
      const message=densityFromState([Math.cos(a),[Math.sin(a)*Math.cos(b),Math.sin(a)*Math.sin(b)]]).matrix;
      const base=source===0?phiPlusResource():source===1?matrix:densityFromState([1,0,0,0]).matrix;
      const resource=noisyPair(base,noise);
      return {base,resource,message,run:teleportQubit(message,resource),initial:teleportationBenchmark(base)};
    }catch(error){return {error:String(error)};}
  },[matrix,theta,phi,source,noise]);
  const run=data.run;
  return <>
    <p>Send a message qubit with a shared pair and two classical bits. The fixed correction table targets Φ+.
      A different phase in the prepared pair can reduce fidelity even at full entanglement.</p>
    <div className="dm-actions">{presets.map((s,i)=><button type="button" key={s} aria-pressed={i===source}
      onClick={()=>{choose(i);mix(0);}}>{s}</button>)}</div>
    <div className="tp-controls">
      <label>Message polar angle · {theta}°<input type="range" min="0" max="180" value={theta}
        aria-label="Message polar angle" onChange={e=>polar(Number(e.target.value))}/></label>
      <label>Message phase · {phi}°<input type="range" min="-180" max="180" value={phi}
        aria-label="Message phase" onChange={e=>azimuth(Number(e.target.value))}/></label>
      <label>Resource noise · {fmt(noise)}<input type="range" min="0" max="1" step=".001" value={noise}
        aria-label="Resource noise" onChange={e=>mix(Number(e.target.value))}/></label>
    </div>
    {!run?<p role="alert">{data.error}</p>:<>
      <div className="dm-metrics" aria-live="polite">
        <div>Before correction<strong>{fmt(run.uncorrectedFidelity)}</strong></div>
        <div>Message fidelity<strong>{fmt(run.fidelity)}</strong></div>
        <div>Pure-input average<strong>{fmt(run.benchmark.average)}</strong></div>
        <div>Φ+ overlap<strong>{fmt(run.benchmark.overlap)}</strong></div>
      </div>
      <div className="dm-pair-grid">
        <div>
          <h4>Three-wire circuit</h4>
          <Circuit step={step} branch={branch}/>
          <div className="dm-actions">{stages.map((s,i)=><button type="button" key={s} aria-pressed={step===i}
            onClick={()=>seek(i)}>{s}</button>)}</div>
          {step<3?<div className="tp-probs" aria-label="Register probabilities">
            {run.snapshots[step].probabilities.map((p,i)=><div key={i}>
              <code>|{i.toString(2).padStart(3,"0")}⟩</code><span><i style={{width:p*100+"%"}}/></span>{fmt(p)}
            </div>)}
          </div>:<BranchView run={run} step={step} branch={branch}/>}
          <h4>Alice’s outcomes</h4>
          <div className="tp-branches">{run.branches.map((b,i)=>
            <button type="button" key={b.bits} aria-label={"Outcome "+b.bits} aria-pressed={branch===i}
              onClick={()=>{pick(i);if(step<3)seek(3);}}>
              <strong>{b.bits}</strong> · {fmt(b.probability*100)}%<br/>{b.correction}
            </button>)}</div>
          <p>First bit → Z, second bit → X. Bob applies X before Z. The readouts above average every outcome with its probability.</p>
        </div>
        <div>
          <h4>Fidelity versus white noise</h4>
          <FidelityPlot initial={data.initial.average} current={run.benchmark.average} noise={noise}/>
          <p><strong>{run.benchmark.beatsClassical?"Above the classical benchmark":"At or below the classical benchmark"}</strong>
            {" · "}Uniform pure inputs, fixed protocol. The dashed line marks 2/3.</p>
          <p>{data.initial.noiseLimit>0?"Advantage below noise "+fmt(data.initial.noiseLimit):"No average advantage for this resource."}
            {" "}One perfectly transmitted message alone does not establish an advantage.</p>
          <NativeCommandCell context={{message:data.message,resource:data.resource}}/>
          <button type="button" onClick={()=>{
            recordStudy("Quantum teleportation",{source:presets[source],base:data.base,theta,phi,noise,branch,step},
              {output:run.output,fidelity:run.fidelity,benchmark:run.benchmark,
                branches:run.branches.map(b=>({outcome:b.bits,probability:b.probability,correction:b.correction,fidelity:b.fidelity}))});
            save({run,branch,step});
          }}>Save teleportation study</button>
          {saved?.run===run&&saved.step===step&&saved.branch===branch&&<span role="status"> Saved to history</span>}
        </div>
      </div>
    </>}
  </>;
}

function Circuit({step,branch}:{step:number;branch:number}){
  const xs=[62,114,169,224,292];
  return <svg viewBox="0 0 344 152" role="img" aria-label={"Teleportation circuit at "+stages[step]}>
    <rect x={xs[step]-24} y="5" width="48" height="140" rx="8" fill="var(--arch-accent)" opacity=".13"/>
    {[29,75,121].map((y,i)=><g key={y} fill="currentColor" fontSize="12">
      <text x="0" y={y+4}>{["Input","Alice","Bob"][i]}</text>
      <path d={"M44 "+y+" H"+(i===2?336:224)} stroke="currentColor" opacity=".55"/>
    </g>)}
    <g stroke="var(--arch-accent)" strokeWidth="2" fill="none">
      <path d="M114 29 V86"/><circle cx="114" cy="29" r="4" fill="var(--arch-accent)"/>
      <circle cx="114" cy="75" r="11"/><path d="M103 75H125"/>
      <path strokeDasharray="4 3" d="M224 29H311V109 M224 75H274V109"/>
    </g>
    {[[169,29,"H"],[224,29,step<3?"M":String(branch>>1)],[224,75,step<3?"M":String(branch&1)],
      [274,121,step===4&&!(branch&1)?"I":"X"],[311,121,step===4&&!(branch>>1)?"I":"Z"]].map(([x,y,label],i)=>
      <g key={i} transform={"translate("+x+" "+y+")"}>
        <rect x="-13" y="-13" width="26" height="26" rx="5" fill="var(--lab-paper)" stroke="var(--arch-accent)"/>
        <text y="5" textAnchor="middle" fill="currentColor" fontSize="14">{label}</text>
      </g>)}
  </svg>;
}
function BranchView({run,branch,step}:{run:Result;branch:number;step:number}){
  const b=run.branches[branch],state=step===3?b.raw:b.corrected;
  if(!state)return <p>Outcome {b.bits} has negligible probability. No conditional state is displayed.</p>;
  const axes=(m:Matrix)=>[2*m[0][1][0],-2*m[0][1][1],m[0][0][0]-m[1][1][0]];
  const input=axes(run.input);
  return <>
    <p>Outcome {b.bits} · {step===3?"Before correction":"Corrected fidelity "+fmt(b.fidelity!)}</p>
    <svg viewBox="0 0 320 112" role="img" aria-label="Message and conditional Bob Bloch coordinates">
      <path d="M166 6V106" stroke="currentColor" strokeDasharray="2 3"/>
      {axes(state).map((v,i)=><g key={i} transform={"translate(0 "+(20+i*34)+")"}>
        <text x="4" y="4" fill="currentColor">{"XYZ"[i]}</text>
        <path d={"M166 -5h"+input[i]*110} stroke="var(--arch-accent)" strokeWidth="6"/>
        <path d={"M166 5h"+v*110} stroke="#d17c28" strokeWidth="6"/>
        <text x="318" y="5" fill="currentColor" textAnchor="end" fontSize="11">{v.toFixed(2)}</text>
      </g>)}
    </svg>
    <small>Top bar · message. Orange bar · Bob for the selected outcome.</small>
  </>;
}
function FidelityPlot({initial,current,noise}:{initial:number;current:number;noise:number}){
  const x=(p:number)=>30+270*p,y=(f:number)=>149-126*f;
  return <svg viewBox="0 0 326 176" role="img" aria-label="Mean teleportation fidelity against resource noise">
    <rect x="30" y="23" width="270" height="126" fill="var(--arch-node)"/>
    <path d="M30 65H300" stroke="currentColor" strokeDasharray="4 3"/>
    <g fill="currentColor" fontSize="11"><text x="12" y="27">1</text><text x="6" y="69">2/3</text>
      <text x="12" y="151">0</text><text x="30" y="166">0</text><text x="149" y="166">noise</text><text x="294" y="166">1</text></g>
    <path d={"M30 "+y(initial)+" L300 "+y(.5)} stroke="var(--arch-accent)" strokeWidth="3"/>
    <path d={"M"+x(noise)+" 23V149"} stroke="#d17c28"/>
    <circle cx={x(noise)} cy={y(current)} r="5" fill="#d17c28"/>
  </svg>;
}
