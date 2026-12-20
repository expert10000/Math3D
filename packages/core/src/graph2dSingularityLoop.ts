import { analyzeGraph2DParametricSingularities, GRAPH2D_PARAMETRIC_SINGULARITIES_VERSION, type ParametricSingularityEvent } from "./graph2dParametricSingularities";
import { analyzeGraph2DParametricSignedArea, GRAPH2D_PARAMETRIC_SIGNED_AREA_VERSION, GRAPH2D_PARAMETRIC_CLOSURE_TOLERANCE } from "./graph2dParametricSignedArea";
import { analyzeGraph2DParametricArcLength, GRAPH2D_PARAMETRIC_ARC_LENGTH_ALGORITHM_VERSION } from "./graph2dParametricArcLength";
import { graphReportSingularityEvents } from "./graph2dSingularityInspection";
import { graph2DExpressionPossibleDomainBoundary } from "./graph2dInterval";
import { createAnalysisResultEnvelope } from "./analysisResults";
import { structuralHash, isDocumentIdentity } from "./documentIdentity";
import type { Graph2DDocument, Graph2DDomain } from "./graph2dDocument";
import type { GraphReportResult, GraphReportSettings } from "./graph2dReportWorkspace";

export const GRAPH2D_SINGULARITY_LOOP_VERSION = "1";
export const GRAPH2D_SINGULARITY_LOOP_METHOD = "replay-singularity-then-native-signed-area-and-traversal-length";
export type GraphReportSingularityLoopLink = Readonly<{
  source: Graph2DDocument["identity"]; objectId: string; parentResultId: string; eventId: string; scanVersion: string;
  scanInterval: Graph2DDomain; scanTolerance: number; scanMaxEvaluations: number;
}>;
export type SingularityLoopChoice = Readonly<{ min: number; max: number; label: string }>;
const finite = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
const id = (v: unknown) => typeof v === "string" && v.length > 0 && v.length <= 160;

export function validateGraphReportSingularityLoopLink(link: GraphReportSingularityLoopLink): void {
  if (!link || !isDocumentIdentity(link.source) || !id(link.objectId) || !id(link.parentResultId) || !id(link.eventId) || !id(link.scanVersion) ||
    !link.scanInterval || !finite(link.scanInterval.min) || !finite(link.scanInterval.max) || link.scanInterval.min >= link.scanInterval.max ||
    typeof link.scanInterval.includeMin !== "boolean" || typeof link.scanInterval.includeMax !== "boolean" ||
    !finite(link.scanTolerance) || link.scanTolerance <= 0 || link.scanTolerance > .1 ||
    !Number.isInteger(link.scanMaxEvaluations) || link.scanMaxEvaluations < 32 || link.scanMaxEvaluations > 12000)
    throw new TypeError("Invalid linked singularity scan.");
}

/** Candidate traversals are explicit choices. A repeated-span endpoint pair is
 * not automatically a closed loop; the signed-area kernel rechecks closure. */
export function graph2DSingularityLoopChoices(event: ParametricSingularityEvent): readonly SingularityLoopChoice[] {
  const choices: SingularityLoopChoice[] = [];
  const add = (a: number,b: number,label:string) => {
    const min=Math.min(a,b),max=Math.max(a,b);
    if(choices.length<64 && finite(min) && finite(max) && min<max && !choices.some(c=>c.min===min&&c.max===max))
      choices.push({min,max,label});
  };
  if(event.kind==="retraced-segment" && event.intervals?.length===2){
    const [a,b]=event.intervals;
    if(event.orientation==="opposite") {
      add(a!.min,b!.max,"Out-and-back traversal"); add(a!.max,b!.min,"Inner paired endpoints");
    } else {
      add(a!.min,b!.min,"One repeated traversal"); add(a!.max,b!.max,"Later repeated traversal");
      add(a!.min,b!.max,"Full observed repeated span (closure checked)");
    }
  } else if(event.evidence==="numerically-supported" && ["transverse","tangential-touch","tangential-cross","mixed-branch-meeting","multibranch-meeting"].includes(event.kind)) {
    for(let i=0;i<event.parameters.length && choices.length<64;i++) for(let j=i+1;j<event.parameters.length && choices.length<64;j++)
      add(event.parameters[i]!,event.parameters[j]!,`Visit ${i+1} → ${j+1}`);
  }
  return choices;
}

export function prepareGraphReportSingularityLoop(document: Graph2DDocument, parent: GraphReportResult, eventId: string, choice: SingularityLoopChoice,
  settings: GraphReportSettings): GraphReportSettings {
  const event=graphReportSingularityEvents(document,parent).find(e=>e.id===eventId);
  if(!event || !graph2DSingularityLoopChoices(event).some(c=>c.min===choice.min&&c.max===choice.max))
    throw new Error("Select an eligible, current singularity visit pair or retrace interval.");
  const publication=parent.publication!.publication, p=publication.provenance.operation.parameters;
  const link:GraphReportSingularityLoopLink={source:document.identity,objectId:parent.objectId,parentResultId:parent.id,eventId,scanVersion:GRAPH2D_PARAMETRIC_SINGULARITIES_VERSION,
    scanInterval:publication.summary.interval as unknown as Graph2DDomain,scanTolerance:p.tolerance as number,scanMaxEvaluations:p.maxEvaluations as number};
  validateGraphReportSingularityLoopLink(link);
  return {...settings,min:choice.min,max:choice.max,closureTolerance:settings.closureTolerance??GRAPH2D_PARAMETRIC_CLOSURE_TOLERANCE,singularityLoop:link};
}

/** Worker-side replay validates the selected event against the exact authored
 * source and algorithm, rather than trusting modified saved table rows. Each
 * measurement has its own existing kernel sample budget; the original scan
 * replay uses its recorded raw-expression budget. */
export function analyzeGraph2DSingularityLoop(document:Graph2DDocument,objectId:string,s:GraphReportSettings) {
  const link=s.singularityLoop, ident=document.identity, interval={min:s.min,max:s.max}, start=Date.now();
  if(!link) throw new Error("Select a singularity visit pair before measuring.");
  validateGraphReportSingularityLoopLink(link);
  if(link.objectId!==objectId||link.source.id!==ident.id||link.source.revision!==ident.revision||link.source.structuralHash!==ident.structuralHash||
    link.scanVersion!==GRAPH2D_PARAMETRIC_SINGULARITIES_VERSION) throw new Error("Linked singularity is historical or belongs to a different source or algorithm. Recompute the scan and select a new pair.");
  const object=document.source.objects.find(o=>o.id===objectId);
  if(object?.kind!=="parametric") throw new Error("Linked loop measurement requires a parametric curve.");
  const a=analyzeGraph2DParametricSingularities({document,objectId,interval:link.scanInterval,tolerance:link.scanTolerance,maxEvaluations:link.scanMaxEvaluations});
  const event=a.events.find(z=>z.id===link.eventId);
  if(a.resultId!==link.parentResultId||!event||!graph2DSingularityLoopChoices(event).some(c=>c.min===interval.min&&c.max===interval.max))
    throw new Error("The recorded visit pair is not supported by this replayed singularity scan.");
  const variables=Object.fromEntries(document.source.variables.map(v=>[v.name,v.value]));
  const domainRisk=[object.xExpression.ast,object.yExpression.ast].some(ast=>graph2DExpressionPossibleDomainBoundary(ast,[interval.min,interval.max],variables,"t"));
  const closureTolerance=s.closureTolerance??GRAPH2D_PARAMETRIC_CLOSURE_TOLERANCE;
  // Do not integrate across a possible source gap. Closure itself is rechecked by area v2.
  const area=domainRisk?null:analyzeGraph2DParametricSignedArea({document,objectId,interval,tolerance:s.tolerance,closureTolerance,maxEvaluations:s.maxEvaluations});
  const length=area?.closureState==="closed-within-tolerance"?analyzeGraph2DParametricArcLength({document,objectId,interval,tolerance:s.tolerance,maxEvaluations:s.maxEvaluations}):null;
  const status=area?.status==="complete"&&length?.status==="complete"?"complete" as const:
    area?.status==="unsupported"?"unsupported" as const:"incomplete" as const;
  const versions={scan:GRAPH2D_PARAMETRIC_SINGULARITIES_VERSION,area:GRAPH2D_PARAMETRIC_SIGNED_AREA_VERSION,length:GRAPH2D_PARAMETRIC_ARC_LENGTH_ALGORITHM_VERSION};
  const source=a.publication.provenance.source, parameters={objectId,interval,link,tolerance:s.tolerance,closureTolerance,maxEvaluationsPerMeasurement:s.maxEvaluations,versions};
  const resultId=`graph2d.parametric-singularity-loop.${structuralHash({source,parameters,version:GRAPH2D_SINGULARITY_LOOP_VERSION}).slice(7)}`;
  const publication=createAnalysisResultEnvelope({resultId,status:status==="complete"?"numerical":status==="unsupported"?"unsupported":"heuristic",
    provenance:{source,operation:{type:"graph2d.parametric-singularity-loop",algorithm:GRAPH2D_SINGULARITY_LOOP_METHOD,algorithmVersion:GRAPH2D_SINGULARITY_LOOP_VERSION,parameters},
      numericContext:{precision:{binaryBits:53},tolerance:{absolute:s.tolerance}},engine:{name:"math3d-core",version:GRAPH2D_SINGULARITY_LOOP_VERSION},elapsedMs:Math.max(0,Date.now()-start)},
    summary:{status,interval,parent:{resultId:a.resultId,eventId:event.id,kind:event.kind,evidence:event.evidence,rawEvaluations:a.coverage.rawEvaluations,status:a.status},
      signedArea:area?{resultId:area.resultId,version:versions.area,status:area.status,value:area.value,errorEstimate:area.errorEstimate,closureState:area.closureState,closureResidual:area.closureResidual,closureTolerance,validation:area.validation,evaluations:area.evaluations}:null,
      traversalLength:length?{resultId:length.resultId,version:versions.length,status:length.status,value:length.value,errorEstimate:length.errorEstimate,validation:length.validation,evaluations:length.evaluations}:null},
    warnings:[`Linked to parent event ${event.id} (${event.kind}, ${event.evidence}) in ${a.resultId}; exact-source scan replay verified the selected interval.`,
      "Signed area is an oriented source integral, not geometric union area. Increasing t determines orientation; repeated loops count, opposite loops cancel. No artificial closing chord is inserted.",
      "Traversal length counts every traversal, including retracing. Each measurement has its own bounded kernel budget; scan replay uses the separate recorded budget. Numerical estimates are not certificates.",
      ...(domainRisk?["Possible source domain boundary: both linked measurements withheld."]:[]),
      ...(area?.publication.warnings??[]),...(length?.publication.warnings??[])],
    diagnostics:[...(domainRisk?[{code:"possible-domain-boundary",severity:"warning" as const,message:"The chosen parameter interval may contain a source gap."}]:[]),
      ...(area?.publication.diagnostics??[]).map(d=>({...d,code:`area-${d.code}`})),...(length?.publication.diagnostics??[]).map(d=>({...d,code:`length-${d.code}`}))],artifacts:[]});
  return {resultId,method:GRAPH2D_SINGULARITY_LOOP_METHOD,status,interval,event,area,length,publication};
}
