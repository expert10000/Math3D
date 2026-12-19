import {useMemo,useState} from "react";
import {pairOutcomes,pairSettings,samplePair,type SpectralScalar} from "@math3d/core";

type Input={matrix:SpectralScalar[][]};
const read=(s:string)=>s.trim()===""?NaN:Number(s);
const signs=["++","+−","−+","−−"];

export function PairTomography(input:Input){
  const [open,toggle]=useState<boolean>();
  return <section className="dm-tomo dm-pair" aria-label="Two-qubit tomography">
    <button type="button" aria-expanded={!!open} onClick={()=>toggle(!open)}>Two-qubit tomography</button>
    {open!==undefined&&<div hidden={!open}><Experiment {...input}/></div>}
  </section>;
}

function Experiment({matrix}:Input){
  const bits=Math.log2(matrix.length);
  const indices=Array.from({length:bits},(_,i)=>i);
  const pairs=indices.flatMap(a=>indices.filter(b=>b!==a).map(b=>[a,b]));
  const [pair,pick]=useState(0);
  const [a,b]=pairs[pair];
  const [budget,setBudget]=useState("4096");
  const [seed,setSeed]=useState("42");
  const [entered,edit]=useState<string[][]>();
  const [manual,setManual]=useState(false);
  const sample=useMemo(()=>{
    if(manual)return;
    try{return {value:samplePair(matrix,a,b,read(budget),read(seed))};}
    catch(e){return {error:String(e)};}
  },[matrix,a,b,manual,budget,seed]);
  const rows=useMemo(()=>manual?entered:sample?.value?.counts.map(row=>row.map(String)),[manual,entered,sample]);
  return <div className="dm-pair-grid">
    <div>
      <h4>Joint measurements</h4>
      <div className="dm-actions">
        <button type="button" aria-pressed={!manual} onClick={()=>setManual(false)}>Simulate pairs</button>
        <button type="button" aria-pressed={manual} onClick={()=>{
          if(!entered)edit(rows??pairSettings.map(()=>signs.map(()=>"")));
          setManual(true);
        }}>Enter joint counts</button>
      </div>
      {manual?<p>The first sign belongs to A and the second to B. Each setting may have its own shot total.
        Manual counts are independent of the prepared state.</p>:<>
        <p>Measure A and B on each copy after the first noise channel. Each row uses fresh copies.</p>
        <div className="dm-actions">
          <label>Ordered pair <select value={pair} onChange={e=>pick(Number(e.target.value))}>
            {pairs.map(([u,v],k)=><option value={k} key={k}>A = {u}, B = {v}</option>)}
          </select></label>
          <label>Shots per setting <input type="number" min="1" max="100000" value={budget} onChange={e=>setBudget(e.target.value)}/></label>
          <label>Pair seed <input type="number" min="0" max="4294967295" value={seed} onChange={e=>setSeed(e.target.value)}/></label>
        </div>
      </>}
      {sample?.error&&<p role="alert">{sample.error}</p>}
      {rows&&<table aria-label="Joint outcome counts">
        <thead><tr><th>AB</th>{signs.map(s=><th key={s}>{s}</th>)}</tr></thead>
        <tbody>{pairSettings.map((setting,i)=><tr key={setting}>
          <th scope="row">{setting}</th>
          {pairOutcomes.map((label,j)=><td key={label}>{manual?
            <input aria-label={setting+" "+label} type="number" min="0" max="100000" value={rows[i][j]}
              onChange={e=>{
                const next=rows.map(row=>[...row]);
                next[i][j]=e.target.value;
                edit(next);
              }}/>:rows[i][j]}</td>)}
        </tr>)}</tbody>
      </table>}
    </div>
  </div>;
}
