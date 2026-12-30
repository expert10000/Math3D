import { fieldJourney } from "./FieldWorkspaceTools";
import { useState } from "react";
import { FIELD_REGION, fieldExplorerWorkflow, reviseVectorField3DWorkspace, defaultVectorField3DWorkspace,
  transectPoint, type AnalysisResultEnvelope, type FieldRegionRecipe, type Math3DProject,
  type VectorField3DDocument } from "@math3d/core";

export type FieldBrush = {resultId:string; interval:readonly [number,number]};
export type BrushProps = {brush:FieldBrush|null; onBrush:(brush:FieldBrush)=>void};
export const regionRecipe=(r:AnalysisResultEnvelope)=>r.provenance.operation.parameters.recipe as unknown as FieldRegionRecipe;

export function brushLine(result:AnalysisResultEnvelope, brush?:FieldBrush|null):FieldRegionRecipe["line"] {
  const line=regionRecipe(result).line;
  const [lo,hi]=brush?.resultId===result.resultId ? brush.interval : [0,1];
  return [transectPoint(line,lo),transectPoint(line,hi)];
}

export function returnToRegion(project:Math3DProject,source:VectorField3DDocument,r:AnalysisResultEnvelope,
  mode:Parameters<typeof fieldJourney>[0]="native") {
  if (r.provenance.operation.type!==FIELD_REGION) return source;
  const recipe=regionRecipe(r), region=recipe.region;
  const view=source.workspace??defaultVectorField3DWorkspace(source.source);
  const pin=r.provenance.operation.parameters.secondSource as {documentId:string;revision:number;structuralHash:string};
  const b=project.workspace.entries.find(e=>e.expected.id===pin.documentId);
  const origin=r.provenance.source;
  if (!b || source.identity.id!==origin.documentId || source.identity.revision!==origin.revision ||
    source.identity.structuralHash!==origin.structuralHash || b.expected.revision!==pin.revision ||
    b.expected.structuralHash!==pin.structuralHash) return source;
  const entry=fieldJourney(mode,view);
  const coordinates:[number,number,number]=[...view.sliceCoordinates];
  coordinates[region.normalAxis]=region.fixedCoordinate;
  return reviseVectorField3DWorkspace(source,{...view,layout:entry.layout,selectedLayer:(["yz","xz","xy"] as const)[region.normalAxis],
    sliceCoordinates:coordinates,clipBounds:recipe.clip,overlayRegion:region,
    explorer:{...fieldExplorerWorkflow(source),inspectorSection:"analyze",comparisonSource:b.expected,comparisonVisible:true,
      differenceView:{...view.explorer?.differenceView,visible:true,channel:recipe.channel,
        alignment:recipe.alignment,analysis:recipe.policy}}});
}

export function FieldTransectBrush({result,brush,onBrush}:BrushProps & {result:AnalysisResultEnvelope}) {
  const profile=result.summary.profile as unknown as {axis:{unit:string;max:number};rows:{x:number;y:number|null}[]};
  const [start,end]=brush?.resultId===result.resultId ? brush.interval : [0,1];
  const [anchor,setAnchor]=useState<number|null>(null);
  const max=Math.max(...profile.rows.map(p=>p.y??0))||1;
  const update=(a:number,b:number)=>onBrush({resultId:result.resultId,interval:[Math.min(a,b),Math.max(a,b)]});
  const position=(e:React.PointerEvent<SVGSVGElement>)=>{
    const rect=e.currentTarget.getBoundingClientRect();
    return Math.max(0,Math.min(1,(e.clientX-rect.left)/rect.width));
  };
  return <fieldset><legend>Linked transect · distance ({profile.axis.unit})</legend>
    <svg aria-label="Brush physical interval" viewBox="0 0 300 72" preserveAspectRatio="none"
      style={{width:"100%",height:84,touchAction:"none",cursor:"crosshair"}}
      onPointerDown={e=>{ e.currentTarget.setPointerCapture(e.pointerId); setAnchor(position(e)); }}
      onPointerMove={e=>{ if(anchor!==null) update(anchor,position(e)); }}
      onPointerUp={e=>{ if(anchor!==null) update(anchor,position(e)); setAnchor(null); }}
      onPointerCancel={()=>setAnchor(null)}>
      <rect x={300*start} width={300*(end-start)} height={72} fill="#0ea5e9" opacity={.24}/>
      <path d={profile.rows.map((p,i)=>p.y===null?"":(i && profile.rows[i-1]?.y!=null?"L":"M")+
        (300*p.x/profile.axis.max)+" "+(68-64*p.y/max)).join(" ")} fill="none" stroke="#0ea5e9" strokeWidth={2}/>
    </svg>
    {([start,end] as const).map((t,i)=><label key={i}>{i?"End":"Start"} distance {(t*profile.axis.max).toPrecision(5)}
      <input type="range" min={0} max={1} step={.001} value={t} aria-label={i?"End distance":"Start distance"}
        onChange={e=>i?update(start,Math.max(start,e.target.valueAsNumber)):update(Math.min(end,e.target.valueAsNumber),end)}/>
    </label>)}
    <output>{brushLine(result,brush).map(p=>p.map(x=>+x.toPrecision(5)).join(", ")).join(" → ")}</output>
  </fieldset>;
}
