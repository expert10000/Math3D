import {useMemo,useState} from "react";
import {recordStudy} from "../kernel/studyHistory";
import {assessTomography,sampleQubit,tomographyAxes,type SpectralScalar} from "@math3d/core";

type Input={matrix:SpectralScalar[][];target:number};
type Rows={plus:string;minus:string}[];
const read=(value:string)=>value.trim()===""?NaN:Number(value);
const fmt=(x:number)=>Math.abs(x)<1e-12?"0":Number(x.toPrecision(5)).toString();
export function TomographyStudy(input:Input){
  const [open,toggle]=useState<boolean>();
  return <section aria-label="Qubit tomography" className="dm-tomo">
    <button type="button" aria-expanded={!!open} onClick={()=>toggle(!open)}>Qubit tomography</button>
    {open!==undefined&&<div hidden={!open}><Experiment {...input}/></div>}
  </section>;
}

function Experiment({matrix,target}:Input){
  const [confidence,choose]=useState(.95);
  const [saved,save]=useState<Assessment>();
  const [entered,edit]=useState<Rows>();
  const [editing,setEditing]=useState(false);
  const manual=editing?entered:undefined;
  const [budget,setBudget]=useState("512");
  const [seed,setSeed]=useState("42");
  const sample=useMemo(()=>{
    if(manual)return;
    try{return {value:sampleQubit(matrix,target,read(budget),read(seed))};}
    catch(e){return {error:String(e)};}
  },[matrix,target,manual,budget,seed]);
  const rows=useMemo(()=>manual??sample?.value?.counts.map(c=>({plus:String(c.plus),minus:String(c.minus)})),[manual,sample]);
  const analysis=useMemo(()=>{
    if(!rows)return;
    const counts=rows.map(c=>({plus:read(c.plus),minus:read(c.minus)}));
    try{return {counts,value:assessTomography(counts,confidence,sample?.value?.reference.state.matrix)};}
    catch(e){return {error:String(e)};}
  },[rows,sample,confidence]);
  return <>
    <h4>Pauli measurements</h4>
    <p>{manual?"Manual counts are independent of the prepared state. Each row may have its own total.":
      "Simulating qubit "+target+" after the first noise channel. Each measurement uses a fresh copy."}</p>
    <div className="dm-actions">
      <button type="button" aria-pressed={!manual} onClick={()=>setEditing(false)}>Simulate counts</button>
      <button type="button" aria-pressed={!!manual} onClick={()=>{
        if(!entered)edit(rows??tomographyAxes.map(()=>({plus:"",minus:""})));
        setEditing(true);
      }}>Enter counts</button>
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
    {analysis?.error&&<p role="alert">{analysis.error}</p>}
    {analysis?.value&&<>
      <Estimate result={analysis.value}/>
      <h4>Sampling uncertainty</h4>
      <label>Confidence <select aria-label="Confidence level" value={confidence} onChange={e=>choose(Number(e.target.value))}>
        {[.9,.95,.99,.999].map(c=><option key={c} value={c}>{100*c}%</option>)}
      </select></label>
      <div className="dm-metrics">
        <div>Trace distance bound<strong>{fmt(analysis.value.bound)}</strong></div>
        {analysis.value.comparison&&<>
          <div>Actual trace distance<strong>{fmt(analysis.value.comparison.distance)}</strong></div>
          <div>Squared fidelity<strong>{fmt(analysis.value.comparison.fidelity)}</strong></div>
        </>}
      </div>
      <table aria-label="Simultaneous Pauli intervals">
        <thead><tr><th>Axis</th><th>Lower</th><th>Upper</th></tr></thead>
        <tbody>{analysis.value.intervals.map(({low,high},i)=><tr key={i}>
          <th scope="row">{tomographyAxes[i]}</th><td>{fmt(low)}</td><td>{fmt(high)}</td>
        </tr>)}</tbody>
      </table>
      <p>These simultaneous Hoeffding intervals assume independent measurements of identically prepared copies.
        The bound covers sampling error at the chosen confidence for one fixed experiment. Calibration error and drift are excluded.</p>
      <button type="button" onClick={()=>{
        const result=analysis.value;
        if(!result)return;
        const source=sample?.value;
        recordStudy("Qubit tomography",{counts:analysis.counts,confidence,mode:source?"simulation":"manual",
          ...(source?{target,seed:source.seed,shots:source.shots,reference:source.reference.state.matrix}:{})},
          {raw:result.fit.raw,fit:result.fit.vector,state:result.fit.state.matrix,correction:result.fit.correction,
           intervals:result.intervals,bound:result.bound,comparison:result.comparison},"statistical estimate");
        save(result);
      }}>Save tomography</button>
      {saved===analysis.value&&<span role="status"> Saved to history</span>}
    </>}
  </>;
}

type Assessment=ReturnType<typeof assessTomography>;
const complex=([x,y]:SpectralScalar)=>fmt(x)+(Math.abs(y)<1e-12?"":(y<0?" − ":" + ")+fmt(Math.abs(y))+"i");
function Estimate({result}:{result:Assessment}){
  const {fit,comparison}=result;
  const x=(v:number)=>154+116*v;
  return <div className="dm-readouts">
    <div>
      <h4>Bloch coordinates</h4>
      <svg viewBox="0 0 310 160" role="img" aria-label="Observed and reconstructed Bloch coordinates">
        <g fontSize="11" fill="currentColor">
          {[-1,0,1].map(n=><g key={n}>
            <text x={x(n)} y="14" textAnchor="middle">{n}</text>
            <line x1={x(n)} x2={x(n)} y1="20" y2="151" stroke="currentColor" opacity=".22" strokeDasharray="3 4"/>
          </g>)}
          {tomographyAxes.map((a,i)=><g key={a} transform={"translate(0 "+(42+43*i)+")"}>
            <text x="12" y="4">{a}</text>
            <line x1={x(-1)} x2={x(1)} stroke="currentColor" opacity=".3"/>
            <line x1={x(result.intervals[i].low)} x2={x(result.intervals[i].high)}
              y1="-7" y2="-7" stroke="currentColor" opacity=".3" strokeWidth="4" strokeLinecap="round"/>
            <circle cx={x(fit.raw[i])} cy="-7" r="4" fill="none" stroke="currentColor" strokeWidth="1.5"/>
            <circle cx={x(fit.vector[i])} cy="6" r="4" fill="var(--arch-accent)"/>
            {comparison&&<path d="M0 -6V6" transform={"translate("+x(comparison.vector[i])+" 0)"} stroke="#d17c28" strokeWidth="2.5"/>}
          </g>)}
        </g>
      </svg>
      <small>Open circles and bars show measurements and their intervals. Filled circles show the physical estimate.
        {comparison&&" Orange ticks mark the simulated state."}</small>
      <p>Raw · ({fit.raw.map(fmt).join(", ")})<br/>Fit · ({fit.vector.map(fmt).join(", ")})</p>
    </div>
    <div>
      <h4>Reconstructed density matrix</h4>
      <table aria-label="Reconstructed density matrix"><tbody>
        {fit.state.matrix.map((row,i)=><tr key={i}>{row.map((z,j)=><td key={j}>{complex(z)}</td>)}</tr>)}
      </tbody></table>
      <div className="dm-metrics">
        <div>Raw length<strong>{fmt(fit.length)}</strong></div>
        <div>Purity<strong>{fmt(fit.state.purity)}</strong></div>
      </div>
      <p>{fit.correction>1e-12?"Outside the Bloch sphere. Radial projection moved the estimate by "+fmt(fit.correction)+".":
        "The measured vector lies inside or on the Bloch sphere."}</p>
      <small>Unweighted least squares gives each axis equal weight, even with different shot counts.</small>
    </div>
  </div>;
}
