import {useMemo,useState} from "react";
import {bellExamples,chsh,noisyPair,optimalCHSH,pairEntanglement,pairMoments,runBellCommand,
  type BellSettings,type SpectralScalar} from "@math3d/core";
import {recordStudy} from "../kernel/studyHistory";

type Props={matrix:SpectralScalar[][];fitted?:boolean};
const fmt=(x:number)=>Math.abs(x)<1e-12?"0":Number(x.toPrecision(6)).toString();
const names=["A","A′","B","B′"];
const colors=["var(--arch-accent)","#d17c28"];
const rad=Math.PI/180;
function angles([x,y,z]:readonly number[]){
  return [Math.atan2(Math.hypot(x,y),z)/rad,Math.atan2(y,x)/rad];
}
function axis([theta,phi]:number[]){
  return [Math.sin(theta*rad)*Math.cos(phi*rad),Math.sin(theta*rad)*Math.sin(phi*rad),Math.cos(theta*rad)];
}

export function BellExplorer(props:Props){
  const [open,toggle]=useState<boolean>();
  const title=props.fitted?"Bell predictions from physical fit":"Bell inequality explorer";
  return <section className="dm-bell" aria-label={title}>
    <button type="button" aria-expanded={!!open} onClick={()=>toggle(!open)}>{title}</button>
    {open!==undefined&&<div hidden={!open}><Experiment {...props}/></div>}
  </section>;
}
function Experiment({matrix,fitted}:Props){
  const [noise,mix]=useState(0);
  const [manual,setAngles]=useState<number[][]>();
  const [saved,save]=useState<object>();
  const model=useMemo(()=>{
    try{
      const optimal=optimalCHSH(matrix),base=pairEntanglement(matrix);
      const points=Array.from({length:41},(_,i)=>i/40).concat(base.chshLimit,base.entanglementLimit).sort((a,b)=>a-b);
      return {optimal,base,curve:points.map(p=>[p,pairEntanglement(noisyPair(matrix,p)).concurrence])};
    }catch(error){return {error:String(error)};}
  },[matrix]);
  const data=useMemo(()=>{
    if(!model.optimal)return;
    try{
      const controls=manual??model.optimal.settings.map(angles);
      const settings:BellSettings=[axis(controls[0]),axis(controls[1]),axis(controls[2]),axis(controls[3])];
      const rho=noisyPair(matrix,noise);
      return {controls,settings,rho,score:chsh(rho,settings),state:pairEntanglement(rho),tensor:pairMoments(rho).tensor};
    }catch(error){return {error:String(error)};}
  },[matrix,noise,manual,model]);
  if(!data?.score||!model.base)return <p role="alert">{model.error??data?.error}</p>;
  const {score,state,controls,settings,tensor,rho}=data;
  function change(i:number,j:number,value:number){
    setAngles(controls.map((row,k)=>i===k?row.map((v,l)=>j===l?value:v):row));
  }
  return <>
    <p>{fitted?"Physical fit from joint counts. Optimizing on this fit gives a prediction, not independent evidence of a violation.":
      "Prepared two-qubit state before local channels. These are model predictions for spin measurements."}</p>
    <div className="dm-metrics" aria-live="polite">
      <div>Signed S<strong>{fmt(score.value)}</strong></div>
      <div>Optimal |S|<strong>{fmt(state.maximum)}</strong></div>
      <div>Concurrence<strong>{fmt(state.concurrence)}</strong></div>
      <div>Negativity<strong>{fmt(state.negativity)}</strong></div>
    </div>
    <p className="dm-pair-verdict" data-supported={score.violates}>
      <strong>{score.violates?"Predicted CHSH violation":state.maximum>2+1e-12?"Try optimal settings":
        state.entangled?"Entangled without CHSH violation":"Consistent with separability"}</strong>
      {" · "}Local bound |S| ≤ 2 · Quantum bound 2√2
    </p>
    <div className="dm-pair-grid">
      <div>
        <h4>Spin measurement axes</h4>
        <div className="dm-actions">
          <button type="button" aria-pressed={!manual} onClick={()=>setAngles(undefined)}>Optimal settings</button>
          <button type="button" onClick={()=>setAngles([[0,0],[90,0],[0,0],[90,0]])}>Parallel Z and X</button>
        </div>
        <div className="bell-pair">{[0,2].map(start=><div key={start}>
          <Sphere start={start} settings={settings}/>
          {[start,start+1].map(i=><div key={i}>
            <strong style={{borderLeft:"4px solid "+colors[i%2],paddingLeft:5}}>{names[i]}</strong>
            {["polar","azimuth"].map((label,j)=><label key={j}>
              {label} {fmt(controls[i][j])}°
              <input aria-label={names[i]+" "+label} type="range" min={j?-180:0} max={180} step="any"
                value={controls[i][j]} onChange={e=>change(i,j,Number(e.target.value))}/>
            </label>)}
          </div>)}
        </div>)}</div>
        <p>S = E(A,B) + E(A,B′) + E(A′,B) − E(A′,B′)</p>
        <div className="dm-pair-scroll"><table aria-label="Spin predictions">
          <thead><tr>{["Pair","E","++","+−","−+","−−"].map(h=><th key={h}>{h}</th>)}</tr></thead>
          <tbody>{score.terms.map((term,i)=><tr key={i}><th>{names[i>>1]}{names[2+i%2]}</th>
            {[term.correlation,...term.probabilities].map((x,j)=><td key={j}>{x.toFixed(3)}</td>)}</tr>)}</tbody>
        </table></div>
        <details><summary>Correlation tensor T · rows A, columns B</summary>
          {tensor.map((row,i)=><p key={i}>{"XYZ"[i]} · {row.map(fmt).join("  ")}</p>)}
        </details>
      </div>
      <div>
        <h4>White noise and entanglement</h4>
        <p>Mix the selected state with I/4. Move p to update both measurements and commands.</p>
        <Phase base={model.base} curve={model.curve} noise={noise} current={state}/>
        <label>Additional white noise p = {fmt(noise)}
          <input type="range" aria-label="Additional white noise" min="0" max="1" step="any" value={noise} onChange={e=>mix(Number(e.target.value))}/>
        </label>
        <p>Optimal violation {model.base.chshLimit?"below "+fmt(model.base.chshLimit):"absent"} · Entanglement {model.base.entanglementLimit?"below "+fmt(model.base.entanglementLimit):"absent"}</p>
        <div className="dm-actions">
          <button type="button" onClick={()=>mix(0)}>No extra noise</button>
          <button type="button" onClick={()=>mix(.5)}>50% noise</button>
          <button type="button" onClick={()=>mix(1)}>Fully mixed</button>
        </div>
        <CommandCell rho={rho} settings={settings}/>
        <button type="button" className="lab-run" onClick={()=>{
          recordStudy("Bell inequality",{source:fitted?"tomography fit":"prepared",matrix,noise,settings},{score,state,tensor});
          save(data);
        }}>Save Bell study</button>
        {saved===data&&<span role="status"> Saved to history</span>}
      </div>
    </div>
  </>;
}

function Sphere({settings,start}:{settings:BellSettings;start:number}){
  // Orthographic view with camera above the equator. Dash rear-facing directions.
  const project=([x,y,z]:readonly number[])=>[88+64*(.8*x+.6*y),88+64*(.36*x-.48*y-.8*z),.48*x-.64*y+.6*z];
  return <svg viewBox="0 0 176 176" role="img" aria-label={(start?"Bob":"Alice")+" Bloch sphere"}>
    <circle cx="88" cy="88" r="64" fill="var(--arch-node)" stroke="currentColor" strokeOpacity=".35"/>
    <g fill="none" stroke="currentColor" opacity=".27">
      <ellipse cx="88" cy="88" rx="64" ry="38.4"/>
      <ellipse cx="88" cy="88" rx="30" ry="64"/>
    </g>
    {[[1,0,0],[0,1,0],[0,0,1]].map((v,i)=>{
      const [x,y]=project(v);
      return <g key={i}><line x1={176-x} y1={176-y} x2={x} y2={y} stroke="currentColor" opacity=".25"/>
        <text x={x+3} y={y-3} fontSize="11" fill="currentColor">{"xyz"[i]}</text></g>;
    })}
    {[start,start+1].map((i,j)=>{
      const [x,y,z]=project(settings[i]);
      return <g key={i} fill={colors[j]}><title>{names[i]} · {settings[i].map(fmt).join(", ")}</title>
        <line x1="88" y1="88" x2={x} y2={y} stroke={colors[j]} strokeWidth="3" strokeDasharray={z<0?"4 3":undefined}/>
        <circle cx={x} cy={y} r={j?4:6}/>
        <text x={x+(j?-10:10)} y={y+(j?13:-7)} textAnchor="middle" fontWeight="bold" fontSize="13">{names[i]}</text>
      </g>;
    })}
  </svg>;
}

type State=ReturnType<typeof pairEntanglement>;
function Phase({base,curve,noise,current}:{base:State;curve:number[][];noise:number;current:State}){
  const x=(p:number)=>26+292*p,y=(v:number)=>152-124*v;
  const bound=1/Math.SQRT2;
  return <>
    <svg viewBox="0 0 340 184" role="img" aria-label="Optimal CHSH fraction and concurrence versus white noise">
      <rect x="26" y="28" width="292" height="124" fill="var(--arch-node)"/>
      <rect x="26" y="28" width={292*base.entanglementLimit} height="124" fill={colors[1]} opacity=".13"/>
      <rect x="26" y="28" width={292*base.chshLimit} height="124" fill={colors[0]} opacity=".2"/>
      <path d={"M26 "+y(bound)+"H318"} stroke="currentColor" strokeDasharray="3 4"/>
      <path d={"M26 "+y(base.maximum*bound/2)+"L318 152"} stroke={colors[0]} strokeWidth="2.5"/>
      <polyline points={curve.map(([p,c])=>x(p)+","+y(c)).join(" ")} fill="none" stroke={colors[1]} strokeWidth="2.5"/>
      <g fill="currentColor" fontSize="11">
        <text x="10" y="32">1</text><text x="10" y="155">0</text>
        <text x="26" y="172">0</text><text x="165" y="172">p</text><text x="309" y="172">1</text>
        <text x="245" y={y(bound)-5}>Local bound</text>
      </g>
      {[base.chshLimit,base.entanglementLimit].map((p,i)=>p>0&&<path key={i} d={"M"+x(p)+" 28V152"} stroke={colors[i]} strokeDasharray="3 3"/>)}
      <path d={"M"+x(noise)+" 20V152"} stroke="currentColor"/>
      {[current.maximum*bound/2,current.concurrence].map((v,i)=><circle key={i} cx={x(noise)} cy={y(v)} r="4" fill={colors[i]}/>)}
    </svg>
    <small><span style={{color:colors[0]}}>━</span> Optimal |S| / (2√2) · <span style={{color:colors[1]}}>━</span> Concurrence.
      Vertical dashes mark the thresholds. Axes pointing away on the spheres use dashed lines.</small>
  </>;
}

function printValue(value:unknown):string{
  if(Array.isArray(value))return "{"+value.map(printValue).join(", ")+"}";
  if(value&&typeof value==="object"&&"complex" in value&&Array.isArray(value.complex)){
    const [re,im]=value.complex;
    return printValue(re)+(im<0?" - ":" + ")+printValue(Math.abs(im))+" I";
  }
  return String(value);
}

function CommandCell({rho,settings}:{rho:SpectralScalar[][];settings:BellSettings}){
  const [source,edit]=useState<string>(bellExamples[0]);
  const [last,store]=useState<{rho:typeof rho;source:string;value?:string;error?:string}>();
  function run(){
    try{
      const result=runBellCommand(source,rho,settings);
      store({rho,source,value:printValue(result)});
      recordStudy("Bell command",{profile:"Bell numeric v1",source,rho,settings},result);
    }catch(error){store({rho,source,error:String(error)});}
  }
  return <div className="bell-cell">
    <h4>Math3D Language · Native</h4>
    <p>Wolfram syntax · machine precision. M3D commands are extensions. Use rho for the current matrix, t for its tensor and a, ap, b, bp for the unit axes.</p>
    <details><summary>Supported operations</summary>
      <p>Tr, Dot, KroneckerProduct, PauliMatrix, IdentityMatrix, Transpose, ConjugateTranspose, Eigenvalues (Hermitian),
        Total, Norm, Normalize, Sqrt, Sin, Cos and Pi. Use real lists, square matrices and scalar arithmetic.
        Complex results display I. No assignments or external execution.</p>
    </details>
    <label>Insert example <select value="" onChange={e=>edit(e.target.value)}>
      <option value="" disabled>Choose expression</option>
      {bellExamples.map((s,i)=><option key={i} value={s}>{s}</option>)}
    </select></label>
    <textarea aria-label="Bell command" spellCheck={false} rows={3} maxLength={1024} value={source} onChange={e=>edit(e.target.value)}/>
    <button type="button" onClick={run}>Run native command</button>
    {last?.rho===rho&&last.source===source&&(last.error?<p role="alert">{last.error}</p>:
      <output aria-label="Command result">{last.value}</output>)}
  </div>;
}
