import { graph2DWorldToScreen, resolveGraph2DViewport, type Graph2DViewport, type Graph2DScreenSize } from "./graph2dViewport";
import type { Graph2DDocument, Graph2DDomain } from "./graph2dDocument";
import type { GraphReportResult } from "./graph2dReportWorkspace";
import { GRAPH2D_PARAMETRIC_SINGULARITIES_VERSION, type ParametricSingularityEvent } from "./graph2dParametricSingularities";
import { createBoundedParametricEvaluator, parametricNorm, type ParametricPoint } from "./graph2dParametricJets";
import { structuralHash } from "./documentIdentity";

const kinds = ["transverse", "tangential-touch", "tangential-cross", "ordinary-cusp", "higher-cusp", "stationary", "stationary-endpoint", "retraced-segment", "mixed-branch-meeting", "multibranch-meeting", "unresolved"];
const finite = (n: unknown): n is number => typeof n === "number" && Number.isFinite(n);
const point = (p: unknown): p is ParametricPoint => !!p && typeof p === "object" && finite((p as ParametricPoint).x) && finite((p as ParametricPoint).y);
const range = (p: unknown): p is { min: number; max: number } => !!p && typeof p === "object" && finite((p as Graph2DDomain).min) && finite((p as Graph2DDomain).max) && (p as Graph2DDomain).min <= (p as Graph2DDomain).max;
const admitted = (d: Graph2DDomain, t: number) => t >= d.min && t <= d.max && (t !== d.min || d.includeMin) && (t !== d.max || d.includeMax);

/** Only current, versioned, source-linked native evidence may drive an inspection.
 * A generic saved envelope is not trusted to have a valid operation-specific payload. */
export function graphReportSingularityEvents(document: Graph2DDocument, result: GraphReportResult): readonly ParametricSingularityEvent[] {
  const identity = document.identity, p = result.publication?.publication, o = document.source.objects.find(z => z.id === result.objectId);
  if (result.operation !== "parametric-singularities" || o?.kind !== "parametric" ||
    result.source.id !== identity.id || result.source.revision !== identity.revision || result.source.structuralHash !== identity.structuralHash ||
    !p || p.resultId !== result.id || p.status === "cancelled" ||
    p.provenance.source.documentId !== identity.id || p.provenance.source.revision !== identity.revision || p.provenance.source.structuralHash !== identity.structuralHash ||
    p.provenance.operation.type !== "graph2d.parametric-singularities" || p.provenance.operation.algorithmVersion !== GRAPH2D_PARAMETRIC_SINGULARITIES_VERSION ||
    p.provenance.operation.parameters.objectId !== o.id) return [];
  const events = p.summary.events, d = p.summary.interval as unknown as Graph2DDomain;
  if (!Array.isArray(events) || events.length > 32 || !range(d) || d.min >= d.max || typeof d.includeMin !== "boolean" || typeof d.includeMax !== "boolean" ||
    d.min < o.domain.min || d.max > o.domain.max || d.includeMin && d.min === o.domain.min && !o.domain.includeMin || d.includeMax && d.max === o.domain.max && !o.domain.includeMax) return [];
  const checked: ParametricSingularityEvent[] = [];
  for (const raw of events) {
    const e = raw as unknown as ParametricSingularityEvent;
    if (!e || typeof e !== "object" || typeof e.id !== "string" || e.id.length > 160 || !kinds.includes(e.kind) ||
      !["numerically-supported", "candidate"].includes(e.evidence) || !Array.isArray(e.parameters) || e.parameters.length > 256 ||
      !e.parameters.every((t, i) => finite(t) && admitted(d, t) && (i === 0 || t > e.parameters[i-1]!)) ||
      e.point !== null && !point(e.point) || e.residual !== null && (!finite(e.residual) || e.residual < 0) ||
      !Array.isArray(e.diagnostics) || !e.diagnostics.every(s => typeof s === "string") ||
      e.limitingTangent !== undefined && !point(e.limitingTangent) ||
      e.stationaryParameter !== undefined && !e.parameters.includes(e.stationaryParameter) ||
      e.intervals !== undefined && (!Array.isArray(e.intervals) || e.intervals.length > 2 || !e.intervals.every(r => range(r) && r.min >= d.min && r.max <= d.max)) ||
      (e.kind === "retraced-segment" ? e.point !== null || e.parameters.length !== 0 || e.intervals?.length !== 2 ||
        !e.intervals.every(r => r.min < r.max) || !["same", "opposite"].includes(e.orientation ?? "") || !finite(e.mappingOffset)
        : !point(e.point) || !e.parameters.length)) return [];
    // The event hash binds the entire native observation (including jets and intervals).
    const { id, ...event } = e;
    try { if (id !== `singularity-${structuralHash({ resultId: result.id, event }).slice(7)}` || checked.some(z => z.id === id)) return []; } catch { return []; }
    checked.push(e);
  }
  return checked;
}

export type SingularityBranchInspection = Readonly<{
  event: ParametricSingularityEvent; branchIndex: number; parameter: number | null; point: ParametricPoint | null;
  velocity: ParametricPoint | null; speed: number | null; tangent: ParametricPoint | null; tangentKind: "regular" | "limiting" | "unavailable";
  curvature: number | null; method: string; evaluations: number;
  paths: readonly { branch: number; points: readonly ParametricPoint[] }[];
}>;

/** Separate bounded, source-local display probe. It does not alter the published event
 * or classify a previously unresolved singularity. Paths are samples, not proof. */
export function inspectGraphReportSingularity(document: Graph2DDocument, result: GraphReportResult, eventId: string, branchIndex = 0): SingularityBranchInspection | null {
  const event = graphReportSingularityEvents(document, result).find(e => e.id === eventId);
  const object = document.source.objects.find(o => o.id === result.objectId);
  if (!event || object?.kind !== "parametric" || !document.display.objects.find(o => o.objectId === object.id)?.visible) return null;
  const interval = result.publication!.publication.summary.interval as unknown as Graph2DDomain;
  const count = event.kind === "retraced-segment" ? 2 : event.parameters.length;
  if (!Number.isInteger(branchIndex) || branchIndex < 0 || branchIndex >= count) return null;
  const e = createBoundedParametricEvaluator({ object, interval, variables: Object.fromEntries(document.source.variables.map(v => [v.name, v.value])), maxEvaluations: 256 });
  const selected = event.kind === "retraced-segment" ? event.intervals![branchIndex]! : null;
  const parameter = selected ? selected.min + (selected.max - selected.min) / 2 : event.parameters[branchIndex]!;
  const p = e.point(parameter), stationary = event.parameters.length === 1 || event.stationaryParameter === parameter;
  const v = e.jet(parameter, 1), a = e.jet(parameter, 2), speed = v.value && parametricNorm(v.value);
  const regular = (event.evidence === "numerically-supported" || event.kind === "retraced-segment") && !stationary && !!v.value && speed !== null && Number.isFinite(speed) && speed > Math.max(0, v.estimatedError ?? 0);
  // Cusp limiting line comes from the classified event, never from dividing zero velocity.
  const limiting = stationary ? event.limitingTangent ?? null : null;
  const tangent = regular ? { x: v.value!.x / speed!, y: v.value!.y / speed! } : limiting;
  const k = regular && a.value ? (v.value!.x / speed! * a.value.y - v.value!.y / speed! * a.value.x) / speed! / speed! : null;
  const paths: { branch: number; points: ParametricPoint[] }[] = [];
  const addRange = (branch: number, min: number, max: number, cells: number) => {
    let path: ParametricPoint[] = [], previous: number | null = null;
    const flush = () => { if (path.length > 1) paths.push({branch, points:path}); path = []; previous = null; };
    for (let i=0; i<=cells; i++) {
      const t = i === cells ? max : min + (max-min)*i/cells, q = e.point(t);
      if (!q) { flush(); continue; }
      if (previous !== null && !e.domainIsSafe(previous, t)) flush();
      path.push(q); previous=t;
    }
    flush();
  };
  if (event.kind === "retraced-segment") event.intervals!.forEach((r, i) => addRange(i, r.min, r.max, 40));
  else {
    const span = (interval.max - interval.min) * .025;
    addRange(branchIndex, Math.max(interval.min, parameter-span), Math.min(interval.max, parameter+span), 24);
  }
  return { event, branchIndex, parameter, point:p, velocity:v.value, speed: finite(speed) ? speed : null,
    tangent, tangentKind:regular ? "regular" : limiting ? "limiting" : "unavailable", curvature:finite(k) ? k : null,
    method:v.method, evaluations:e.rawEvaluations, paths };
}

/** Screen tangent of the world-space line at its anchor, including the Jacobian
 * of log10 axes. Invalid log positions or degenerate directions are withheld. */
export function projectSingularityTangent(viewport: Graph2DViewport, size: Graph2DScreenSize, at: ParametricPoint, direction: ParametricPoint): { anchor: ParametricPoint; unit: ParametricPoint } | null {
  try {
    const v = resolveGraph2DViewport(viewport, size), anchor = graph2DWorldToScreen(v, size, at);
    if (!point(anchor)) return null;
    const derivative = (axis: "x" | "y") => {
      const min = v[axis === "x" ? "xMin" : "yMin"], max = v[axis === "x" ? "xMax" : "yMax"];
      const log = v[axis === "x" ? "xScale" : "yScale"] === "log10";
      return log ? direction[axis]/at[axis]/Math.LN10/(Math.log10(max)-Math.log10(min)) : direction[axis]/(max-min);
    };
    const x = derivative("x")*size.width, y = -derivative("y")*size.height, norm = Math.hypot(x,y);
    return Number.isFinite(norm) && norm > 0 ? {anchor,unit:{x:x/norm,y:y/norm}} : null;
  } catch { return null; }
}

export type BranchObservation = {
  source:Graph2DDocument["identity"]; objectId:string; algorithm:"Graph"|"Curves";
  id:string; tA:number; tB:number; x:number; y:number; residual:number;
};

/** Observations retain their own residuals. A match never upgrades the native classifier. */
export function reconcileGraphContacts(document:Graph2DDocument,scan:GraphReportResult,
  reports:readonly GraphReportResult[],contacts:readonly BranchObservation[]=[]){
  const events=graphReportSingularityEvents(document,scan);
  const observations:BranchObservation[]=[...contacts];
  for(const r of reports){
    if(r.operation!=="parametric-self-crossings"||r.objectId!==scan.objectId)continue;
    r.rows.forEach(([tA,tB,x,y,residual],i)=>{
      if(finite(tA)&&finite(tB)&&finite(x)&&finite(y)&&finite(residual))
        observations.push({source:r.source,objectId:r.objectId,algorithm:"Graph",id:r.id+"."+i,tA,tB,x,y,residual});
    });
  }
  const span=scan.settings.max-scan.settings.min;
  const epsilon=1e-7*span,tol=Math.min(1e-5,scan.settings.tolerance);
  return events.map(event=>{
    const visits=event.parameters.map((t,i)=>({t,id:event.id+"."+i}));
    const pairs=new Map<string,{first:string;second:string;evidence:BranchObservation[]}>();
    const locate=(t:number)=>{
      const matches=visits.filter(v=>Math.abs(v.t-t)<=epsilon);
      return matches.length===1?matches[0]:null;
    };
    for(const o of observations){
      if(!event.point||o.source.id!==document.identity.id||o.source.revision!==document.identity.revision||
         o.source.structuralHash!==document.identity.structuralHash||o.objectId!==scan.objectId||
         !(o.residual>=0&&o.residual<=tol)||!(Math.hypot(o.x-event.point.x,o.y-event.point.y)<=tol))continue;
      const a=locate(Math.min(o.tA,o.tB)),b=locate(Math.max(o.tA,o.tB));
      if(!a||!b||a===b)continue;
      const key=a.id+"/"+b.id;
      const pair=pairs.get(key)??{first:a.id,second:b.id,evidence:[] as BranchObservation[]};
      if(!pair.evidence.some(e=>e.id===o.id&&e.algorithm===o.algorithm))pair.evidence.push(o);
      pairs.set(key,pair);
    }
    return {event,visits,pairs:[...pairs.values()]};
  });
}
