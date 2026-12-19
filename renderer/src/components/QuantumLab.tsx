import {useState} from "react";
import {checkTwoStateEvolution,pauliXStudy} from "@math3d/core";
import {recordStudy} from "../kernel/studyHistory";

type Evolution=ReturnType<typeof checkTwoStateEvolution>;
const fmt=(x:number)=>Number(x.toPrecision(8)).toString();
const complex=([x,y]:number[])=>fmt(x)+(y<0?" − ":" + ")+fmt(Math.abs(y))+"i";
const examples={X:[1,0,0],Y:[0,1,0],Z:[0,0,1],Detuned:[1,0,.5]};
const labels=["X coupling","Y coupling","Z detuning"];

export function QuantumLab(){
  const [values,setValues]=useState(["1","0","0"]);
  const [basis,setBasis]=useState("0");
  const [result,setResult]=useState<Evolution>();
  const [index,select]=useState(0),[message,status]=useState("");
  function clear(){setResult(undefined);select(0);status("");}
  function run(){
    clear();
    try{
      const [x,y,z]=values.map(Number),input=pauliXStudy();
      input.matrix=[[[z,0],[x,-y]],[[x,y],[-z,0]]];
      input.initial=basis==="0"?[[1,0],[0,0]]:basis==="1"?[[0,0],[1,0]]:
        [[Math.SQRT1_2,0],[Math.SQRT1_2,0]];
      input.times=Array.from({length:257},(_,i)=>i*Math.PI/128);
      publish(checkTwoStateEvolution(input),0,"Two-state evolution");
    }catch(error){status(String(error));}
  }
  function publish(r:Evolution,k:number,operation:string){
    setResult(r);select(k);
    recordStudy(operation,r.input,{energies:r.energies,normDrift:r.normDrift,energyDrift:r.energyDrift,
      steps:r.check.steps,maxError:r.check.maxError},r.check.passes?"numerical-agreement":"discrepancy");
  }
  return <section className="lab-fields native-study" aria-label="Two-state quantum study">
    <article>
      <h3>Two-state Hamiltonian</h3>
      <p>H = x σₓ + y σᵧ + z σz · dimensionless · ℏ = 1 · ordered basis |0⟩, |1⟩</p>
      <div className="architecture-nav-actions">{Object.entries(examples).map(([name,v])=>
        <button key={name} type="button" onClick={()=>{clear();setValues(v.map(String));setBasis("0");}}>
          {name==="Detuned"?name:"Pauli "+name}</button>)}</div>
      <form onSubmit={e=>{e.preventDefault();run();}}>
        {labels.map((label,i)=><label key={label}>{label}<input required type="number" step="any" min="-8" max="8"
          value={values[i]} onChange={e=>{clear();setValues(values.map((v,j)=>j===i?e.target.value:v));}}/></label>)}
        <label>Initial state<select value={basis} onChange={e=>{clear();setBasis(e.target.value);}}>
          <option value="0">|0⟩</option><option value="1">|1⟩</option><option value="+">(|0⟩ + |1⟩) / √2</option>
        </select></label>
        <button className="lab-run">Evolve state</button>
      </form>
      <p role="status">{message}</p>
    </article>
    {result&&<article>
      <h3>Energy spectrum</h3>
      <p>Eigenvalues {result.energies.map(fmt).join(", ")} · gap {fmt(result.gap)}</p>
      <p>H = [{result.input.matrix.map(row=>"["+row.map(complex).join(", ")+"]").join(", ")}]</p>
      <p>Maximum norm drift {fmt(result.normDrift)} · energy drift {fmt(result.energyDrift)}</p>
      <p>Independent RK4 · {result.check.steps} steps · maximum amplitude error {fmt(result.check.maxError)}
        {" · "}{result.check.passes?"within tolerance":"discrepancy"} (limit {fmt(result.check.limit)})</p>
    </article>}
  </section>;
}
