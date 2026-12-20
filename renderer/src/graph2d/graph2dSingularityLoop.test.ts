import { expect, it } from "vitest";
import { applyGraph2DAuthoring, createEmptyGraph2DDocument, createGraph2DDocument, computeGraphReport,
  graphReportSingularityEvents, graph2DSingularityLoopChoices, prepareGraphReportSingularityLoop, graphReportAlgorithmWarning,
  graphReportPublicationHtml, parseProjectGraphReport, MATH3D_PLATFORM_DISCOVERY, type GraphReportSettings } from "@math3d/core";
const settings: GraphReportSettings = { min:-2,max:2,tolerance:1e-6,maxEvaluations:12000,fixedX:0,secondObjectId:"",parameter:"",parameterMin:-1,parameterMax:1,samples:3,closureTolerance:1e-8 };
function scene(xExpression:string,yExpression:string,min=-2,max=2) {
  return createGraph2DDocument({...applyGraph2DAuthoring(createEmptyGraph2DDocument("linked-loop"),{type:"create-parametric",draft:{label:"Curve",xExpression,yExpression,domain:{min,max,includeMin:true,includeMax:true},style:{color:"#2563eb",lineWidth:2,lineStyle:"solid",visible:true}}}),stableKey:"linked-loop"});
}
const scan = (doc:ReturnType<typeof scene>, min=-2,max=2)=>computeGraphReport(doc,doc.source.objects[0]!.id,"parametric-singularities",{...settings,min,max});
function linked(doc:ReturnType<typeof scene>, kind:string, min=-2,max=2,choiceIndex=0) {
  const parent=scan(doc,min,max),event=graphReportSingularityEvents(doc,parent).find(e=>e.kind===kind)!;
  expect(event).toBeDefined();
  const choice=graph2DSingularityLoopChoices(event)[choiceIndex]!;expect(choice).toBeDefined();
  const s=prepareGraphReportSingularityLoop(doc,parent,event.id,choice,settings);
  const r=computeGraphReport(doc,parent.objectId,"parametric-singularity-loop",s);
  return {r,parent,event,s};
}
it.each([
 ["t^2-1","t*(t^2-1)","transverse",8/15,-2,2,0],
 ["t^2-1","t*(t^2-1)^2","tangential-touch",-32/105,-2,2,0],
 ["t^2","0","retraced-segment",0,-1,1,0],
 ["t^2","t^4","retraced-segment",0,-1,1,0],
 ["cos(t)","sin(t)","retraced-segment",2*Math.PI,0,4*Math.PI,2],
] as const)("replays the selected visit interval and measures %s, %s", (x,y,kind,area,min,max,index)=>{
 const doc=scene(x,y,min,max),{r,parent,event,s}=linked(doc,kind,min,max,index);
 expect(r.status).toBe("complete");expect(r.rows[0]![2]).toBeCloseTo(area,5);expect(Number(r.rows[0]![4])).toBeGreaterThan(0);
 expect(r.rows[0]![7]).toBe("closed-within-tolerance");expect(r.settings.singularityLoop?.parentResultId).toBe(parent.id);expect(r.settings.singularityLoop?.eventId).toBe(event.id);
 expect(r.publication?.publication.summary.parent).toMatchObject({resultId:parent.id,eventId:event.id});
 expect(graphReportAlgorithmWarning(r)).toBeNull();
 const snapshot=parseProjectGraphReport(JSON.parse(JSON.stringify({format:"math3d.graph-report.v1",id:"loop",name:"Loop",createdAt:1,source:doc.identity,settings:s,
   plan:{scope:"selected",objectIds:[parent.objectId],operations:["parametric-singularity-loop"]},results:[parent,r],figure:null,units:{x:"",y:""},layout:{title:"Loop",annotation:"",orientation:"landscape",resultIds:[parent.id,r.id]}})));
 expect(snapshot.results[1]?.rows).toEqual(r.rows);
 expect(graphReportPublicationHtml(snapshot)).toContain(event.id);
 expect(graphReportPublicationHtml(snapshot)).toContain("not geometric union area");
 const replay=computeGraphReport(doc,parent.objectId,"parametric-singularity-loop",snapshot.settings);expect(replay.id).toBe(r.id);expect(replay.rows).toEqual(r.rows);
});
it("withholds stale or altered linked requests, and does not offer a single cusp as a loop pair",()=>{
 const doc=scene("t^2-1","t*(t^2-1)"),{s,parent}=linked(doc,"transverse");
 const changed=scene("t^2-1","2*t*(t^2-1)");
 expect(()=>computeGraphReport(changed,changed.source.objects[0]!.id,"parametric-singularity-loop",s)).toThrow(/historical|different source/i);
 expect(()=>computeGraphReport(doc,parent.objectId,"parametric-singularity-loop",{...s,min:s.min+.01})).toThrow(/pair/);
 expect(()=>computeGraphReport(doc,parent.objectId,"parametric-singularity-loop",{...s,singularityLoop:{...s.singularityLoop!,eventId:"altered"}})).toThrow(/pair/);
 const cusp=scene("t^2","t^3"),p=scan(cusp),e=graphReportSingularityEvents(cusp,p).find(e=>e.kind==="ordinary-cusp")!;
 expect(graph2DSingularityLoopChoices(e)).toEqual([]);
});
it("revalidates child algorithm versions and withholds total measurements on low budget",()=>{
 const doc=scene("t^2-1","t*(t^2-1)"),{r,parent,s}=linked(doc,"transverse");
 const limited=computeGraphReport(doc,parent.objectId,"parametric-singularity-loop",{...s,maxEvaluations:32});
 expect(limited.status).not.toBe("complete");expect(limited.rows[0]![2]).toBeNull();
 const altered=JSON.parse(JSON.stringify(r));altered.publication.publication.provenance.operation.parameters.versions.area="0";
 expect(graphReportAlgorithmWarning(altered)).toContain("requires rerun");
 expect(MATH3D_PLATFORM_DISCOVERY.registeredFunctions("graph2d","commands").some(f=>f.id==="graph2d.command.report.parametric-singularity-loop")).toBe(true);
});
it("measures both lobes at a periodic seam and a distinct crossing visit",()=>{
 const doc=scene("sin(t)","sin(2*t)",0,2*Math.PI),parent=scan(doc,0,2*Math.PI);
 const events=graphReportSingularityEvents(doc,parent);
 const values:number[]=[];
 for(const e of events) for(const c of graph2DSingularityLoopChoices(e)) {
   const s=prepareGraphReportSingularityLoop(doc,parent,e.id,c,settings),r=computeGraphReport(doc,parent.objectId,"parametric-singularity-loop",s);
   if(r.status==="complete") values.push(Number(r.rows[0]![2]));
 }
 expect(values.some(v=>Math.abs(v-4/3)<1e-5)).toBe(true);
 expect(values.some(v=>Math.abs(v+4/3)<1e-5)).toBe(true);
});
it("does not compute a loop area or traversal length when independent endpoint closure fails",()=>{
 const doc=scene("cos(t)","sin(t)",0,4*Math.PI),{s,parent}=linked(doc,"retraced-segment",0,4*Math.PI);
 const r=computeGraphReport(doc,parent.objectId,"parametric-singularity-loop",{...s,closureTolerance:1e-20});
 expect(r.status).toBe("unsupported");expect(r.rows[0]![2]).toBeNull();expect(r.rows[0]![4]).toBeNull();expect(r.rows[0]![7]).toBe("open");
});
it("GC-16 distinguishes disk area, swept area and repeated length in both directions",()=>{
 const doc=scene("cos(t)","sin(t)",0,4*Math.PI),{s,r}=linked(doc,"retraced-segment",0,4*Math.PI,2);
 expect(r.rows[0].slice(9)).toEqual([2,Math.PI]);
 const back=computeGraphReport(doc,r.objectId,"parametric-singularity-loop",{...s,singularityLoop:{...s.singularityLoop!,reverse:true}});
 expect(back.rows[0][2]).toBeCloseTo(-2*Math.PI);
 expect(back.rows[0][4]).toBeCloseTo(4*Math.PI);
 expect(back.id).not.toEqual(r.id);
});
it("GC-16 distinguishes both lobes at the seam of a figure eight",()=>{
 const doc=scene("sin(t)","sin(2*t)",0,2*Math.PI),parent=scan(doc,0,2*Math.PI);
 const events=graphReportSingularityEvents(doc,parent);
 const values=events.flatMap(e=>graph2DSingularityLoopChoices(e,events).map(c=>{
  const s=prepareGraphReportSingularityLoop(doc,parent,e.id,c,settings);
  return computeGraphReport(doc,parent.objectId,"parametric-singularity-loop",s).rows[0][2];
 }));
 expect(values).toEqual(expect.arrayContaining([expect.closeTo(4/3,5),expect.closeTo(-4/3,5),expect.closeTo(0,5)]));
});
