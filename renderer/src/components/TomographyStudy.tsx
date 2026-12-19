import {useMemo,useState} from "react";
import {sampleQubit,tomographyAxes,type SpectralScalar} from "@math3d/core";

type Input={matrix:SpectralScalar[][];target:number};
type Rows={plus:string;minus:string}[];
const read=(value:string)=>value.trim()===""?NaN:Number(value);
const fmt=(x:number)=>Math.abs(x)<1e-12?"0":Number(x.toPrecision(5)).toString();
export function TomographyStudy(input:Input){
  const [open,toggle]=useState(false);
  return <section aria-label="Qubit tomography" className="dm-tomo">
    <button type="button" aria-expanded={open} onClick={()=>toggle(!open)}>Qubit tomography</button>
    {open&&<Experiment {...input}/>}
  </section>;
}

function Experiment({matrix,target}:Input){
  const [manual,edit]=useState<Rows>();
  const [budget,setBudget]=useState("512");
  const [seed,setSeed]=useState("42");
  const sample=useMemo(()=>{
    if(manual)return;
    try{return {value:sampleQubit(matrix,target,read(budget),read(seed))};}
    catch(e){return {error:String(e)};}
  },[matrix,target,manual,budget,seed]);
  const rows=manual??sample?.value?.counts.map(c=>({plus:String(c.plus),minus:String(c.minus)}));
  return <>
    <h4>Pauli measurements</h4>
    <p>{manual?"Manual counts are independent of the prepared state. Each row may have its own total.":
      "Simulating qubit "+target+" after the first noise channel. Each measurement uses a fresh copy."}</p>
    <div className="dm-actions">
      <button type="button" aria-pressed={!manual} onClick={()=>edit(undefined)}>Simulate counts</button>
      <button type="button" aria-pressed={!!manual} onClick={()=>edit(rows??tomographyAxes.map(()=>({plus:"",minus:""})))}>Enter counts</button>
    </div>
    {!manual&&<div className="dm-actions">
      <label>Shots per axis <input type="number" min="1" max="100000" value={budget} onChange={e=>setBudget(e.target.value)}/></label>
      <label>Seed <input type="number" min="0" max="4294967295" value={seed} onChange={e=>setSeed(e.target.value)}/></label>
      <button type="button" disabled={!sample?.value} onClick={()=>setSeed(String((read(seed)+1)>>>0))}>Next sample</button>
    </div>}
    {sample?.error&&<p role="alert">{sample.error}</p>}
    {rows&&<table aria-label="Pauli outcome counts">
      <thead><tr><th>Axis</th><th>+1</th><th>−1</th><th>Shots</th></tr></thead>
      <tbody>{tomographyAxes.map((axis,i)=>{
        const total=read(rows[i].plus)+read(rows[i].minus);
        return <tr key={axis}><th scope="row">{axis}</th>
          {(["plus","minus"] as const).map(sign=><td key={sign}>{manual?
            <input aria-label={axis+" "+sign} type="number" min="0" max="100000" value={rows[i][sign]} onChange={e=>{
              const value=e.target.value;
              edit(manual.map((row,k)=>i===k?{...row,[sign]:value}:row));
            }}/>:rows[i][sign]}</td>)}
          <td>{Number.isFinite(total)?total:"—"}</td></tr>;
      })}</tbody>
    </table>}
  </>;
}
