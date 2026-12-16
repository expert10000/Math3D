import React,{useEffect,useRef,useState} from "react";
import { ARCHITECTURE_DOMAIN_LABELS, SCIENTIFIC_MODULES } from "@math3d/core";
import { discoverScientificBackendReport } from "../features/computeCenter/scientificJobTelemetry";
import { MATRIX_PROVIDERS, buildArchitectureBackendMatrix, matrixReceiptFresh, architectureMatrixBackendProvider,
  type MatrixFilter,type MatrixDiscoveryReceipt,type MatrixCell } from "./architectureBackendMatrixModel";
const defaultFilter:MatrixFilter={environment:"all",module:"all",method:"all",query:""};
const declarationLabels:Record<MatrixCell["declaration"],string>={
  registered:"Declared", "outside-platform":"Outside selected platform","local-source":"Local source","not-catalogued":"Not catalogued",
};
const observationLabels:Record<MatrixCell["observation"],string>={
  unknown:"Not observed",advertised:"Advertised by broker","not-advertised":"Not advertised by observed routes",
  "observed-unavailable":"Observed routes unavailable",stale:"Stale receipt","other-platform":"Other platform receipt",
};
function Cell({cell}:{cell:MatrixCell}){
  return <td className="architecture-matrix-cell" data-declaration={cell.declaration} data-observation={cell.observation}>
    <strong>{declarationLabels[cell.declaration]}</strong>
    <small>{cell.observation==="advertised"?`${cell.advertisedOperationIds.length} operation(s) advertised`:observationLabels[cell.observation]}</small>
    {(cell.declaredOperationIds.length>0||cell.routes.length>0)&&<details><summary>Details</summary>
      {cell.declaredOperationIds.length>0&&<><small>Declared operation IDs</small><ul>{cell.declaredOperationIds.map(id=><li key={id}><code>{id}</code></li>)}</ul></>}
      {cell.routes.map(route=>{
        const advertised=route.operations.filter(op=>cell.advertisedOperationIds.includes(op.operationType));
        return <div key={route.backendId}><strong>{route.backendId}</strong>
          <small>{route.backendVersion} · {route.transport} · {route.availability}</small>
          {advertised.map(op=><div key={op.operationType}><code>{op.operationType}</code>
            <small>Input ≤ {op.maxInputBytes} B · Output ≤ {op.maxOutputBytes} B · Memory ≤ {op.maxMemoryBytes} B · Work ≤ {op.maxWorkUnits}</small>
            <small>Cancellation: {route.supportsCancellation?"declared":"not declared"} · Retry: {op.retrySafety}</small></div>)}
        </div>;
      })}
    </details>}
  </td>;
}
export function ArchitectureBackendMatrix({onNavigateCapability}:{onNavigateCapability:(id:string)=>void}){
  const [filter,setFilter]=useState<MatrixFilter>(defaultFilter);
  const [receipt,setReceipt]=useState<MatrixDiscoveryReceipt|null>(null);
  const [now,setNow]=useState(()=>Date.now());
  const [checking,setChecking]=useState(false);
  const [error,setError]=useState(false);
  const [page,setPage]=useState(0);
  const mounted=useRef(false);
  const busy=useRef(false);
  useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;};},[]);
  useEffect(()=>{
    if(!receipt)return;const timer=window.setInterval(()=>setNow(Date.now()),5000);
    return()=>window.clearInterval(timer);
  },[receipt]);
  const change=(next:Partial<MatrixFilter>)=>{setFilter(previous=>({...previous,...next}));setPage(0);};
  const discover=async()=>{
    if(busy.current)return;busy.current=true;setChecking(true);setError(false);setReceipt(null);
    const checkedEnvironment=window.appRuntime?"desktop":"browser";
    try{
      const report=await discoverScientificBackendReport();
      if(mounted.current){const checkedAt=Date.now();setReceipt({...report,checkedAt,environment:checkedEnvironment});setNow(checkedAt);}
    }catch{if(mounted.current)setError(true);}
    finally{busy.current=false;if(mounted.current)setChecking(false);}
  };
  const rows=buildArchitectureBackendMatrix(filter,receipt,now);
  const pageSize=20,pages=Math.max(1,Math.ceil(rows.length/pageSize)),currentPage=Math.min(page,pages-1);
  const unknownRoutes=receipt?.backends.filter(route=>!architectureMatrixBackendProvider(route.backendId)).length??0;
  return <section className="architecture-backend-matrix" data-testid="architecture-backend-matrix" aria-label="Backend capability comparison matrix">
    <h3>Backend capability matrix</h3>
    <p>Static declarations and live broker observations are separate. No runtime is started or probed by opening this view.</p>
    <div className="architecture-matrix-toolbar">
      <label>Search<input placeholder="Search capabilities or IDs" value={filter.query} onChange={e=>change({query:e.target.value})}/></label>
      <label>Domain<select value={filter.module} onChange={e=>change({module:e.target.value as MatrixFilter["module"]})}><option value="all">All domains</option>
        {SCIENTIFIC_MODULES.map(module=><option key={module} value={module}>{ARCHITECTURE_DOMAIN_LABELS[module]}</option>)}</select></label>
      <label>Declared platform<select value={filter.environment} onChange={e=>change({environment:e.target.value as MatrixFilter["environment"]})}>
        {["all","browser","desktop","server","mobile"].map(value=><option key={value} value={value}>{value==="all"?"All platforms":value}</option>)}</select></label>
      <label>Method<select value={filter.method} onChange={e=>change({method:e.target.value as MatrixFilter["method"]})}>
        {["all","exact","symbolic","analytic","numerical","algorithmic","source"].map(value=><option key={value} value={value}>{value==="all"?"All methods":value==="source"?"Local source declarations":value}</option>)}</select></label>
      <button type="button" disabled={checking} onClick={()=>void discover()} data-testid="architecture-probe-backends">{checking?"Discovering…":"Discover registered broker routes"}</button>
    </div>
    <div role="status" data-testid="architecture-matrix-receipt">
      {checking?"Checking registered discoverers; no calculation is submitted.":error?"Discovery failed; availability is unknown.":
        receipt?`Observed ${receipt.backends.length} route(s) on ${receipt.environment} · ${matrixReceiptFresh(receipt,now)?"Current":"Stale"} · checked ${new Date(receipt.checkedAt).toLocaleTimeString()} · ${receipt.failures.length} discovery issue(s) · ${unknownRoutes} unmapped route(s)`:
          "No discovery receipt. Live availability is unknown."}
    </div>
    <p>Wolfram licensing/readiness and providers without mapped receipts are not inferred. Advertised operation does not mean a mathematical job passed.</p>
    <div className="architecture-matrix-scroll"><table>
      <thead><tr><th scope="col">Capability</th>{MATRIX_PROVIDERS.map(p=><th key={p.id} scope="col">{p.title}</th>)}</tr></thead>
      <tbody>{rows.slice(currentPage*pageSize,(currentPage+1)*pageSize).map(row=><tr key={row.capability.id}
        data-testid={`architecture-matrix-${row.capability.id}`}>
        <th scope="row"><button type="button" onClick={()=>onNavigateCapability(row.capability.id)}>{row.capability.title}</button><small>{row.capability.id}</small></th>
        {row.cells.map(cell=><Cell key={cell.provider} cell={cell}/>)}
      </tr>)}</tbody>
    </table></div>
    {!rows.length&&<p>No capabilities match these filters.</p>}
    <div className="architecture-nav-actions">
      <button type="button" disabled={currentPage===0} onClick={()=>setPage(currentPage-1)}>Previous</button>
      <span>{rows.length} capabilities · page {currentPage+1} of {pages}</span>
      <button type="button" disabled={currentPage+1>=pages} onClick={()=>setPage(currentPage+1)}>Next</button>
    </div>
  </section>;
}
