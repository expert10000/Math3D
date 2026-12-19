import {useMemo,useState} from "react";
import {inspectQubitProcess,type ChannelStep} from "@math3d/core";

const fmt=(x:number)=>Math.abs(x)<1e-13?"0":Number(x.toPrecision(6)).toString();
export function ProcessStudy({channel,strength}:ChannelStep){
  const [expanded,expand]=useState(false);
  const study=useMemo(()=>{
    if(!expanded)return;
    try{return {value:inspectQubitProcess({channel,strength})};}
    catch(e){return {error:String(e)};}
  },[expanded,channel,strength]);
  const data=study?.value;
  return <section className="dm-process" aria-label="Channel properties">
    <button type="button" aria-expanded={expanded} onClick={()=>expand(!expanded)}>Inspect channel</button>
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
    </>}
  </section>;
}
