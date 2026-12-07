import { describe, expect, it } from "vitest";
import type { Curve2D, Curve3D } from "@math3d/core";
import { adaptCurveDefinition } from "./infrastructure";
import { analyzeCurveReport, curveReportReliability, DEFAULT_REPORT_SETTINGS } from "./curveReportAnalysis";
import { createCurveReportSnapshot, parseCurveReportSnapshot, compareCurveReportSnapshots } from "./curveReportSnapshot";
import { createCurveAnalysisWorkspaceDocument, serializeCurveAnalysisWorkspace, parseCurveAnalysisWorkspace } from "./persistence";
import { curveReportChartModel } from "./curveReportChart";
import { curveReportPublicationHtml, curveReportPublicationCsv } from "./curveReportPublication";

const circle=(radius=1):Curve2D=>({id:"circle",name:"Circle",kind:"parametric",dimension:2,domain:{tMin:0,tMax:Math.PI*2,closed:true,periodic:true},
  eval:t=>({x:radius*Math.cos(t),y:radius*Math.sin(t)}),derivative:t=>({x:-radius*Math.sin(t),y:radius*Math.cos(t)}),
  secondDerivative:t=>({x:-radius*Math.cos(t),y:-radius*Math.sin(t)}),thirdDerivative:t=>({x:radius*Math.sin(t),y:-radius*Math.cos(t)})});
const definition=(revision=1)=>adaptCurveDefinition({id:"circle",revision,label:"Circle",representation:"parametric",dimension:2,
  domain:{parameter:"t",min:0,max:Math.PI*2,closed:true,periodic:true},expressions:{x:"cos(t)",y:"sin(t)"},units:{position:"m",parameter:"s",angle:"rad"}});
const snapshot=(radius=1,revision=1)=>{
  const d=definition(revision);
  return createCurveReportSnapshot({id:`snapshot-${revision}`,name:`Circle ${revision}`,createdAt:100,definition:d,analysis:analyzeCurveReport(d,circle(radius)),
    results:[],reliability:null,viewerImage:null,publication:{title:"Circle study",author:"Researcher",notes:"",landscape:false}});
};
describe("comprehensive Curve analysis",()=>{
  it("matches circle length, curvature, speed, closure and frame availability",()=>{
    const a=analyzeCurveReport(definition(),circle());
    expect(a.length).toBeCloseTo(2*Math.PI,10);expect(a.lengthCoverage).toBeCloseTo(1,12);
    expect(a.distributions.find(d=>d.quantity==="curvature")?.mean).toBeCloseTo(1,10);
    expect(a.distributions.find(d=>d.quantity==="speed")?.mean).toBeCloseTo(1,10);
    expect(a.frames.frenet).toBe(257);expect(a.closure.gap).toBeLessThan(1e-12);expect(a.singularities).toEqual([]);
    expect(curveReportChartModel(a,"curvature","parameter").segments).toBe(1);
  });
  it("matches helix torsion and curvature against their analytic values",()=>{
    const pitch=.5,c:Curve3D={id:"helix",name:"Helix",kind:"parametric",dimension:3,domain:{tMin:0,tMax:Math.PI*2},
      eval:t=>({x:Math.cos(t),y:Math.sin(t),z:pitch*t}),derivative:t=>({x:-Math.sin(t),y:Math.cos(t),z:pitch}),
      secondDerivative:t=>({x:-Math.cos(t),y:-Math.sin(t),z:0}),thirdDerivative:t=>({x:Math.sin(t),y:-Math.cos(t),z:0})};
    const d={...definition(),dimension:3 as const},a=analyzeCurveReport(d,c);
    expect(a.length).toBeCloseTo(2*Math.PI*Math.sqrt(1+pitch**2),10);
    expect(a.distributions.find(d=>d.quantity==="curvature")?.mean).toBeCloseTo(1/(1+pitch**2),10);
    expect(a.distributions.find(d=>d.quantity==="torsion")?.mean).toBeCloseTo(pitch/(1+pitch**2),10);
  });
  it("keeps straight-line measurements and Bishop frames while withholding Frenet normals",()=>{
    const c:Curve2D={id:"line",name:"Line",kind:"parametric",dimension:2,domain:{tMin:0,tMax:1},eval:t=>({x:t,y:2*t}),
      derivative:()=>({x:1,y:2}),secondDerivative:()=>({x:0,y:0}),thirdDerivative:()=>({x:0,y:0})};
    const d={...definition(),domain:{...definition().domain,min:0,max:1}},a=analyzeCurveReport(d,c);
    expect(a.length).toBeCloseTo(Math.sqrt(5),10);expect(a.frames.frenet).toBe(0);expect(a.frames.bishop).toBe(257);
    expect(a.samples.every(s=>s.normal===null)).toBe(true);
    expect(analyzeCurveReport(d,c,{derivatives:"numerical"}).method).toContain("numerical derivatives");
  });
  it("retains zero-speed candidates and leaves Frenet quantities undefined at a cusp",()=>{
    const c:Curve2D={id:"cusp",name:"Cusp",kind:"parametric",dimension:2,domain:{tMin:-1,tMax:1},eval:t=>({x:t*t,y:t**3}),
      derivative:t=>({x:2*t,y:3*t*t}),secondDerivative:t=>({x:2,y:6*t}),thirdDerivative:()=>({x:0,y:6})};
    const d={...definition(),domain:{...definition().domain,min:-1,max:1}},a=analyzeCurveReport(d,c);
    expect(a.singularities).toContainEqual({t:0,kind:"zero-speed"});
    const zero=a.samples.find(r=>r.t===0)!;expect(zero.speed).toBe(0);expect(zero.curvature).toBeNull();expect(zero.normal).toBeNull();
    expect(curveReportChartModel(a,"curvature","parameter").segments).toBe(2);
  });
  it("does not bridge invalid evaluations in charts or length estimates",()=>{
    const c={...circle(),eval:(t:number)=>t===Math.PI?{x:NaN,y:NaN}:circle().eval(t)};
    const a=analyzeCurveReport(definition(),c);
    expect(a.samples.find(s=>s.t===Math.PI)?.speed).toBeNull();expect(a.lengthCoverage).toBeLessThan(1);
    expect(curveReportChartModel(a,"speed","parameter").segments).toBe(2);expect(a.samples.every(s=>s.s===null)).toBe(true);
  });
  it("reports polylines without inventing differential measurements",()=>{
    const d={...definition(),domain:{...definition().domain,closed:false}},a=analyzeCurveReport(d,null,{},[{x:0,y:0,z:0},{x:3,y:4,z:0}]);
    expect(a.length).toBe(5);expect(a.distributions.every(d=>d.valid===0)).toBe(true);expect(a.frames.frenet).toBe(0);
  });
  it("includes a declared polyline closing edge without double-counting an existing seam",()=>{
    const points=[{x:0,y:0,z:0},{x:3,y:0,z:0},{x:3,y:4,z:0}];
    expect(analyzeCurveReport(definition(),null,{},points).length).toBe(12);
    expect(analyzeCurveReport(definition(),null,{},[...points,points[0]]).length).toBe(12);
  });
  it("records conditional knot multiplicity continuity bounds",()=>{
    const d={...definition(),representation:"b-spline" as const,source:{familyId:"b-spline",settings:{degree:3},knots:[0,0,0,0,Math.PI,Math.PI,2*Math.PI,2*Math.PI,2*Math.PI,2*Math.PI]}};
    expect(analyzeCurveReport(d,circle()).continuity.knots).toEqual([{t:Math.PI,multiplicity:2,order:1}]);
  });
  it("records real resampling studies without claiming a proven bound",()=>{
    const r=curveReportReliability(definition(),circle(),{...DEFAULT_REPORT_SETTINGS,tolerance:.01});
    expect(r.convergence.map(r=>r.samples)).toEqual([65,129,257]);expect(r.convergence[2].length).toBeCloseTo(2*Math.PI,10);
    expect(r.tolerance[2].samples).toBeGreaterThanOrEqual(r.tolerance[0].samples);expect(r.note).toContain("not proven error bounds");
    expect(()=>curveReportReliability(definition(),null,DEFAULT_REPORT_SETTINGS)).toThrow(/evaluable/);
  });
});
describe("complete Curve snapshots",()=>{
  it("round-trips full data and frames through a restarted workspace",()=>{
    const saved=snapshot(),workspace=createCurveAnalysisWorkspaceDocument({reportSnapshots:[saved]});
    const reopened=parseCurveAnalysisWorkspace(serializeCurveAnalysisWorkspace(workspace));
    expect(reopened.reportSnapshots[0]).toEqual(saved);expect(reopened.reportSnapshots[0].analysis.samples[20].normal).toBeTruthy();
    expect(reopened.reportSnapshots[0].analysis.length).toBeCloseTo(2*Math.PI,10);
    expect(parseCurveAnalysisWorkspace('{"version":1,"definitions":[],"savedResults":[]}').reportSnapshots).toEqual([]);
  });
  it("detects corruption and never mutates the saved definition",()=>{
    const saved=snapshot();expect(()=>parseCurveReportSnapshot({...saved,name:"tampered"})).toThrow(/checksum/);
    const copy=parseCurveReportSnapshot(saved);copy.definition.domain.max=100;expect(saved.definition.domain.max).toBe(Math.PI*2);
    expect(createCurveReportSnapshot({...saved,publication:{...saved.publication,title:"New title"}}).publication.title).toBe("New title");
  });
  it("aligns changed revisions and rejects incompatible units",()=>{
    const before=snapshot(),after=snapshot(2,2),comparison=compareCurveReportSnapshots(before,after);
    expect(comparison.compatible).toBe(true);expect(comparison.rows[0].delta).toBeCloseTo(2*Math.PI,9);
    expect(comparison.series.find(s=>s.quantity==="curvature")?.maxAbsolute).toBeCloseTo(.5,10);
    const changed=createCurveReportSnapshot({...after,definition:{...after.definition,units:{...after.definition.units,position:"cm"}}});
    expect(compareCurveReportSnapshots(before,changed).compatible).toBe(false);
  });
  it("excludes invalid intervals from interpolated comparisons",()=>{
    const before=snapshot(),after=snapshot(2,2);after.analysis.samples[128].curvature=null;
    const comparison=compareCurveReportSnapshots(before,after),curve=comparison.series.find(s=>s.quantity==="curvature")!;
    expect(curve.samples.length).toBeLessThan(129);expect(curve.samples.some(p=>Math.abs(p.t-Math.PI)<1e-12)).toBe(false);
  });
  it("publishes charts, methodology, diagnostics and escaped notes",()=>{
    const saved=snapshot();saved.publication.notes='<script>alert("test")</script>';
    const html=curveReportPublicationHtml(saved),csv=curveReportPublicationCsv(saved);
    expect(html).toContain("Recorded source geometry");expect(html).toContain("Method and measurements");expect(html).toContain("Diagnostics and continuity");
    expect(html).toContain("<svg");expect(html).not.toContain("<script>");expect(html).toContain("&lt;script&gt;");expect(csv).toContain('"samples","curvature"');
  });
});
