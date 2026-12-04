export const REPORT_OBJECT_VIEWS=["isometric","front","right","top"] as const;
export type ReportObjectView=typeof REPORT_OBJECT_VIEWS[number];
export const REPORT_VIEW_LABELS:Record<ReportObjectView,string>={isometric:"Isometric",front:"Front · +Z",right:"Right · +X",top:"Top · +Y"};
export const REPORT_FIGURE_LIMIT=24;
export type GeometryReportFigure={id:string;sourceId:string|null;sourceLabel:string;sourceRevision:number|null;
  fingerprint:string|null;view:ReportObjectView|"viewer";createdAt:string;dataUrl:string;width:number;height:number;
  sourceRevisions:Record<string,number|null>;caption:string};
export function normalizeReportFigures(value:unknown):GeometryReportFigure[]{
  if(!Array.isArray(value))return[];
  const result:GeometryReportFigure[]=[],seen=new Set<string>();let bytes=0;
  for(const entry of value){
    if(!entry||typeof entry!=="object")continue;
    const f=entry as GeometryReportFigure;
    if(typeof f.id!=="string"||f.id.length>700||seen.has(f.id)||typeof f.dataUrl!=="string"||!/^data:image\/(?:jpeg|png);base64,[A-Za-z0-9+/=]+$/.test(f.dataUrl)
      ||f.dataUrl.length>128*1024||typeof f.sourceLabel!=="string"||typeof f.caption!=="string"||typeof f.createdAt!=="string"
      ||![...REPORT_OBJECT_VIEWS,"viewer"].includes(f.view)||!Number.isFinite(f.width)||!Number.isFinite(f.height)||f.width<32||f.height<32||f.width>2048||f.height>2048
      ||f.sourceId!==null&&typeof f.sourceId!=="string"||f.sourceRevision!==null&&(!Number.isSafeInteger(f.sourceRevision)||f.sourceRevision<0))continue;
    if(bytes+f.dataUrl.length>2*1024*1024||result.length>=REPORT_FIGURE_LIMIT)break;
    const sourceRevisions:Record<string,number|null>={};
    for(const [id,revision]of Object.entries(f.sourceRevisions??{}))if(!["__proto__","constructor","prototype"].includes(id)&&(revision===null||Number.isSafeInteger(revision)&&revision>=0))sourceRevisions[id]=revision;
    result.push({...f,sourceLabel:f.sourceLabel.slice(0,200),caption:f.caption.slice(0,600),fingerprint:typeof f.fingerprint==="string"?f.fingerprint:null,sourceRevisions});
    seen.add(f.id);bytes+=f.dataUrl.length;
  }
  return result;
}
export const reportFiguresForSnapshot=(figures:readonly GeometryReportFigure[],preview:readonly GeometryReportFigure[])=>normalizeReportFigures([...figures,...preview]);
export function addReportFigure(figures:readonly GeometryReportFigure[],figure:GeometryReportFigure){
  if(figures.some(existing=>existing.id===figure.id))return{figures:[...figures],error:""};
  if(!normalizeReportFigures([figure]).length)return{figures:[...figures],error:"The captured image is unavailable or exceeds the figure size budget."};
  if(figures.length>=REPORT_FIGURE_LIMIT||figures.reduce((sum,item)=>sum+item.dataUrl.length,0)+figure.dataUrl.length>2*1024*1024)
    return{figures:[...figures],error:"Figure budget full. Remove a recorded figure before adding another view."};
  return{figures:[figure,...figures],error:""};
}
export function reportFigureFreshness(figure:GeometryReportFigure,sources:readonly{id:string;revision:number|null}[],currentFingerprint?:string):"recorded"|"stale"|"missing"{
  const revisions=new Map(sources.map(source=>[source.id,source.revision]));
  const entries=Object.entries(figure.sourceRevisions);
  if(entries.some(([id])=>!revisions.has(id)))return"missing";
  if(figure.fingerprint&&currentFingerprint&&figure.fingerprint!==currentFingerprint)return"stale";
  return entries.some(([id,revision])=>revisions.get(id)!==revision)?"stale":"recorded";
}
