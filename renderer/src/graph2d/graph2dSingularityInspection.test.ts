import { expect, it } from "vitest";
import { applyGraph2DAuthoring, createEmptyGraph2DDocument, createGraph2DDocument, computeGraphReport,
  graphReportSingularityEvents, inspectGraphReportSingularity, projectSingularityTangent, type GraphReportSettings } from "@math3d/core";
const settings: GraphReportSettings = { min:-2,max:2,tolerance:1e-6,maxEvaluations:12000,fixedX:0,secondObjectId:"",parameter:"",parameterMin:-1,parameterMax:1,samples:3 };
function scene(xExpression:string,yExpression:string,min=-2,max=2) {
  return createGraph2DDocument({...applyGraph2DAuthoring(createEmptyGraph2DDocument("inspect-singularity"),{type:"create-parametric",draft:{label:"Curve",xExpression,yExpression,domain:{min,max,includeMin:true,includeMax:true},style:{color:"#2563eb",lineWidth:2,lineStyle:"solid",visible:true}}}),stableKey:"inspect-singularity"});
}
const report = (doc:ReturnType<typeof scene>, min=-2,max=2)=>computeGraphReport(doc,doc.source.objects[0]!.id,"parametric-singularities",{...settings,min,max});
it("inspects both regular tangency visits independently",()=>{
 const doc=scene("t^2-1","t*(t^2-1)^2"),r=report(doc),event=graphReportSingularityEvents(doc,r).find(e=>e.kind==="tangential-touch")!;
 expect(event).toBeDefined();
 for(const [i,t] of [-1,1].entries()){
   const p=inspectGraphReportSingularity(doc,r,event.id,i)!;
   expect(p.parameter).toBeCloseTo(t,6);expect(p.point?.x).toBeCloseTo(0,6);expect(p.tangentKind).toBe("regular");expect(p.speed).toBeCloseTo(2,5);
   expect(p.tangent?.x).toBeCloseTo(t,5);expect(p.paths.length).toBeGreaterThan(0);expect(p.evaluations).toBeLessThanOrEqual(256);
 }
});
it("keeps a cusp limiting line distinct from regular curvature",()=>{
 const doc=scene("t^2","t^3"),r=report(doc),event=graphReportSingularityEvents(doc,r).find(e=>e.kind==="ordinary-cusp")!;
 const p=inspectGraphReportSingularity(doc,r,event.id)!;expect(p.speed).toBe(0);expect(p.tangentKind).toBe("limiting");expect(p.curvature).toBeNull();expect(Math.abs(p.tangent!.x)).toBeCloseTo(1);
 expect(inspectGraphReportSingularity(doc,r,event.id,1)).toBeNull();
});
it("samples both retraced intervals within separate bounded display work",()=>{
 const doc=scene("t^2","0"),r=report(doc),event=graphReportSingularityEvents(doc,r).find(e=>e.kind==="retraced-segment")!;
 const p=inspectGraphReportSingularity(doc,r,event.id,1)!;
 expect(p.event.orientation).toBe("opposite");expect(p.event.evidence).toBe("candidate");expect(p.paths.map(z=>z.branch)).toEqual([0,1]);expect(p.evaluations).toBeLessThanOrEqual(256);
 expect(p.point).not.toBeNull();
});
it("rejects stale/old-version, tampered events, and hidden plot objects",()=>{
 const doc=scene("t^2","t^3"),r=report(doc),event=graphReportSingularityEvents(doc,r)[0]!;
 expect(inspectGraphReportSingularity(scene("t^2","t^5"),r,event.id)).toBeNull();
 const old=JSON.parse(JSON.stringify(r));old.publication.publication.provenance.operation.algorithmVersion="0";
 expect(graphReportSingularityEvents(doc,old)).toEqual([]);
 const altered=JSON.parse(JSON.stringify(r));altered.publication.publication.summary.events[0].parameters=[.1];
 expect(graphReportSingularityEvents(doc,altered)).toEqual([]);
 const hidden={...doc,display:{...doc.display,objects:doc.display.objects.map(o=>({...o,visible:false}))}};
 expect(inspectGraphReportSingularity(hidden,r,event.id)).toBeNull();
});
it("projects the tangent Jacobian under linear and logarithmic axes, withholding disallowed anchors",()=>{
 const size={width:400,height:200},v={xMin:1,xMax:100,yMin:1,yMax:100,aspect:"free" as const,xScale:"log10" as const,yScale:"log10" as const};
 const t=projectSingularityTangent(v,size,{x:10,y:10},{x:1,y:1})!;
 expect(t.anchor.x).toBeCloseTo(200);expect(t.anchor.y).toBeCloseTo(100);expect(t.unit.y/t.unit.x).toBeCloseTo(-.5);
 expect(projectSingularityTangent(v,size,{x:0,y:1},{x:1,y:1})).toBeNull();
 expect(projectSingularityTangent({...v,xScale:"linear",yScale:"linear"},size,{x:10,y:10},{x:1,y:1})!.unit.y/t.unit.x).toBeCloseTo(-.5);
});

import {reconcileGraphContacts} from "@math3d/core";
it("GC-15 keeps independent residuals and rejects stale or wrong-branch contacts",()=>{
 const doc=scene("t^2-1","t*(t^2-1)"),scan=report(doc);
 const legacy=computeGraphReport(doc,scan.objectId,"parametric-self-crossings",settings);
 const o={source:doc.identity,objectId:scan.objectId,algorithm:"Curves" as const,id:"c",tA:1,tB:-1,x:0,y:0,residual:1e-9};
 const node=reconcileGraphContacts(doc,scan,[legacy,legacy],[o,o,{...o,id:"wrong",tA:0},
  {...o,id:"stale",source:{...o.source,revision:8}},{...o,id:"far",x:1}]).find(c=>c.event.kind==="transverse")!;
 expect(node.pairs).toHaveLength(1);
 expect(node.pairs[0].evidence.map(e=>e.algorithm)).toEqual(["Curves","Graph"]);
 expect(reconcileGraphContacts(scene("t","t"),scan,[legacy])).toEqual([]);
});
