import {BellExplorer} from "./BellExplorer";
import {useMemo,useState} from "react";
import {recordStudy} from "../kernel/studyHistory";
import {assessPair,pairOutcomes,pairSettings,samplePair,type SpectralScalar} from "@math3d/core";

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
  const [confidence,choose]=useState(.95);
  const [saved,save]=useState<Assessment>();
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
  const analysis=useMemo(()=>{
    if(!rows)return;
    const counts=rows.map(row=>row.map(read));
    try{return {counts,value:assessPair(counts,confidence,sample?.value?.reference.matrix)};}
    catch(e){return {error:String(e)};}
  },[rows,sample,confidence]);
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
      {analysis?.error&&<p role="alert">{analysis.error}</p>}
    </div>
    {analysis?.value&&<>
      <Correlations result={analysis.value}/>
      <div>
        <h4>Entanglement and sampling error</h4>
        <label>Confidence <select aria-label="Pair confidence" value={confidence} onChange={e=>choose(Number(e.target.value))}>
          {[.9,.95,.99,.999].map(c=><option key={c} value={c}>{100*c}%</option>)}
        </select></label>
        <Evidence result={analysis.value}/>
        <button type="button" onClick={()=>{
          const result=analysis.value;
          if(!result)return;
          const source=sample?.value;
          recordStudy("Two-qubit tomography",{settings:pairSettings,outcomes:pairOutcomes,
            counts:analysis.counts,confidence,mode:source?"simulation":"manual",
            ...(source?{a,b,seed:source.seed,shots:source.shots,reference:source.reference.matrix}:{})},
            {raw:result.fit.raw,state:result.fit.state.matrix,correction:result.fit.correction,
              partialTranspose:result.witness.values,negativity:result.witness.negativity,
              radius:result.radius,upper:result.upper,supported:result.supported,error:result.error},
            "statistical estimate");
          save(result);
        }}>Save pair study</button>
        {saved===analysis.value&&<span role="status"> Saved to history</span>}
        <BellExplorer fitted matrix={analysis.value.fit.state.matrix}/>
      </div>
    </>}
  </div>;
}

type Assessment=ReturnType<typeof assessPair>;
const fmt=(x:number)=>Math.abs(x)<1e-12?"0":Number(x.toPrecision(5)).toString();
const complex=([x,y]:SpectralScalar)=>fmt(x)+(Math.abs(y)<1e-12?"":(y<0?" − ":" + ")+fmt(Math.abs(y))+"i");
const axes=["I","X","Y","Z"];
const labels=["XI","YI","ZI","IX","IY","IZ",...pairSettings];

function Correlations({result}:{result:Assessment}){
  const {fit}=result;
  const [picked,select]=useState(14);
  const [raw,showRaw]=useState(false);
  const matrix=raw?fit.linear:fit.state.matrix;
  return <div>
    <h4>Pauli correlations</h4>
    <div className="dm-actions">
      <button type="button" aria-pressed={!raw} onClick={()=>showRaw(false)}>Physical fit</button>
      <button type="button" aria-pressed={raw} onClick={()=>showRaw(true)}>Raw inversion</button>
    </div>
    <table className="dm-coefficients" aria-label="Pauli coefficient map">
      <thead><tr><th>A ∖ B</th>{axes.map(axis=><th key={axis}>{axis}</th>)}</tr></thead>
      <tbody>{axes.map(a=><tr key={a}><th scope="row">{a}</th>
        {axes.map(b=>{
          const name=a+b,k=labels.indexOf(name);
          if(k<0)return <td key={b}>1</td>;
          const v=(raw?fit.raw:fit.fitted)[k];
          return <td key={b}>
            <button type="button" aria-label={"Inspect "+name} aria-pressed={picked===k}
              onClick={()=>select(k)} style={{backgroundColor:"rgba("+(v<0?"229,132,48":"20,160,156")+","+(.04+.36*Math.abs(v))+")"}}>
              {v.toFixed(2).replace("-0.00","0.00")}
            </button>
          </td>;
        })}</tr>)}</tbody>
    </table>
    <small>Orange indicates negative values and teal indicates positive values. I denotes the identity.</small>
    <p>{labels[picked]} · {fit.totals[picked]} shots · raw {fmt(fit.raw[picked])} → fit {fmt(fit.fitted[picked])}</p>
    <div className="dm-metrics">
      <div>Minimum raw eigenvalue<strong>{fmt(fit.values[0])}</strong></div>
      <div>Projection distance<strong>{fmt(fit.correction)}</strong></div>
    </div>
    <details>
      <summary>{raw?"Raw matrix":"Reconstructed pair matrix"}</summary>
      <p>Basis order · 00, 01, 10, 11. The first bit is A.</p>
      <div className="dm-pair-scroll">
        <table aria-label="Pair matrix"><tbody>
          {matrix.map((row,i)=><tr key={i}>{row.map((z,j)=><td key={j}>{complex(z)}</td>)}</tr>)}
        </tbody></table>
      </div>
      <p>Raw eigenvalues · {fit.values.map(fmt).join(", ")}<br/>Fitted eigenvalues · {fit.state.spectrum.map(fmt).join(", ")}</p>
      <p>The fitted matrix has trace one and nonnegative eigenvalues. The projection minimizes Frobenius distance to the raw matrix.</p>
    </details>
  </div>;
}

function Evidence({result}:{result:Assessment}){
  const {witness,radius,upper,supported,error,confidence}=result;
  const min=witness.values[0],scale=Math.max(.5,Math.abs(upper),Math.abs(min));
  const position=(v:number)=>160+132*v/scale;
  return <>
    <p className="dm-pair-verdict" data-supported={supported}>
      <strong>{supported?"Entanglement supported":"Inconclusive"}</strong> at {100*confidence}% confidence
    </p>
    <svg viewBox="0 0 320 88" role="img" aria-label="Minimum partial transpose eigenvalue and upper confidence bound">
      <path d="M28 42H292" stroke="currentColor" opacity=".35"/>
      <path d="M160 12V72" stroke="currentColor" strokeDasharray="3 3"/>
      <line x1={position(min)} x2={position(upper)} y1="42" y2="42" stroke="var(--arch-accent)" strokeWidth="4"/>
      <circle cx={position(min)} cy="42" r="5" fill="var(--arch-accent)"/>
      <path transform={"translate("+position(upper)+" 42)"} d="M0 -9V9" stroke="#d17c28" strokeWidth="3"/>
      <g textAnchor="middle" fill="currentColor" fontSize="11">
        <text x={position(min)} y="23">{fmt(min)}</text>
        <text x={position(upper)} y="66">{fmt(upper)}</text>
        <text x="160" y="84">0</text>
      </g>
    </svg>
    <p>The dot marks the smallest eigenvalue of the fitted partial transpose.
      The orange upper bound must stay below zero to support entanglement.</p>
    <div className="dm-metrics">
      <div>Fitted negativity<strong>{fmt(witness.negativity)}</strong></div>
      <div>Sampling radius<strong>{fmt(radius)}</strong></div>
      {error!==null&&<div>Simulation error<strong>{fmt(error)}</strong></div>}
    </div>
    <small>Radius and simulation error use Frobenius distance. An inconclusive result leaves entanglement undecided.</small>
    <details>
      <summary>How the bound works</summary>
      <p>Each local mean pools three settings. Each correlation uses its own row. Simultaneous Hoeffding intervals
        bound all 15 means. Half the Euclidean length of the interval half-widths gives a conservative radius.
        Projection onto physical states cannot increase this error. Partial transpose preserves Frobenius distance.</p>
      <p>This assumes one fixed measurement plan, independent copies of the same state and calibrated Pauli measurements.
        It excludes drift and repeated searches for a favorable sample.</p>
    </details>
  </>;
}
