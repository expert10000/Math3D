import { it, expect, vi } from "vitest";
import { applyGraph2DAuthoring, createEmptyGraph2DDocument, createGraph2DDocument, computeGraphReport, graphReportSingularityEvents,
  graph2DSingularityLoopChoices, prepareGraphReportSingularityLoop, graphReportCsv, graphReportPublicationHtml, parseProjectGraphReport,
  createMath3DProject, createGraph2DWorkspaceProject, upsertMath3DProjectGraphReport, parseMath3DProject, serializeMath3DProject,
  captureProjectResources, exportProjectPackage, parseProjectPackage, inspectGraphReportSingularity,
  analyzeGraph2DParametricSingularities, type GraphReportSettings, type GraphReportResult } from "@math3d/core";
import { singularityFixtures } from "./parametricSingularityFixtures";
const settings: GraphReportSettings={min:-2,max:2,tolerance:1e-6,maxEvaluations:12000,fixedX:0,secondObjectId:"",parameter:"",parameterMin:-1,parameterMax:1,samples:3,closureTolerance:1e-8};
function scene(xExpression:string,yExpression:string,min=-2,max=2) {
  return createGraph2DDocument({...applyGraph2DAuthoring(createEmptyGraph2DDocument("qualify-singularity"),{type:"create-parametric",draft:{label:"Curve",xExpression,yExpression,domain:{min,max,includeMin:true,includeMax:true},style:{color:"#2563eb",lineWidth:2,lineStyle:"solid",visible:true}}}),stableKey:"qualify-singularity"});
}
it("runs the actual shared report worker handler for scan and linked loop, rejects tampered source link", async()=>{
 const document=scene("t^2-1","t*(t^2-1)"),objectId=document.source.objects[0]!.id;
 const messages:{result?:GraphReportResult;error?:string}[]=[];
 const worker={postMessage:(m:{result?:GraphReportResult;error?:string})=>messages.push(JSON.parse(JSON.stringify(m))),onmessage:(_e:{data:unknown})=>{}};
 vi.stubGlobal("self",worker);
 try {
   await import("./graphReportWorker");
   worker.onmessage({data:{document:JSON.parse(JSON.stringify(document)),objectId,operation:"parametric-singularities",settings}});
   const parent=messages.at(-1)?.result!;expect(parent.operation).toBe("parametric-singularities");
   const event=graphReportSingularityEvents(document,parent).find(e=>e.kind==="transverse")!,choice=graph2DSingularityLoopChoices(event)[0]!;
   const linked=prepareGraphReportSingularityLoop(document,parent,event.id,choice,settings);
   worker.onmessage({data:{document,objectId,operation:"parametric-singularity-loop",settings:linked}});
   const result=messages.at(-1)?.result!;expect(result.status).toBe("complete");expect(result.rows[0]![2]).toBeCloseTo(8/15);
   worker.onmessage({data:{document,objectId,operation:"parametric-singularity-loop",settings:{...linked,min:linked.min+.1}}});
   expect(messages.at(-1)?.error).toMatch(/pair/);
 } finally {vi.unstubAllGlobals();}
});
it("round-trips full native and linked evidence through a Project and its portable package, CSV and HTML",()=>{
 const doc=scene("t^2-1","t*(t^2-1)^2"),id=doc.source.objects[0]!.id,parent=computeGraphReport(doc,id,"parametric-singularities",settings);
 const event=graphReportSingularityEvents(doc,parent).find(e=>e.kind==="tangential-touch")!,linked=prepareGraphReportSingularityLoop(doc,parent,event.id,graph2DSingularityLoopChoices(event)[0]!,settings);
 const measurement=computeGraphReport(doc,id,"parametric-singularity-loop",linked);
 const report=parseProjectGraphReport({format:"math3d.graph-report.v1",id:"ps12",name:"PS12 linked traversal",createdAt:1,source:doc.identity,settings:linked,
   plan:{scope:"selected",objectIds:[id],operations:["parametric-singularity-loop"]},results:[parent,measurement],figure:null,units:{x:"",y:""},layout:{title:"PS12",annotation:"",orientation:"landscape",resultIds:[parent.id,measurement.id]},
   recipe:{id:"ps12-recipe",revision:1,parentId:null,sourceDocument:doc,changes:["Linked source evidence"]}});
 const saved=upsertMath3DProjectGraphReport(createMath3DProject(createGraph2DWorkspaceProject(doc),{stableKey:"ps12",title:"PS12"}),report);
 const reopened=parseMath3DProject(serializeMath3DProject(saved));
 const imported=parseProjectPackage(exportProjectPackage(reopened,captureProjectResources(reopened,()=>null,true))).project;
 expect(imported.graphReports?.[0]).toEqual(report);
 const restored=imported.graphReports![0]!,original=restored.recipe!.sourceDocument;
 expect(inspectGraphReportSingularity(original,restored.results[0]!,event.id,1)?.parameter).toBeCloseTo(1);
 const csv=graphReportCsv(restored.results);for(const token of ["tangential-touch","parent event and scan link",event.id,"measurement provenance","traversalLength","event evidence"]) expect(csv).toContain(token);
 const html=graphReportPublicationHtml(restored);for(const token of [event.id,"Signed area","Traversal length","not geometric union area","tangential-touch"]) expect(html).toContain(token);
 const old=JSON.parse(JSON.stringify(measurement));old.publication.publication.provenance.operation.algorithmVersion="0";
 expect(graphReportCsv([old])).toContain("recorded; rerun required");
});
it("runs every analytical fixture under the published budget and validates defensive classifications",()=>{
 for(const f of singularityFixtures){
   const document=scene(f.x,f.y,f.bounds[0],f.bounds[1]),objectId=document.source.objects[0]!.id;
   const r=analyzeGraph2DParametricSingularities({document,objectId,interval:{min:f.bounds[0],max:f.bounds[1]},tolerance:1e-6,maxEvaluations:12000});
   expect(r.coverage.rawEvaluations).toBeLessThanOrEqual(12000);
   expect(r.coverage.certifiedComplete).toBe(false);
   const supported=r.events.filter(e=>e.evidence==="numerically-supported");
   if(["F13","F15","F18","F19","F20"].includes(f.id)) expect(supported.filter(e=>["transverse","tangential-touch","tangential-cross","ordinary-cusp","higher-cusp"].includes(e.kind)),f.id).toEqual([]);
   if(f.id==="F09") expect(supported.some(e=>e.kind.includes("cusp"))).toBe(false);
   if(f.id==="F22") expect(supported.some(e=>e.kind.includes("cusp"))).toBe(false);
 }
});
it("never spends beyond limits under dense oscillations, near misses, and alternate screen policies",()=>{
 const doc=scene("cos(35*t)","sin(35*t)",0,2*Math.PI),id=doc.source.objects[0]!.id;
 for(const maxEvaluations of [32,40,96,512,12000]){
   const args={objectId:id,interval:{min:0,max:2*Math.PI},tolerance:1e-7,maxEvaluations};
   const a=analyzeGraph2DParametricSingularities({document:doc,...args});
   const v={...doc,display:{...doc.display,viewport:{xMin:1,xMax:100,yMin:1,yMax:100,aspect:"free" as const,xScale:"log10" as const,yScale:"log10" as const}}};
   const b=analyzeGraph2DParametricSingularities({document:v,...args});
   expect(a.coverage.rawEvaluations).toBeLessThanOrEqual(maxEvaluations);expect(a.events.length).toBeLessThanOrEqual(32);expect(b.resultId).toBe(a.resultId);expect(b.events).toEqual(a.events);
 }
});
