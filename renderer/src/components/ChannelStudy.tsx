import {PairTomography} from "./PairTomography";
import {TomographyStudy} from "./TomographyStudy";
import {ProcessStudy} from "./ProcessStudy";
import {recordStudy} from "../kernel/studyHistory";
import {useMemo,useState} from "react";
import {applyQubitChannel,measureQubit,distinguishDensity,type MeasurementAxis,type inspectDensity,type QubitChannel} from "@math3d/core";

type Density=ReturnType<typeof inspectDensity>;
const fmt=(x:number)=>Number(x.toPrecision(6)).toString();
const channels:Record<QubitChannel,string>={
  dephasing:"Preserve populations and reduce off-diagonal coherence by a factor of 1 − p.",
  relaxation:"Transfer the selected qubit’s excited population to its ground state with probability p.",
  depolarization:"Replace the selected qubit by the maximally mixed state with probability p."
};
function comparison(input:Density,output:Density){
  const bits=Math.log2(input.matrix.length);
  return <div className="dm-bars" role="group" aria-label="Basis probabilities before and after the channel">
    {input.probabilities.map((before,i)=>{
      const after=output.probabilities[i];
      return <div key={i}>
        <code>|{i.toString(2).padStart(bits,"0")}⟩</code>
        <span><i style={{width:100*before+"%"}}/><i style={{width:100*after+"%"}}/></span>
        <code>{fmt(before)} → {fmt(after)}</code>
      </div>;
    })}
  </div>;
}
export function ChannelStudy({input}:{input:Density}){
  const [saved,save]=useState<object>();
  const [channel,choose]=useState<QubitChannel>("dephasing");
  const [strength,setStrength]=useState(.5);
  const [axis,setAxis]=useState<MeasurementAxis>("Z");
  const [target,select]=useState(0);
  const bits=Math.log2(input.matrix.length);
  const data=useMemo(()=>{
    try{
      const study=applyQubitChannel(input.matrix,channel,strength,target);
      const measurement=measureQubit(study.output.matrix,axis,target);
      const decision=distinguishDensity(input.matrix,study.output.matrix);
      return {study,measurement,decision};
    }catch(error){return {error:String(error)};}
  },[input,channel,strength,target,axis]);
  return <article className="dm-channel" aria-label="Quantum channel explorer">
    <h3>Local noise channel</h3>
    <p>The prepared density matrix is the input. Qubit 0 is the leftmost bit.</p>
    <div className="dm-actions">
      <label>Channel <select value={channel} onChange={e=>choose(e.target.value as QubitChannel)}>
        <option value="dephasing">Dephasing</option>
        <option value="relaxation">Amplitude damping</option>
        <option value="depolarization">Depolarization</option>
      </select></label>
      <label>Target qubit <select value={target} onChange={e=>select(Number(e.target.value))}>
        {Array.from({length:bits},(_,i)=><option key={i} value={i}>{i}</option>)}
      </select></label>
    </div>
    <p>{channels[channel]}</p>
    <label>Strength p = {fmt(strength)}<input aria-label="Channel strength" type="range" min="0" max="1" step=".01"
      value={strength} onChange={e=>setStrength(Number(e.target.value))}/></label>
    {data.error&&<p role="alert">{data.error}</p>}
    {data.study&&<>
      <h4>Basis probabilities · input → output</h4>
      {comparison(input,data.study.output)}
      <p>Purity {fmt(input.purity)} → {fmt(data.study.output.purity)} · entropy {fmt(input.entropy)} → {fmt(data.study.output.entropy)} bits</p>
      <small>{data.study.operatorCount} Kraus operators · maximum entry error of Σ K†K − I = {fmt(data.study.completeness)}</small>
      <div className="dm-readouts">
      <div className="dm-observation">
        <h4>Measure qubit {target} after the channel</h4>
        <div className="dm-actions">{(["X","Y","Z"] as const).map(a=>
          <button type="button" aria-pressed={a===axis} key={a} onClick={()=>setAxis(a)}>Measure {a}</button>)}</div>
        <div className="dm-metrics">{data.measurement.outcomes.map(o=>
          <div key={o.sign}>P({o.sign>0?"+1":"−1"})<strong>{fmt(o.probability)}</strong>
            {o.state?<span>Conditional purity {fmt(o.state.purity)}</span>:"No resolved outcome"}</div>)}</div>
        <p>⟨{axis}⟩ = {fmt(data.measurement.expectation)} · purity if the outcome is discarded {fmt(data.measurement.unobserved.purity)}</p>
        <details><summary>Conditional basis probabilities</summary>
          {data.measurement.outcomes.map(o=><p key={o.sign}>{o.sign>0?"+1":"−1"} · {o.state?o.state.probabilities.map(fmt).join(" · "):"Probability at or below 10⁻¹²"}</p>)}
        </details>
      </div>
      <div>
        <h4>Distinguish input from output</h4>
        <p>With equally likely inputs and one copy, the best possible measurement succeeds with probability (1 + D)/2.</p>
        <div className="dm-metrics">
          <div>Trace distance D<strong>{fmt(data.decision.distance)}</strong></div>
          <div>Success probability<strong>{fmt(data.decision.success)}</strong></div>
        </div>
        <p>Helstrom projector · probability check error {fmt(data.decision.error)}</p>
        <button type="button" className="lab-run" onClick={()=>{
          if(!data.study)return;
          recordStudy("Qubit channel and measurement",{matrix:input.matrix,channel,strength,target,axis},{
            measurement:data.measurement.outcomes.map(o=>o.probability),traceDistance:data.decision.distance,
            success:data.decision.success,purity:data.study.output.purity},"numerical-agreement");
          save(data);
        }}>Save channel study</button>
        {saved===data&&<span role="status"> Saved to history</span>}
      </div>
      </div>
    </>}
    {data.study&&<TomographyStudy matrix={data.study.output.matrix} target={target}/>}
    {data.study&&input.matrix.length>=4&&<PairTomography matrix={data.study.output.matrix}/>}
    <ProcessStudy channel={channel} strength={strength}/>
  </article>;
}
