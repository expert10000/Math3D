import {expect,it} from "vitest";
import {createBoundedParametricEvaluator} from "../../../packages/core/src/graph2dParametricJets";
import {findParametricStationaryCandidates} from "../../../packages/core/src/graph2dParametricStationary";
import {findParametricPairCandidates} from "../../../packages/core/src/graph2dParametricBranchCandidates";
import {traceParametricRetraces,pairCoveredByRetrace} from "../../../packages/core/src/graph2dParametricRetracing";
import {clusterParametricVisits,findParametricMixedMeetings} from "../../../packages/core/src/graph2dParametricMultibranch";
import {refineParametricRegularPairs} from "../../../packages/core/src/graph2dParametricTangencies";
import {singularityCurve} from "./parametricSingularityFixtures";
const run=(x:string,y:string,min=-1,max=1,maxEvaluations=12000)=>{
 const object=singularityCurve(x,y,min,max),e=createBoundedParametricEvaluator({object,interval:object.domain,maxEvaluations});
 const stationary=findParametricStationaryCandidates(e),scan=findParametricPairCandidates(e,1e-6),retraces=traceParametricRetraces(e,scan,stationary,1e-6);
 const distinct={...scan,candidates:scan.candidates.filter(s=>!pairCoveredByRetrace(s,retraces.intervals,e.span*1e-7))};
 const mixed=findParametricMixedMeetings(e,distinct,stationary,1e-6),regular=refineParametricRegularPairs(e,distinct,1e-6);
 return {e,stationary,scan,retraces,mixed,regular,clusters:clusterParametricVisits([...regular.events,...mixed],e.span*1e-7,1e-6)};
};
it.each([["t^2","0"],["t^2","t^4"]])("tracks finite reverse retracing %s %s without asserting exact identity",(x,y)=>{
 const r=run(x!,y!);expect(r.retraces.intervals.some(z=>z.orientation==="opposite"&&z.evidence==="candidate"&&z.first.min<-.95&&z.first.max>-.05&&z.second.max>.95)).toBe(true);
 expect(r.regular.events.every(z=>z.kind==="unresolved")).toBe(true);
});
it("tracks same-oriented repeated circle and excludes the single closure seam",()=>{
 const r=run("cos(t)","sin(t)",0,4*Math.PI);
 expect(r.retraces.intervals.some(z=>z.orientation==="same"&&Math.abs(z.mappingOffset-2*Math.PI)<1e-6&&z.observedExtent>1)).toBe(true);
 expect(run("cos(t)","sin(t)",0,2*Math.PI).retraces.intervals).toEqual([]);
});
it("retains three distinct pairs and groups a triple visit",()=>{
 const r=run("t*(t^2-1)","t^2*(t^2-1)",-2,2);
 expect(r.regular.events.filter(z=>z.kind==="transverse")).toHaveLength(3);
 expect(r.clusters).toHaveLength(1);expect(r.clusters[0]?.pairCount).toBe(3);
 expect(r.clusters[0]?.parameters.map(t=>Math.round(t))).toEqual([-1,0,1]);
});
it("classifies a shared stationary and regular visit separately from the cusp",()=>{
 const r=run("t^2*(t-1)","t^3*(t-1)",-.5,1.5);
 expect(r.stationary.candidates.some(z=>z.kind==="ordinary-cusp")).toBe(true);
 expect(r.mixed).toHaveLength(1);expect(r.mixed[0]?.stationaryParameter).toBeCloseTo(0);expect(r.mixed[0]?.secondParameter).toBeCloseTo(1);
 expect(r.regular.events.filter(z=>z.kind==="transverse")).toHaveLength(0);
});
it("does not assert retracing for a noncoincident cusp or bridge an authored hole",()=>{
 expect(run("t^2","t^3").retraces.intervals).toHaveLength(0);
 const r=run("t^2","t^4+0/(t-.5)");expect(r.retraces.intervals.every(z=>!(z.second.min<=.5&&z.second.max>=.5))).toBe(true);
});
it("bounds shared work",()=>{const r=run("cos(t)","sin(t)",0,4*Math.PI,120);expect(r.e.rawEvaluations).toBeLessThanOrEqual(120);});
