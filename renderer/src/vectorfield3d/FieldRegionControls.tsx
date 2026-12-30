import { useMemo, useState } from "react";
import { FIELD_REGION, createFieldRegionStudy, compareFieldRegions, projectVectorField3DComparisonStatus,
  vectorField3DComparisonTransferKey, type FieldRegionRecipe, type VectorField3DDocument,
  type Math3DProject, type VectorField3DComparisonTransfers, type AnalysisResultEnvelope } from "@math3d/core";
import { FieldTransectBrush, regionRecipe, type BrushProps } from "./FieldTransect";

export type StudyActions = {
  onRestoreStudy?:(a:VectorField3DDocument)=>void;
  onSaveStudy?:(r:AnalysisResultEnvelope,t:VectorField3DComparisonTransfers)=>void;
  onGraphStudy?:(r:AnalysisResultEnvelope)=>void;
  linkedBrush?:BrushProps;
};

export function FieldRegionControls({a,b,project,recipe,transfers,onSaveStudy,onGraphStudy,linkedBrush,setLine}:
  StudyActions & {a:VectorField3DDocument;b:VectorField3DDocument;project:Math3DProject;recipe:FieldRegionRecipe;
    transfers:VectorField3DComparisonTransfers;setLine:(line:FieldRegionRecipe["line"])=>void}) {
  const [message,setMessage]=useState("");
  const [comparison,setComparison]=useState("");
  const preview=useMemo(()=>{
    try {return {result:createFieldRegionStudy(a,b,recipe,transfers)};}
    catch(e){return {error:String(e)};}
  },[a.identity.structuralHash,b.identity.structuralHash,JSON.stringify(recipe),transfers.a,transfers.b]);
  const result=preview.result;
  const checked=project.workspace.results.filter(r=>r.provenance.operation.type===FIELD_REGION &&
    r.provenance.source.documentId===a.identity.id &&
    (r.provenance.operation.parameters.secondSource as {documentId:string})?.documentId===b.identity.id &&
    r.provenance.source.structuralHash===a.identity.structuralHash && r.provenance.source.revision===a.identity.revision &&
    projectVectorField3DComparisonStatus(project,r,source=>{
      const transfer=source.identity.id===a.identity.id?transfers.a:transfers.b;
      return transfer?vectorField3DComparisonTransferKey(transfer):null;
    }).status==="current");
  const saved=checked.find(r=>r.resultId===result?.resultId);
  const other=checked.find(r=>r.resultId===comparison);
  const s=result?.summary, area=s?.area as {area:number;requested:number;weightedMean:number;integral:number;aboveArea:number}|undefined;
  const sensitivity=s?.uncertainty as {rms:number;exceed:number}[]|null;
  const axes=a.source.axes.filter((_,i)=>i!==recipe.region.normalAxis);
  return <fieldset data-testid="fex-region-study"><legend>Region evidence and transect</legend>
    <div className="fex-maps">
      {recipe.line.map((p,i)=>p.map((x,j)=><label key={2*i+j}>{i?"End":"Start"} {axes[j]!.label} ({axes[j]!.unit})
        <input style={{width:90}} type="number" step="any" value={x} onChange={e=>{
          const line=recipe.line.map(v=>[...v]) as [[number,number],[number,number]];
          if(Number.isFinite(e.target.valueAsNumber)){line[i]![j]=e.target.valueAsNumber;setLine(line);}
        }}/></label>))}
      <button type="button" onClick={()=>setLine([recipe.line[1],recipe.line[0]])}>Reverse transect</button>
    </div>
    <p>16 physical samples along the line. Bundled profiles use trilinear interpolation. Gaps remain unplotted.</p>
    {preview.error && <p role="alert">{preview.error}</p>}
    {area && s && <p>Control-volume area {area.area.toPrecision(6)} of {area.requested.toPrecision(6)} {String(s.areaUnit)}
      {" · "}above {area.aboveArea.toPrecision(6)} · weighted mean {area.weightedMean.toPrecision(6)} {String(s.unit)}
      {" · "}integral {area.integral.toPrecision(6)} {String(s.unit)}·{String(s.areaUnit)}</p>}
    {recipe.alignment==="overlap" && s && <p>Estimated interpolation sensitivity · {sensitivity ?
      "RMS "+sensitivity.map(v=>v.rms.toPrecision(5)).join(" to ")+" "+s.unit+
      " · above "+sensitivity.map(v=>v.exceed).join(" to ") : "unavailable"}.
      Based on coarse versus fine B stencils. This estimate excludes model and measurement error.</p>}
    <button type="button" disabled={!onSaveStudy || !result || !!saved} onClick={()=>{
      try {onSaveStudy!(result!,transfers);setMessage("");} catch(e){setMessage(String(e));}
    }}>{saved?"Region saved":"Save region study"}</button>
    {message && <p role="alert">{message}</p>}
    {saved && <><p>Save the Project to retain this result. Create a verified Workbook from Project results.</p>
      {linkedBrush && <FieldTransectBrush result={saved} {...linkedBrush}/>}
      <button type="button" disabled={!onGraphStudy} onClick={()=>onGraphStudy?.(saved)}>Open transect in Graphs</button></>}
    <label>Compare with saved region <select value={comparison} onChange={e=>setComparison(e.target.value)}>
      <option value="">Select a verified result</option>
      {checked.map(r=><option key={r.resultId} value={r.resultId}>{JSON.stringify(regionRecipe(r).region.bounds)} · {r.resultId.slice(-8)}</option>)}
    </select></label>
    {other && result && <p role="status">{(()=>{
      try{return "Weighted mean difference (preview − saved) "+compareFieldRegions(result,other).toPrecision(6)+" "+s!.unit;}
      catch(e){return String(e);}
    })()}</p>}
  </fieldset>;
}
