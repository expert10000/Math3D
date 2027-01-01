import { createAnalysisResultEnvelope, type AnalysisResultEnvelope } from "./analysisResults";
import { structuralHash, type CanonicalJsonValue } from "./documentIdentity";
import { viewerSourceFromDocument } from "./viewerProvenance";
import { comparisonSamplers, vectorField3DComparisonTransferKey,
  type VectorField3DComparisonPolicy, type VectorField3DComparisonTransfers } from "./vectorField3DComparison";
import type { VectorField3DDocument, VectorField3DClipBounds, VectorField3DOverlayRegion,
  FieldExplorerDifferenceSettings, FieldErrorPolicy } from "./vectorField3DDocument";
import { sampleVectorField3DSlice, type VectorField3DSliceArtifact } from "./vectorField3DSlices";
import { fieldExplorerDifferenceSlice } from "./fieldExplorerDifferenceSlice";
import { analyzeDifference, errorSample, summarizeErrors } from "./fieldDifferenceAnalysis";
import { evaluateGraph2DExpression } from "./mathExpressionRealAst";

export const FIELD_REGION = "vector3d.difference-region";
type Vec = readonly [number, number, number];
type Point = readonly [number, number];
type Channel = FieldExplorerDifferenceSettings["channel"];
export type FieldRegionRecipe = Readonly<{
  region: VectorField3DOverlayRegion; clip: VectorField3DClipBounds;
  channel: Channel; policy: FieldErrorPolicy; alignment: "native" | "overlap";
  line: readonly [Point, Point];
}>;

function planePoint(normal: number, fixed: number, point: Point): Vec {
  const values = [...point]; values.splice(normal, 0, fixed);
  return values as [number, number, number];
}

function setup(a: VectorField3DDocument, b: VectorField3DDocument, overlap: boolean,
  transfers: VectorField3DComparisonTransfers) {
  const domain = a.source.axes.map((axis, i) => [Math.max(axis.min, b.source.axes[i]!.min),
    Math.min(axis.max, b.source.axes[i]!.max)]) as unknown as VectorField3DComparisonPolicy["domain"];
  return comparisonSamplers(a, b, { frame: overlap ? "cartesian-aligned-overlap" : "cartesian-identical",
    grid: [2, 2, 2], units: "identical", coverage: "complete-or-withhold",
    interpolation: a.source.field.kind === "expressions" ? "analytic-direct" : "verified-volume-trilinear",
    ...(overlap ? { domain, resampling: "physical-overlap-grid" as const } : {}) }, transfers);
}

function channelValue(v: Vec, channel: Channel) {
  return channel === "magnitude" ? Math.hypot(...v) : v[{p:0,q:1,r:2}[channel]];
}

/** Difference between the fine stencil and one widened to adjacent source nodes.
 * This is an empirical resolution diagnostic, not a bound on the unknown field. */
export function interpolationSpread(nodes: number[], x: number, sample: (x: number) => Vec | null) {
  const hi = nodes.findIndex(v => v >= x);
  if (hi < 0 || x < nodes[0]!) return null;
  if (nodes[hi] === x) return 0;
  if (nodes.length < 3) return null;
  const left = nodes[Math.max(0, hi - 2)]!, right = nodes[Math.min(nodes.length - 1, hi + 1)]!;
  const a = sample(left), b = sample(right), fine = sample(x);
  if (!a || !b || !fine) return null;
  const f = (x - left) / (right - left);
  return Math.hypot(...fine.map((v, i) => v - ((1 - f) * a[i]! + f * b[i]!)));
}

/** Perturb B within the measured stencil radius, retaining numerator/denominator sensitivity. */
export function errorSensitivity(metric:FieldErrorPolicy["metric"], error:number, a:Vec,b:Vec,radius:number|null) {
  if(radius===null || !Number.isFinite(radius) || radius<0) return null;
  if(!radius) return [error,error] as const;
  const mb=Math.hypot(...b);
  if(metric==="angular"){
    if(mb<=radius)return null;
    const angle=Math.asin(radius/mb);
    return [Math.max(0,error-angle),Math.min(Math.PI,error+angle)] as const;
  }
  const normalized=metric==="normalized";
  const ratio=normalized || metric==="relative";
  const denominator=ratio ? mb+(normalized?Math.hypot(...a):0) : 1;
  const uncertainty=ratio?radius:0;
  if(denominator<=uncertainty)return null;
  const numerator=error*denominator;
  const low=Math.max(0,numerator-radius)/(denominator+uncertainty);
  const high=Math.min(normalized?1:Infinity,(numerator+radius)/(denominator-uncertainty));
  return Number.isFinite(low+high)?[low,high] as const:null;
}

export function overlapSlices(a: VectorField3DDocument, b: VectorField3DDocument,
  normal: 0 | 1 | 2, fixed: number, channel: Channel, transfers: VectorField3DComparisonTransfers) {
  const { domain, samplerB } = setup(a,b,true,transfers);
  if (!samplerB || fixed < domain[normal]![0]! || fixed > domain[normal]![1]!)
    throw new TypeError("Select an A plane within both verified volumes.");
  const base = sampleVectorField3DSlice(a, normal, fixed, transfers.a);
  const coords = base.coordinates.map((values, i) => {
    const bounds = domain[base.planeAxes[i]!]!;
    return values.filter(x => x >= bounds[0]! && x <= bounds[1]!);
  }) as [number[], number[]];
  if (coords.some(axis => axis.length < 2)) throw new TypeError("Insufficient A samples in the overlap.");
  const av: Vec[] = [], bv: Vec[] = [], spread: (number | null)[] = [];
  const nativeB: boolean[] = [];
  let interpolated = 0;
  for (const x of coords[0]) for (const y of coords[1]) {
    const point = planePoint(normal, fixed, [x,y]);
    const v = base.vectors![base.coordinates[0].indexOf(x) * base.shape[1] + base.coordinates[1].indexOf(y)];
    const w = samplerB.sample(point);
    if (!v || !w) throw new TypeError("Incomplete physical overlap.");
    av.push(v); bv.push(w);
    const offGrid = samplerB.axes.some((axis,i) => !axis.includes(point[i]!));
    nativeB.push(!offGrid);
    if (offGrid) interpolated++;
    const estimates = samplerB.axes.map((axis, i) => interpolationSpread(axis, point[i]!, t => {
      const p: [number,number,number] = [...point]; p[i] = t;
      return samplerB.sample(p);
    }));
    spread.push(estimates.includes(null) ? null : (estimates as number[]).reduce((sum,x) => sum+x,0));
  }
  const map = (source: VectorField3DDocument, vectors: Vec[]): VectorField3DSliceArtifact => {
    const values = vectors.map(v => channelValue(v,channel));
    return { source: viewerSourceFromDocument(source), fixedCoordinate: fixed, fixedUnit: base.fixedUnit,
      normalAxis: normal, planeAxes: base.planeAxes, planeUnits: base.planeUnits, coordinates: coords,
      shape: [coords[0].length,coords[1].length], evaluated: values.length, rejected: 0,
      values, vectors, channel, unit: base.unit, min: Math.min(...values), max: Math.max(...values) };
  };
  const left = map(a,av), right = map(b,bv);
  return { a:left, b:right, range:{ min:Math.min(left.min,right.min), max:Math.max(left.max,right.max) },
    interpolation: { native: av.length - interpolated, interpolated, spread, nativeB, requestedA: base.evaluated } };
}

export function areaReport(coordinates: readonly [readonly number[], readonly number[]],
  bounds: readonly [Point, Point], cells: readonly ({error:number|null} | null)[], threshold: number) {
  const widths = coordinates.map((axis,j) => axis.map((x,i) => {
    const [lo,hi] = bounds[j]!;
    const left = i ? (x + axis[i-1]!) / 2 : x;
    const right = i+1 < axis.length ? (x + axis[i+1]!) / 2 : x;
    return Math.max(0, Math.min(hi,right) - Math.max(lo,left));
  }));
  let area = 0, integral = 0, aboveArea = 0;
  cells.forEach((cell,i) => {
    const weight = widths[0]![Math.floor(i / coordinates[1].length)]! * widths[1]![i % coordinates[1].length]!;
    if (cell?.error == null || !weight) return;
    area += weight; integral += weight * cell.error;
    if (cell.error > threshold) aboveArea += weight;
  });
  const requested = (bounds[0][1]-bounds[0][0]) * (bounds[1][1]-bounds[1][0]);
  if (![area,integral,requested].every(Number.isFinite) || !(area > 0) || requested <= 0)
    throw new RangeError("No finite area to integrate.");
  return { area, requested, integral, weightedMean: integral / area, aboveArea };
}

export function transectPoint(line: FieldRegionRecipe["line"], t: number): Point {
  return [0,1].map(i => (1-t)*line[0][i]! + t*line[1][i]!) as [number,number];
}

export function createFieldRegionStudy(a: VectorField3DDocument, b: VectorField3DDocument,
  recipe: FieldRegionRecipe, transfers: VectorField3DComparisonTransfers = {}) {
  const { region, policy, channel, clip, line, alignment } = recipe;
  const { normalAxis: normal, fixedCoordinate: fixed, bounds } = region;
  if (!region.visible || !["native","overlap"].includes(alignment) ||
      !["absolute","vector","angular","relative","normalized"].includes(policy.metric) ||
      !["magnitude","p","q","r"].includes(channel) || ![0,1,2].includes(normal) ||
      !Number.isFinite(fixed) || clip.length !== 3 || bounds.length !== 2 ||
      [...clip,...bounds].some(r => r.length !== 2 || !r.every(Number.isFinite) || r[0]>=r[1]) ||
      line.length !== 2 || line.some(p => p.length !== 2 || !p.every(Number.isFinite)))
    throw new TypeError("Invalid field region recipe.");
  const overlap = alignment === "overlap";
  const { samplerA, samplerB } = setup(a,b,overlap,transfers);
  const pair = overlap ? overlapSlices(a,b,normal,fixed,channel,transfers) : {
    a: sampleVectorField3DSlice(a,normal,fixed,transfers.a),
    b: sampleVectorField3DSlice(b,normal,fixed,transfers.b), interpolation: null };
  const slice = fieldExplorerDifferenceSlice(pair.a,pair.b,channel);
  const units = slice.planeAxes.map(i => a.source.axes[i]!.unit);
  if (units[0] !== units[1]) throw new TypeError("Transect length requires equal plane units.");
  const analysis = analyzeDifference(slice,policy,clip,region);
  if (!analysis.summary) throw new TypeError("No eligible region samples.");
  const clipped = bounds.map(([l,h],i) => {
    const c = clip[slice.planeAxes[i]!]!;
    return [Math.max(l,c[0]),Math.min(h,c[1])];
  }) as [[number,number],[number,number]];
  // Integrate clipped control volumes even when the generating node is just outside the ROI.
  const full = analyzeDifference(slice,policy,a.source.axes.map(v=>[v.min,v.max]) as unknown as VectorField3DClipBounds,null);
  const area = areaReport(slice.coordinates,clipped,full.cells,policy.threshold);
  const length = Math.hypot(line[1][0]-line[0][0],line[1][1]-line[0][1]);
  if (!Number.isFinite(length) || !length) throw new RangeError("Choose distinct transect endpoints.");
  const sample = (doc: VectorField3DDocument, sampler: typeof samplerA, p: Vec): Vec | null => {
    if (sampler) return sampler.sample(p);
    if (doc.source.field.kind !== "expressions" || p.some((v,i) =>
      v < doc.source.axes[i]!.min || v > doc.source.axes[i]!.max)) return null;
    const values = doc.source.field.components.map(c => evaluateGraph2DExpression(c.ast,
      {x:p[0],y:p[1],z:p[2]}, {maxEvaluations:256}));
    return values.every(v => v.ok) ? values.map(v => v.ok ? v.value : NaN) as [number,number,number] : null;
  };
  const rows = Array.from({length:16},(_,i) => {
    const point = planePoint(normal,fixed,transectPoint(line,i/15));
    const u = sample(a,samplerA,point), v = sample(b,samplerB,point);
    const delta = u && v ? u.map((x,j)=> x-v[j]!) as [number,number,number] : null;
    const y = u && v && delta && !point.some((x,j)=>x<clip[j]![0] || x>clip[j]![1]) ?
      errorSample(policy.metric,channelValue(delta,channel),u,v) : null;
    return { x:length*(i/15), y:Number.isFinite(y) ? y : null };
  });
  const sensitivity = pair.interpolation?.spread.filter((_,i)=>analysis.cells[i]?.error != null);
  const maxSpread = sensitivity && !sensitivity.includes(null) ? Math.max(...sensitivity as number[]) : null;
  const intervals = pair.interpolation && analysis.cells.flatMap((cell,i)=>cell?.error==null?[]:
    [errorSensitivity(policy.metric,cell.error,slice.live[i]!,slice.baseline[i]!,pair.interpolation!.spread[i]!)]);
  const uncertainty = intervals && !intervals.includes(null) ? ([0,1] as const).map(j=>{
    const report=summarizeErrors(intervals.map(range=>range![j]),policy.threshold)!;
    return {rms:report.rms,exceed:report.exceed};
  }) : null;
  const summary = { uncertainty, state:"complete", ...analysis.summary, missing:analysis.missing, unit:analysis.unit,
    area, areaUnit:units[0]+"²", maxSpread, spreadUnit:slice.unit,
    profile:{axis:{name:"distance", unit:units[0],min:0,max:length},unit:analysis.unit,rows},
    verification:{a:transfers.a ? vectorField3DComparisonTransferKey(transfers.a) : null,
      b:transfers.b ? vectorField3DComparisonTransferKey(transfers.b) : null} } as unknown as Record<string,CanonicalJsonValue>;
  const source = viewerSourceFromDocument(a);
  const parameters = { secondSource:viewerSourceFromDocument(b), recipe, summaryHash:structuralHash(summary) } as unknown as Record<string,CanonicalJsonValue>;
  return createAnalysisResultEnvelope({ resultId:"field-region:"+structuralHash({source,parameters}).slice(7),
    status:"numerical", provenance:{source,operation:{type:FIELD_REGION,algorithm:"sample-control-volumes",
      algorithmVersion:"1",parameters},numericContext:{precision:{binaryBits:53}},
      engine:{name:"Math3D Field Explorer",version:"1"},elapsedMs:0},summary,warnings:[],diagnostics:[],artifacts:[] });
}

export function compareFieldRegions(a: AnalysisResultEnvelope,b: AnalysisResultEnvelope) {
  const read = (r: AnalysisResultEnvelope) => r.provenance.operation.parameters.recipe as unknown as FieldRegionRecipe;
  const x = read(a), y = read(b);
  if ([a,b].some(r=>r.provenance.operation.type!==FIELD_REGION) ||
      x.region.normalAxis!==y.region.normalAxis || x.region.fixedCoordinate!==y.region.fixedCoordinate ||
      x.policy.metric!==y.policy.metric || x.channel!==y.channel || x.alignment!==y.alignment ||
      a.summary.unit!==b.summary.unit || a.summary.areaUnit!==b.summary.areaUnit ||
      x.region.bounds.some(([lo,hi],i)=>lo>=y.region.bounds[i]![1] || hi<=y.region.bounds[i]![0]))
    throw new TypeError("Choose overlapping regions on one plane with compatible measures and units.");
  const mean = (r: AnalysisResultEnvelope) => (r.summary.area as {weightedMean:number}).weightedMean;
  return mean(a)-mean(b);
}
