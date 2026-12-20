import { createAnalysisResultEnvelope, MAX_ANALYSIS_SUMMARY_BYTES } from "./analysisResults";
import { structuralHash } from "./documentIdentity";
import type { Graph2DDocument, Graph2DDomain } from "./graph2dDocument";
import { createBoundedParametricEvaluator, type ParametricPoint, type ParametricJet } from "./graph2dParametricJets";
import { findParametricStationaryCandidates } from "./graph2dParametricStationary";
import { findParametricPairCandidates, type ParametricBranchInterval } from "./graph2dParametricBranchCandidates";
import { refineParametricRegularPairs } from "./graph2dParametricTangencies";
import { traceParametricRetraces, pairCoveredByRetrace } from "./graph2dParametricRetracing";
import { findParametricMixedMeetings, clusterParametricVisits } from "./graph2dParametricMultibranch";
import type { ScientificSourceGeneration } from "./scientificJobs";

export const GRAPH2D_PARAMETRIC_SINGULARITIES_VERSION="1";
export const GRAPH2D_PARAMETRIC_SINGULARITIES_METHOD="bounded-source-jet-and-branch-singularity-scan";
export type ParametricSingularityKind = "transverse"|"tangential-touch"|"tangential-cross"|"ordinary-cusp"|"higher-cusp"|
  "stationary"|"stationary-endpoint"|"retraced-segment"|"mixed-branch-meeting"|"multibranch-meeting"|"unresolved";
/** Compact typed numerical evidence. A cluster references visits, not an additional isolated pair.
 * Retraced intervals are finite matching observations, never a proof of equality throughout. */
export type ParametricSingularityEvent = Readonly<{
  id:string;kind:ParametricSingularityKind;parameters:readonly number[];point:ParametricPoint|null;
  residual:number|null;evidence:"numerically-supported"|"candidate";diagnostics:readonly string[];
  intervals?:readonly ParametricBranchInterval[];contactOrder?:2|3|4;cuspOrders?:readonly [number,number];
  limitingTangent?:ParametricPoint;tangentSine?:number;normalGap?:number;gapChecks?:readonly number[];
  jetEvidence?:readonly (readonly [number,number|null,number|null,ParametricJet["method"],number|null])[];
  orientation?:"same"|"opposite";mappingOffset?:number;matchChecks?:number;observedExtent?:number;
  stationaryParameter?:number;pairCount?:number;
}>;
const RESULT_LIMIT=32;
const finite=(v:number|null):number|null=>v!==null&&Number.isFinite(v)?v:null;
const diagnosticMessages:Record<string,string>={
  "work-limit":"A bounded stage or total evaluation limit stopped work; some evidence was not resolved.",
  "possible-domain-boundary":"Some source intervals could contain an excluded domain boundary and were not bridged.",
  "possible-retracing":"Finite matching interval observations are candidates, not an exact overlap certificate.",
  "publication-limit":"Some events exceeded the compact publication cap; the returned list is truncated.",
  "unresolved-candidate":"One or more candidate events remain unclassified or unverified.",
  "regular-branch-unresolved":"A candidate could not establish two regular branches.",
  "pair-refinement-unresolved":"One or more near-branch seeds could not be resolved.",
  "geometric-image-unclassified":"A stationary parameter was identified but its geometric image is not classified.",
  "cancelled":"The scan was cancelled; observations obtained earlier are partial.",
};

/** PS-08 public orchestration. A single raw-expression budget, divided into
 * cumulative stage ceilings with unused work carried forward. No screen state,
 * hidden sampling, external engine or certified-completeness claim. */
export function analyzeGraph2DParametricSingularities({document,objectId,interval:requested,tolerance,maxEvaluations,signal}:Readonly<{
 document:Graph2DDocument;objectId:string;interval:{min:number;max:number;includeMin?:boolean;includeMax?:boolean};
 tolerance:number;maxEvaluations:number;signal?:AbortSignal;
}>) {
  const object=document.source.objects.find(o=>o.id===objectId),span=requested.max-requested.min;
  if(object?.kind!=="parametric"||!(span>0)||!Number.isFinite(span)||requested.min<object.domain.min||requested.max>object.domain.max||
    !Number.isFinite(tolerance)||tolerance<=0||!Number.isInteger(maxEvaluations)||maxEvaluations<32||maxEvaluations>12000)throw new RangeError("Invalid parametric singularity source, bounds, tolerance or budget.");
  const interval:Graph2DDomain={min:requested.min,max:requested.max,
    includeMin:(requested.includeMin??true)&&(requested.min!==object.domain.min||object.domain.includeMin),
    includeMax:(requested.includeMax??true)&&(requested.max!==object.domain.max||object.domain.includeMax)};
  const started=Date.now(),source:ScientificSourceGeneration={documentId:document.identity.id,revision:document.identity.revision,structuralHash:document.identity.structuralHash,generation:document.identity.revision};
  const variables=Object.fromEntries(document.source.variables.map(v=>[v.name,v.value]));
  const e=createBoundedParametricEvaluator({object,interval,variables,maxEvaluations,signal});
  const stages:{name:string;evaluations:number;ceiling:number;stop:string|null}[]=[];
  const stage=<T>(name:string,fraction:number,run:()=>T):T=>{
    const ceiling=Math.max(e.rawEvaluations,Math.floor(maxEvaluations*fraction));e.setStageCeiling(ceiling);
    const before=e.rawEvaluations,value=run();stages.push({name,evaluations:e.rawEvaluations-before,ceiling,stop:e.stoppedBy});return value;
  };
  const stationary=stage("stationary",.25,()=>findParametricStationaryCandidates(e));
  const scan=stage("branch-discovery",.45,()=>findParametricPairCandidates(e,tolerance));
  const retrace=stage("retrace",.65,()=>traceParametricRetraces(e,scan,stationary,tolerance));
  const eps=Math.max(span*1e-7,32*Number.EPSILON*Math.max(Math.abs(interval.min),Math.abs(interval.max)));
  const distinct={...scan,candidates:scan.candidates.filter(p=>!pairCoveredByRetrace(p,retrace.intervals,eps))};
  const mixed=stage("mixed-branches",.75,()=>findParametricMixedMeetings(e,distinct,stationary,tolerance));
  const regular=stage("regular-pairs",1,()=>refineParametricRegularPairs(e,{...distinct,candidates:distinct.candidates.filter(p=>!mixed.some(z=>
    Math.abs(z.firstParameter-p.firstParameter)<=eps&&Math.abs(z.secondParameter-p.secondParameter)<=eps))},tolerance));
  const clusters=clusterParametricVisits([...regular.events,...mixed],eps,tolerance);
  const diagnostics=new Set([...stationary.diagnostics,...scan.diagnostics,...retrace.diagnostics,...regular.diagnostics]);
  if(stages.some(s=>s.stop))diagnostics.add("work-limit");if(e.cancelled)diagnostics.add("cancelled");
  const parameters={objectId,interval,tolerance,maxEvaluations,rawExpressionBudget:true,stationaryCells:64,branchCells:96,pairLimit:128000,resultLimit:RESULT_LIMIT,
    stageCeilingFractions:[.25,.45,.65,.75,1],maxJetOrder:5,coveragePolicy:"fixed-cells-with-nonuniform-probes"};
  const resultId=`graph2d.parametric-singularities.${structuralHash({source,parameters,version:GRAPH2D_PARAMETRIC_SINGULARITIES_VERSION}).slice(7)}`;
  const all:Omit<ParametricSingularityEvent,"id">[]=[];
  for(const z of stationary.candidates){
    all.push({kind:z.kind,parameters:[z.parameter],point:z.point,residual:finite(z.speedResidual),evidence:z.evidence,diagnostics:z.diagnostics,
      intervals:[{min:z.interval[0],max:z.interval[1]}],...(z.cuspOrders?{cuspOrders:z.cuspOrders}:{}),...(z.limitingTangent?{limitingTangent:z.limitingTangent}:{}),
      jetEvidence:z.jets.map(j=>[j.order,finite(j.value?.x??null),finite(j.value?.y??null),j.method,finite(j.estimatedError)])});
    if(z.kind==="stationary")diagnostics.add("geometric-image-unclassified");
  }
  for(const z of regular.events){
    // Do not enumerate a candidate pair already represented by a tracked interval or mixed visit.
    if(pairCoveredByRetrace(z,retrace.intervals,eps)||mixed.some(m=>Math.abs(m.firstParameter-z.firstParameter)<=eps&&Math.abs(m.secondParameter-z.secondParameter)<=eps))continue;
    all.push({kind:z.kind,parameters:[z.firstParameter,z.secondParameter],point:z.point,residual:finite(z.residual),evidence:z.evidence,diagnostics:z.diagnostics,
      ...(z.contactOrder?{contactOrder:z.contactOrder}:{}),...(z.tangentSine!==null?{tangentSine:z.tangentSine}:{}),...(z.normalGap!==null?{normalGap:z.normalGap}:{}),
      ...(z.gapSamples.length?{gapChecks:z.gapSamples}: {})});
  }
  for(const z of mixed)all.push({kind:z.kind,parameters:[z.firstParameter,z.secondParameter],point:z.point,residual:z.residual,evidence:z.evidence,diagnostics:z.diagnostics,stationaryParameter:z.stationaryParameter});
  for(const z of retrace.intervals)all.push({kind:z.kind,parameters:[],point:null,residual:z.maxResidual,evidence:z.evidence,diagnostics:z.diagnostics,intervals:[z.first,z.second],orientation:z.orientation,mappingOffset:z.mappingOffset,matchChecks:z.samples,observedExtent:z.observedExtent});
  for(const z of clusters)all.push({kind:z.kind,parameters:z.parameters,point:z.point,residual:null,evidence:z.evidence,diagnostics:z.diagnostics,pairCount:z.pairCount});
  // Publish supported evidence before unresolved point candidates if the cap binds.
  all.sort((a,b)=>Number(a.kind==="unresolved")-Number(b.kind==="unresolved")||
    (a.parameters[0]??a.intervals?.[0]?.min??0)-(b.parameters[0]??b.intervals?.[0]?.min??0)||a.kind.localeCompare(b.kind)||
    (a.parameters[1]??0)-(b.parameters[1]??0));
  if(all.some(z=>z.evidence==="candidate"))diagnostics.add("unresolved-candidate");
  let events:ParametricSingularityEvent[]=all.slice(0,RESULT_LIMIT).map(z=>JSON.parse(JSON.stringify({...z,id:`singularity-${structuralHash({resultId,event:z}).slice(7)}`})) as ParametricSingularityEvent);
  const coverage={stationaryCells:stationary.cells,branchCells:scan.cells,chordPairChecks:scan.pairs,branchSeeds:scan.candidates.length,regularRefinements:regular.refined,
    rawEvaluations:e.rawEvaluations,stages,certifiedComplete:false};
  const makeSummary=()=>({status:diagnostics.size?"incomplete":"complete",interval,events,observations:all.length,omittedEvents:all.length-events.length,coverage});
  // Keep the entire published event list inside the existing result-envelope
  // byte and node caps. The public result uses the same bounded list as Report.
  while(events.length&&new TextEncoder().encode(JSON.stringify(makeSummary())).length>MAX_ANALYSIS_SUMMARY_BYTES-512)events=events.slice(0,-1);
  if(events.length<all.length)diagnostics.add("publication-limit");
  const status=diagnostics.size?"incomplete" as const:"complete" as const;
  const warnings=["Bounded floating-point observations; complete means only that the finite policy finished, not that all singularities were found.",
    "Retraced intervals are finite affine correspondence candidates, not exact identity or geometric union area. Higher-order contact and cusp recognition is restricted to supported local jets.",
    "Raw coordinate and derivative-expression evaluations share one budget; unused stage allowance carries forward. Coordinate residuals are not certified error bounds."];
  const publication=createAnalysisResultEnvelope({resultId,status:e.cancelled?"cancelled":status==="complete"?"numerical":"heuristic",
    provenance:{source,operation:{type:"graph2d.parametric-singularities",algorithm:GRAPH2D_PARAMETRIC_SINGULARITIES_METHOD,algorithmVersion:GRAPH2D_PARAMETRIC_SINGULARITIES_VERSION,parameters},
      numericContext:{precision:{binaryBits:53},tolerance:{absolute:tolerance}},engine:{name:"math3d-core",version:GRAPH2D_PARAMETRIC_SINGULARITIES_VERSION},elapsedMs:Math.max(0,Date.now()-started)},
    summary:{...makeSummary(),status},warnings,diagnostics:[...diagnostics].sort().map(code=>({code,severity:"warning" as const,message:diagnosticMessages[code]??`Bounded scan diagnostic: ${code}.`})),artifacts:[]});
  return {resultId,method:GRAPH2D_PARAMETRIC_SINGULARITIES_METHOD,status,interval,events,coverage,publication};
}
