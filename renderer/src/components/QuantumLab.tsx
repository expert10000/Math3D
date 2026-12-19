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
    {result&&<StatePlots result={result} index={index} select={select}/>}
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

function StatePlots({result:r,index,select}:{result:Evolution;index:number;select:(i:number)=>void}){
  const samples=r.samples,s=samples[index],last=samples.at(-1)!;
  const x=(t:number)=>30+t*420/last.time,y=(p:number)=>180-160*p;
  const [bx,by,bz]=s.bloch;
  const project=(a:number,b:number,c:number)=>[130+89*(.8*a-.6*b),112+89*(.36*a+.48*b-.8*c)];
  const tip=project(bx,by,bz);
  const orbit=samples.map(p=>project(p.bloch[0],p.bloch[1],p.bloch[2]).join(",")).join(" ");
  function probe(e:React.PointerEvent<SVGSVGElement>){
    const ctm=e.currentTarget.getScreenCTM();
    if(!ctm)return;
    const px=new DOMPoint(e.clientX,e.clientY).matrixTransform(ctm.inverse()).x;
    if(!Number.isFinite(px))return;
    select(samples.reduce((k,p,i)=>Math.abs(x(p.time)-px)<Math.abs(x(samples[k].time)-px)?i:k,0));
  }
  return <div className="lab-field-grid">
    <article>
      <h3>Occupation probabilities</h3>
      <svg viewBox="0 0 480 216" role="img" aria-label="Probability against time" style={{touchAction:"none"}}
        onPointerDown={e=>{e.currentTarget.setPointerCapture(e.pointerId);probe(e);}}
        onPointerMove={e=>{if(e.buttons===1)probe(e);}}>
        {[0,.5,1].map(p=><g key={p}><path stroke="currentColor" opacity=".22" d={"M30 "+y(p)+"H450"}/>
          <text x="4" y={y(p)+4} fontSize={12} fill="currentColor">{p}</text></g>)}
        {(["p0","p1"] as const).map((id,i)=><polyline key={id} fill="none" strokeWidth="2.5"
          stroke={i?"#008980":"#ca5b18"} points={samples.map(v=>[x(v.time),y(v[id])].join(",")).join(" ")}/>)}
        <path stroke="currentColor" strokeDasharray="3 4" d={"M"+x(s.time)+" 12V185"}/>
        <circle cx={x(s.time)} cy={y(s.p1)} r={5} fill="#008980"/>
        <g fill="currentColor" fontSize="12"><text x="30" y="201">0</text><text x="223" y="201">time</text>
          <text x="452" y="201" textAnchor="end">{fmt(last.time)}</text></g>
      </svg>
      <label>Time sample<input type="range" min={0} max={samples.length-1} value={index} onChange={e=>select(Number(e.target.value))}/></label>
      <p>t = {fmt(s.time)} · P(0) = {fmt(s.p0)} · P(1) = {fmt(s.p1)}</p>
      <p>Orange |0⟩ · teal |1⟩ · RK4 P(1) = {fmt(r.check.rows[index].p1)}</p>
      <p>ψ = ({s.state.map(complex).join(", ")})</p>
    </article>
    <article>
      <h3>Bloch sphere</h3>
      <svg role="img" aria-label="Projected Bloch vector and trajectory" viewBox="0 0 260 224" style={{maxHeight:280}}>
        <g stroke="currentColor" fill="none" opacity=".4">
          <circle cx="130" cy="112" r="89"/><ellipse cx="130" cy="112" rx="89" ry="53.4"/>
          <path strokeDasharray="3 3" d="M130 23V201M59 80L201 144M77 155L183 69"/>
        </g>
        <polyline stroke="#008980" fill="none" points={orbit} strokeWidth="1.8"/>
        <line x1="130" y1="112" x2={tip[0]} y2={tip[1]} stroke="#ca5b18" strokeWidth="2"/>
        <circle fill="#ca5b18" r="4" cx={tip[0]} cy={tip[1]}/>
        <g fill="currentColor" textAnchor="middle" fontSize="11">
          <text x="130" y="15">|0⟩</text><text x="130" y="218">|1⟩</text>
          <text x="211" y="149">x</text><text x="68" y="161">y</text>
        </g>
      </svg>
      <p>Bloch (x, y, z) = ({s.bloch.map(fmt).join(", ")})</p>
      <p>Energy {fmt(s.energy)} · norm squared {fmt(s.norm)}</p>
    </article>
  </div>;
}
