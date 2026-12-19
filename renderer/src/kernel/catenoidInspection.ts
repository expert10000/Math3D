import {canonicalJsonStringify} from "@math3d/core";
import {WORKBOOK_STAGE_ORDER,type Workbook} from "@math3d/workbook";
import type {pairedCatenoidErrors} from "./catenoidErrors";

export type CatenoidReport=ReturnType<typeof pairedCatenoidErrors>;
export function inspectCatenoid(r:CatenoidReport,index:number){
  const row=r.rows[index];
  if(!Number.isSafeInteger(index)||!row||row.locator.index!==index||row.sample?.index!==index)
    throw Error("No matching Catenoid vertex.");
  const {locator:l,reference,sample,errors,reason}=row;
  const locator={source:r.study.hash,mesh:r.mesh,index,ring:l.ring,column:l.column,u:l.u,v:l.storedV};
  const text=["Vertex "+index+" · ring "+l.ring+" · column "+l.column,
    "u = "+l.u+" rad · v = "+l.storedV+" "+r.study.unit,
    ...(["K","H"] as const).map(f=>f+" ("+r.study.units[f]+") · reference "+reference[f]+
      (errors?" · estimate "+sample[f]+" · signed error "+errors[f]:" · excluded")),
    reason==="boundary"?"Open boundary ring · incomplete vertex neighborhood, excluded from interior metrics.":reason??""].join("\n");
  return {locator,text};
}

export function catenoidWorkbook(r:CatenoidReport,index:number):Workbook{
  const {text,locator}=inspectCatenoid(r,index);
  const book:Workbook={id:"catenoid-"+r.mesh+"-"+index,title:"Catenoid · vertex "+index,
    updatedAt:Date.now(),stages:WORKBOOK_STAGE_ORDER.map(stage=>({...stage,blocks:[]}))};
  book.stages[0].blocks.push({id:"chart",type:"text",title:"Chart and units",text:canonicalJsonStringify(r.study)});
  book.stages[1].blocks.push({id:"locator",type:"text",title:"Mesh locator",text:canonicalJsonStringify(locator)});
  book.stages[2].blocks.push({id:"sample",type:"text",title:"Paired curvature",text});
  book.stages[3].blocks.push({id:"metrics",type:"text",title:"Interior residuals · "+r.status,text:canonicalJsonStringify({K:r.K,H:r.H})});
  return book;
}
