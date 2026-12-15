import {expect,it} from "vitest";
import {analyzeGraph2DParametricSingularities,applyGraph2DAuthoring,createGraph2DDocument,createEmptyGraph2DDocument,normalizeAnalysisResultEnvelope,computeGraphReport,graphReportAlgorithmWarning,graphReportPublicationHtml,graphReportResultCurrent,parseProjectGraphReport,MATH3D_PLATFORM_DISCOVERY,type GraphReportSettings} from "@math3d/core";
import {singularityFixtures} from "./parametricSingularityFixtures";
const singularityDocument=(xExpression:string,yExpression:string,min=-2,max=2,includeMin=true,includeMax=true)=>createGraph2DDocument({...applyGraph2DAuthoring(createEmptyGraph2DDocument("singularity-fixture"),{
 type:"create-parametric",draft:{label:"Curve",xExpression,yExpression,domain:{min,max,includeMin,includeMax},style:{color:"#2563eb",lineWidth:2,lineStyle:"solid",visible:true}}}),stableKey:"singularity-fixture"});
const analyze=(document:ReturnType<typeof singularityDocument>,min:number,max:number,maxEvaluations=12000,signal?:AbortSignal)=>analyzeGraph2DParametricSingularities({document,objectId:document.source.objects[0]!.id,interval:{min,max},tolerance:1e-6,maxEvaluations,signal});
it.each(singularityFixtures.filter(f=>["F01","F03","F04","F05","F06","F07","F08","F10","F11","F12","F14","F16","F17"].includes(f.id)))("publishes bounded evidence for $id",f=>{
 const doc=singularityDocument(f.x,f.y,f.bounds[0],f.bounds[1]),r=analyze(doc,f.bounds[0],f.bounds[1]);
 const expected:Record<string,string>={F01:"transverse",F03:"tangential-touch",F04:"tangential-cross",F05:"tangential-touch",F06:"ordinary-cusp",F07:"ordinary-cusp",F08:"higher-cusp",F10:"retraced-segment",F11:"retraced-segment",F12:"ordinary-cusp",F14:"retraced-segment",F16:"multibranch-meeting",F17:"mixed-branch-meeting"};
 expect(r.events.some(z=>z.kind===expected[f.id])).toBe(true);
 expect(r.coverage.rawEvaluations).toBeLessThanOrEqual(12000);expect(r.coverage.certifiedComplete).toBe(false);
 expect(r.coverage.stages.reduce((s,t)=>s+t.evaluations,0)).toBe(r.coverage.rawEvaluations);
 expect(r.publication.summary.events).toEqual(r.events);expect(normalizeAnalysisResultEnvelope(r.publication).ok).toBe(true);
 expect(r.publication.provenance.source.structuralHash).toBe(doc.identity.structuralHash);
});
it("is independent of zoom, deterministic, and preserves open endpoints",()=>{
 const doc=singularityDocument("t^2","t^3",0,1,false),r=analyze(doc,0,1);
 expect(r.interval.includeMin).toBe(false);expect(r.events.every(z=>!z.parameters.includes(0))).toBe(true);
 const view={...doc,display:{...doc.display,viewport:{...doc.display.viewport,xMin:20,xMax:40}}};const s=analyze(view,0,1);
 expect(r.resultId).toBe(s.resultId);expect(r.events).toEqual(s.events);
});
it("reports limited and cancelled work, with valid compact envelopes",()=>{
 const doc=singularityDocument("t^2-1","t*(t^2-1)^2");
 const low=analyze(doc,-2,2,32);expect(low.status).toBe("incomplete");expect(low.coverage.rawEvaluations).toBeLessThanOrEqual(32);
 expect(low.publication.diagnostics.some(d=>d.code==="work-limit")).toBe(true);
 const c=new AbortController();c.abort();const cancelled=analyze(doc,-2,2,12000,c.signal);expect(cancelled.status).toBe("incomplete");expect(cancelled.publication.status).toBe("cancelled");expect(cancelled.coverage.rawEvaluations).toBe(0);
});
it("bounds dense repeat evidence and serializes without unsupported or nonfinite values",()=>{
 const doc=singularityDocument("cos(15*t)","sin(15*t)",0,2*Math.PI),r=analyze(doc,0,2*Math.PI);
 expect(r.events.length).toBeLessThanOrEqual(32);expect(r.coverage.rawEvaluations).toBeLessThanOrEqual(12000);
 expect(normalizeAnalysisResultEnvelope(r.publication).ok).toBe(true);expect(r.status).toBe("incomplete");
});

const reportSettings:GraphReportSettings={min:-2,max:2,tolerance:1e-6,maxEvaluations:12000,fixedX:0,secondObjectId:"",parameter:"",parameterMin:-1,parameterMax:1,samples:3};
const reportFor=(doc:ReturnType<typeof singularityDocument>,settings=reportSettings)=>computeGraphReport(doc,doc.source.objects[0]!.id,"parametric-singularities",settings);
it.each([["t^2-1","t*(t^2-1)^3","tangential-cross"],["t^2","t^5","higher-cusp"],["t^2","0","retraced-segment"],["t*(t^2-1)","t^2*(t^2-1)","multibranch-meeting"]])("projects native evidence into a saved report for %s, %s", (x,y,kind)=>{
 const doc=singularityDocument(x!,y!),r=reportFor(doc),native=analyze(doc,-2,2),id=doc.source.objects[0]!.id;
 expect(r.id).toBe(native.resultId);expect(r.status).toBe(native.status);
 expect(r.publication?.publication.summary.events).toEqual(native.events);
 const index=r.rows.findIndex(row=>row[0]===kind);
 expect(index).toBeGreaterThanOrEqual(0);expect(r.targets).toHaveLength(r.rows.length);
 if(kind==="retraced-segment"){expect(r.targets[index]?.interval).toEqual(native.events[index]?.intervals?.[0]);expect(r.rows[index]?.[6]).toBe("candidate");}
 else expect(r.targets[index]?.point).toEqual(native.events[index]?.point);
 const snapshot=parseProjectGraphReport(JSON.parse(JSON.stringify({format:"math3d.graph-report.v1",id:"singularities",name:"Singularities",createdAt:1,source:doc.identity,settings:reportSettings,plan:{scope:"selected",objectIds:[id],operations:["parametric-singularities"]},results:[r],figure:null,units:{x:"unspecified",y:"unspecified"},layout:{title:"Singularities",annotation:"",orientation:"landscape",resultIds:[r.id]}})));
 expect(snapshot.results[0]?.rows).toEqual(r.rows);
 expect(snapshot.results[0]?.publication?.publication.summary.events).toEqual(native.events);
 expect(graphReportPublicationHtml(snapshot)).toContain(kind);
 expect(graphReportPublicationHtml(snapshot)).toContain("not that all singularities were found");
 expect(graphReportAlgorithmWarning(r)).toBeNull();expect(graphReportResultCurrent(doc,r)).toBe(true);
 const legacy=JSON.parse(JSON.stringify(r));legacy.publication.publication.provenance.operation.algorithmVersion="0";
 expect(graphReportAlgorithmWarning(legacy)).toContain("v0 requires rerun with v1");
 expect(legacy.rows).toEqual(r.rows);
});
it("clips Graph Report to authored bounds, honors excluded endpoints, and handles unavailable intervals",()=>{
 const doc=singularityDocument("t^2","t^3",0,1,false),r=reportFor(doc);
 expect(r.publication?.publication.summary.interval).toEqual({min:0,max:1,includeMin:false,includeMax:true});
 expect(r.rows).toHaveLength(0);
 expect(reportFor(doc,{...reportSettings,min:2,max:3}).status).toBe("unsupported");
 expect(reportFor(doc,{...reportSettings,maxEvaluations:32}).status).toBe("incomplete");
 expect(MATH3D_PLATFORM_DISCOVERY.registeredFunctions("graph2d","commands").some(f=>f.id==="graph2d.command.report.parametric-singularities")).toBe(true);
});
