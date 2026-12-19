import {useMemo,useState} from "react";
import {recordStudy} from "../kernel/studyHistory";
import {inspectQubitProcess,type ChannelStep,type QubitChannel} from "@math3d/core";

const fmt=(x:number)=>Math.abs(x)<1e-13?"0":Number(x.toPrecision(6)).toString();
export function ProcessStudy({channel,strength}:ChannelStep){
  const [expanded,expand]=useState(false);
  const [following,choose]=useState<QubitChannel|"none">("none");
  const [amount,adjust]=useState(.5);
  const [saved,save]=useState<object>();
  const study=useMemo(()=>{
    if(!expanded)return;
    try{return {value:inspectQubitProcess({channel,strength},
      following==="none"?undefined:{channel:following,strength:amount})};}
    catch(e){return {error:String(e)};}
  },[expanded,channel,strength,following,amount]);
  const data=study?.value;
  return <section className="dm-process" aria-label="Channel properties">
    <button type="button" aria-expanded={expanded} onClick={()=>expand(!expanded)}>Inspect channel</button>
    {expanded&&<>
      <p>First step · {channel} at {fmt(strength)}. A second step changes only this channel inspection.</p>
      <label>Second channel <select value={following} onChange={e=>choose(e.target.value as QubitChannel|"none")}>
        <option value="none">None</option><option value="dephasing">Dephasing</option>
        <option value="relaxation">Amplitude damping</option><option value="depolarization">Depolarization</option>
      </select></label>
      {following!=="none"&&<label>Second strength {fmt(amount)}
        <input aria-label="Second strength" type="range" min="0" max="1" step=".01" value={amount}
          onChange={e=>adjust(Number(e.target.value))}/></label>}
    </>}
    {study?.error&&<p role="alert">{study.error}</p>}
    {data&&<>
      <h4>Normalized Choi state</h4>
      <p>Apply this channel to the first half of a fixed Bell pair. The second half is the untouched reference.
        These checks describe the channel independently of your prepared state.</p>
      <div className="dm-metrics">
        <div>Choi rank above 10⁻¹²<strong>{data.choi.rank}</strong></div>
        <div>Reference error<strong>{fmt(data.choi.traceError)}</strong></div>
        <div>Unitality error<strong>{fmt(data.choi.unitalError)}</strong></div>
      </div>
      <p>Eigenvalues · {data.choi.state.spectrum.map(fmt).join(" · ")}</p>
      <small>Errors are the largest absolute matrix entries of each marginal minus I/2.
        A nonzero unitality error means a maximally mixed input changes.</small>
      <BlochMap transfer={data.transfer}/>
      <h4>How well does the channel preserve its input?</h4>
      <div className="dm-metrics">
        <div>Average fidelity to identity<strong>{fmt(data.average)}</strong></div>
        <div>Bell overlap<strong>{fmt(data.overlap)}</strong></div>
        <div>Six-probe mean<strong>{fmt(data.probesMean)}</strong></div>
      </div>
      <p>Agreement error between the Bell formula and six probes · {fmt(data.error)}</p>
      {data.orderDifference!==null&&<p>Largest trace distance after reversing the two steps · {fmt(data.orderDifference)}
        {" "}across six probes.</p>}
      <button type="button" onClick={()=>{
        recordStudy("Qubit process",{channel,strength,following,amount:following==="none"?null:amount},
          {choiSpectrum:data.choi.state.spectrum,transfer:data.transfer,average:data.average,
            orderDifference:data.orderDifference,error:data.error},"numerical-agreement");
        save(data);
      }}>Save process study</button>
      {saved===data&&<span role="status"> Saved to history</span>}
    </>}
  </section>;
}

const planes=[[0,2],[0,1],[1,2]];
const axes=["X","Y","Z"];
const labels=["+X","−X","+Y","−Y","+Z","−Z"];
function BlochMap({transfer}:{transfer:ReturnType<typeof inspectQubitProcess>["transfer"]}){
  const [plane,setPlane]=useState(0);
  const [probe,select]=useState(0);
  const [i,j]=planes[plane];
  const {matrix,offset,samples}=transfer;
  const point=samples[probe];
  // The supported channels have diagonal linear parts, so projected circles
  // become axis-aligned ellipses, including a line or point at full strength.
  const x=(u:number)=>116+86*u,y=(v:number)=>110-86*v;
  const rx=Math.abs(matrix[i][i]),ry=Math.abs(matrix[j][j]);
  const cx=x(offset[i]),cy=y(offset[j]);
  return <div className="dm-readouts">
    <div>
      <h4>Bloch projection</h4>
      <div className="dm-actions">{planes.map(([a,b],k)=><button type="button" key={k}
        aria-pressed={plane===k} onClick={()=>setPlane(k)}>{axes[a]}–{axes[b]}</button>)}</div>
      <svg viewBox="0 0 232 220" role="img" aria-label={"Bloch projection on "+axes[i]+axes[j]}
        style={{width:"100%",maxWidth:330,display:"block",margin:"auto"}}>
        <circle cx="116" cy="110" r="86" fill="none" stroke="currentColor" opacity=".45"/>
        <path d="M22 110H210M116 16V204" stroke="currentColor" opacity=".3"/>
        <g fill="currentColor" fontSize="12"><text x="213" y="114">{axes[i]}</text><text x="112" y="13">{axes[j]}</text></g>
        <ellipse cx={cx} cy={cy} rx={86*rx} ry={86*ry} fill="var(--arch-accent)" fillOpacity=".15" stroke="var(--arch-accent)" strokeWidth="2"/>
        {Math.min(rx,ry)<1e-12&&<line x1={cx-86*rx} y1={cy-86*ry} x2={cx+86*rx} y2={cy+86*ry} stroke="var(--arch-accent)" strokeWidth="2"/>}
        <circle cx={cx} cy={cy} r="3" fill="var(--arch-accent)"/>
        <circle cx={x(point[i])} cy={y(point[j])} r="5" fill="#d17c28" stroke="currentColor"/>
      </svg>
      <p>The outer circle is the input. The shaded region is the output. The orange point is the selected probe.</p>
    </div>
    <div>
      <h4>Six Pauli probes</h4>
      <div className="dm-actions">{labels.map((label,k)=><button type="button" key={label}
        aria-pressed={probe===k} onClick={()=>select(k)}>{label}</button>)}</div>
      <p>Output for {labels[probe]} · ({point.map(fmt).join(", ")})</p>
      <p>The map is r′ = M r + t. Each row gives one output coordinate.</p>
      <table aria-label="Bloch affine map">
        <thead><tr>{["Axis","X","Y","Z","Shift"].map(a=><th key={a}>{a}</th>)}</tr></thead>
        <tbody>{matrix.map((row,k)=><tr key={k}><th>{axes[k]}</th>
          {[...row,offset[k]].map((v,n)=><td key={n}>{fmt(v)}</td>)}</tr>)}</tbody>
      </table>
      <small>Maximum probe residual {fmt(transfer.error)}</small>
    </div>
  </div>;
}
