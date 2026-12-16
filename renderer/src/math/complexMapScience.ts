import { C, add, sub, mul, div, scale, abs, sqrt, type Complex } from './complex';
import { createComplexMapInspector, type MapValue } from './complexMapInspection';
import { getComplexMapBranches, complexMapTriangleTouchesCut } from './complexMapBranches';
import { findComplexMapPreimages } from './complexMapInverse';
import { inspectRationalFunction, type RationalInspection } from './rationalInspector';
import type { ComplexMapSweepSpec } from './complexMapSweep';

export const complexText = (z: Complex, digits=5) => `${Number(z.re.toPrecision(digits))} ${z.im<0?'−':'+'} ${Number(Math.abs(z.im).toPrecision(digits))}i`;
export type ComplexFunction = (z: Complex) => Complex | null;
export const mapFunction = (spec: ComplexMapSweepSpec): ComplexFunction => {
  const inspector=createComplexMapInspector(spec);return z=>inspector.evaluate(z.re,z.im)?.value??null;
};
export function localComplexAnalysis(fn:ComplexFunction,z:Complex){
  const h=1e-4*(1+abs(z));
  const derivative=(step:number)=>{
    const samples=[fn(add(z,C(step))),fn(sub(z,C(step))),fn(add(z,C(0,step))),fn(sub(z,C(0,step)))];
    if(samples.some(p=>!p))return null;
    const dx=scale(sub(samples[0]!,samples[1]!),1/(2*step)),dy=scale(sub(samples[2]!,samples[3]!),1/(2*step));
    return {dx,dy,fz:C((dx.re+dy.im)/2,(dx.im-dy.re)/2),cr:Math.hypot(dx.re-dy.im,dx.im+dy.re)/(1+abs(dx)+abs(dy)),jacobian:dx.re*dy.im-dx.im*dy.re};
  };
  const coarse=derivative(h),fine=derivative(h/2);if(!coarse||!fine)return null;
  const agreement=abs(sub(coarse.fz,fine.fz))/(1+abs(fine.fz));
  return {...fine,agreement,scale:abs(fine.fz),rotation:Math.atan2(fine.fz.im,fine.fz.re),conformal:fine.cr<1e-5&&agreement<1e-4&&abs(fine.fz)>1e-7};
}
export type ContourConfig = {kind:'circle'|'rectangle'|'polygon';center:Complex;radius:number;vertices:Complex[];deformation:number;translation:Complex;scale:number};
export const DEFAULT_CONTOUR:ContourConfig={kind:'circle',center:C(),radius:1,vertices:[C(-1,-1),C(1,-1),C(0,1)],deformation:0,translation:C(1),scale:1};

export function contourFrame(config:ContourConfig,t=config.deformation) {
  const stretch=1+(config.scale-1)*t;
  return {center:add(config.center,scale(config.translation,t)),radius:config.radius*stretch,stretch};
}

type CircleGeometry = { center: Complex; radius: number };

function circleTurnsAround(circle: CircleGeometry, point: Complex, uncertainty = 0) {
  const radius = Math.abs(circle.radius);
  const offset = abs(sub(point, circle.center)) - radius;
  return Math.abs(offset) < 1e-5 * (1 + radius) + uncertainty ? null : offset < 0 ? 1 : 0;
}

const circleOffset = (radius:number,fraction:number) => {
  const angle=fraction*2*Math.PI;
  return C(radius*Math.cos(angle),radius*Math.sin(angle));
};

function contourSampler(config:ContourConfig,t=config.deformation) {
  const {center,radius,stretch}=contourFrame(config,t);
  if(config.kind==='circle')return { edges:1, pointAt:(_:number,fraction:number) => add(center,circleOffset(radius,fraction)) };
  const vertices=config.kind==='rectangle'?[C(-radius,-radius),C(radius,-radius),C(radius,radius),C(-radius,radius)].map(z=>add(center,z)):config.vertices.map(z=>add(center,scale(sub(z,config.center),stretch)));
  if(vertices.length<3)return null;
  return { edges:vertices.length, pointAt:(edge:number,fraction:number) =>
    add(vertices[edge],scale(sub(vertices[(edge+1)%vertices.length],vertices[edge]),fraction)) };
}

export function contourPath(config:ContourConfig,samples=128,t=config.deformation){
  const sampler=contourSampler(config,t);
  if(!sampler)return [];
  const divisions=Math.ceil(samples/sampler.edges);
  const path:Complex[]=[];
  for(let edge=0;edge<sampler.edges;edge++){
    for(let i=0;i<divisions;i++)path.push(sampler.pointAt(edge,i/divisions));
  }
  path.push(config.kind==='circle'?sampler.pointAt(0,1):path[0]);
  return path;
}
export function windingOfPath(path:readonly Complex[],center=C()){
  if(path.length<4||abs(sub(path[0],path.at(-1)!))>1e-8)return null;
  let total=0;
  for(let i=1;i<path.length;i++){
    const a=sub(path[i-1],center),b=sub(path[i],center);if(Math.min(abs(a),abs(b))<1e-8)return null;
    const delta=Math.atan2(a.re*b.im-a.im*b.re,a.re*b.re+a.im*b.im);if(Math.abs(delta)>Math.PI*.8)return null;total+=delta;
  }
  const turns=total/(2*Math.PI),integer=Math.round(turns);return Math.abs(turns-integer)<1e-5?integer:null;
}

const INITIAL_WINDING_STEPS = 128;
const MAX_WINDING_STEPS_PER_GRID = 8192;
const MAX_WINDING_SAMPLES = 32768;
const MAX_WINDING_PHASE_STEP = Math.PI/3;
const WINDING_RELATIVE_ZERO_TOLERANCE = 1e-8;
const WINDING_SUBTRACTION_TOLERANCE = 64 * Number.EPSILON;
const GOLDEN_ANGLE = Math.PI*(3-Math.sqrt(5));
const componentMagnitude = (z: Complex) => Math.max(Math.abs(z.re), Math.abs(z.im));

type WindingIssue = 'open' | 'algebraic' | 'pole' | 'cut' | 'undefined' | 'near-zero' | 'phase-budget';
type ContourWinding = { winding:number|null; windingIssue:WindingIssue|null; windingSamples:number };
const unresolvedWinding = (windingIssue:WindingIssue,windingSamples=0):ContourWinding =>
  ({winding:null,windingIssue,windingSamples});

function estimateContourWinding(config:ContourConfig,fn:ComplexFunction,touchesCut:(a:Complex,b:Complex)=>boolean,
  target?:Complex,maxSamples=MAX_WINDING_SAMPLES):ContourWinding {
  const sampler=contourSampler(config);
  if(!sampler)return unresolvedWinding('open');
  const targetMagnitude = target ? componentMagnitude(target) : 0;
  let samples=0;
  const measureGrid = (divisions:number,staggered:boolean) => {
    const start=sampler.pointAt(0,0);
    let previous=start,firstPhase=0,lastPhase=0,total=0,maxStep=0;
    let nearest=Infinity, farthest=0;
    let firstResidual:Complex|undefined, previousResidual:Complex|undefined, nearTarget=false;
    const checkSpan = (a:Complex|undefined,b:Complex|undefined) => {
      // Small phase steps alone can miss contact at an even-multiplicity zero.
      if (!target || !a || !b || nearTarget) return;
      const spanScale = Math.max(componentMagnitude(a), componentMagnitude(b));
      const ar = a.re / spanScale, ai = a.im / spanScale, br = b.re / spanScale, bi = b.im / spanScale;
      if (Math.min(Math.hypot(ar, ai), Math.hypot(br, bi)) <= Math.hypot(ar - br, ai - bi)) nearTarget=true;
    };
    const accumulate = (phase:number) => {
      const difference=phase-lastPhase;
      const step=Math.atan2(Math.sin(difference),Math.cos(difference));
      maxStep=Math.max(maxStep,Math.abs(step));
      total+=step;
      lastPhase=phase;
    };
    for(let edge=0;edge<sampler.edges;edge++){
      for(let i=0;i<divisions;i++){
        // Keep polygon corners on both grids and vary interior spacing on the second.
        // Two nested uniform grids can agree on the same aliased count.
        const offset=staggered&&i>0 ? .23*Math.sin(i*GOLDEN_ANGLE) : 0;
        const z=sampler.pointAt(edge,(i+offset)/divisions);
        const image=fn(z);
        samples++;
        if(!image||!Number.isFinite(image.re)||!Number.isFinite(image.im))return {issue:'undefined'} as const;
        const residual = target ? sub(image, target) : image;
        const distance = componentMagnitude(residual);
        if (!Number.isFinite(distance)) return {issue:'undefined'} as const;
        // A tiny residual against a large common offset can be dominated by rounding in f(z) - target.
        if (distance === 0 || (targetMagnitude > 0 &&
          distance / Math.max(componentMagnitude(image), targetMagnitude) <= WINDING_SUBTRACTION_TOLERANCE)) {
          return {issue:'near-zero'} as const;
        }
        nearest = Math.min(nearest, distance);
        farthest = Math.max(farthest, distance);
        const phase=Math.atan2(residual.im,residual.re);
        if(edge===0&&i===0){firstPhase=lastPhase=phase;firstResidual=residual;}
        else{
          if(touchesCut(previous,z))return {issue:'cut'} as const;
          checkSpan(previousResidual,residual);
          accumulate(phase);
        }
        previous=z;
        previousResidual=residual;
      }
    }
    if(touchesCut(previous,start))return {issue:'cut'} as const;
    if (nearest / farthest < WINDING_RELATIVE_ZERO_TOLERANCE) return {issue:'near-zero'} as const;
    checkSpan(previousResidual,firstResidual);
    accumulate(firstPhase);
    const turns=total/(2*Math.PI),integer=Math.round(turns);
    const winding=!nearTarget&&maxStep<=MAX_WINDING_PHASE_STEP&&Math.abs(turns-integer)<1e-5 ? integer||0 : null;
    return {winding,issue:null} as const;
  };
  for(let divisions=Math.ceil(INITIAL_WINDING_STEPS/sampler.edges);
    (divisions+1)*sampler.edges<=MAX_WINDING_STEPS_PER_GRID &&
      samples+(2*divisions+1)*sampler.edges<=maxSamples;
    divisions*=2){
    const regular=measureGrid(divisions,false);
    if(regular.issue)return unresolvedWinding(regular.issue,samples);
    const staggered=measureGrid(divisions+1,true);
    if(staggered.issue)return unresolvedWinding(staggered.issue,samples);
    if(regular.winding!==null&&regular.winding===staggered.winding){
      return {winding:regular.winding,windingIssue:null,windingSamples:samples};
    }
  }
  return unresolvedWinding('phase-budget',samples);
}

export const MAX_PREIMAGE_POLYGON_VERTICES = 64;
export type PreimageRegion = ({ kind: 'circle' } & CircleGeometry) | { kind: 'polygon'; vertices: readonly Complex[] };
type ContourPreimageCount = ContourWinding & {
  poleMultiplicity: number | null;
  excludedHoleMultiplicity: number | null;
  count: number | null;
  issue?: string;
};
type PreimageBoundary = {
  contour: ContourConfig;
  bounds: Pick<ComplexMapSweepSpec, 'uMin' | 'uMax' | 'vMin' | 'vMax'>;
  turnsAround: (point: Complex, uncertainty?: number) => number | null;
};
const POLYGON_GEOMETRY_TOLERANCE = 1e-12;
const cross = (a: Complex, b: Complex) => a.re * b.im - a.im * b.re;

function polygonSegmentsMeet(a: Complex, b: Complex, c: Complex, d: Complex) {
  const tolerance = POLYGON_GEOMETRY_TOLERANCE;
  const overlapping = (a: number, b: number, c: number, d: number) =>
    Math.min(Math.max(a, b), Math.max(c, d)) + tolerance >= Math.max(Math.min(a, b), Math.min(c, d));
  if (!overlapping(a.re, b.re, c.re, d.re) || !overlapping(a.im, b.im, c.im, d.im)) return false;
  const straddles = (x: number, y: number) =>
    !(x > tolerance && y > tolerance) && !(x < -tolerance && y < -tolerance);
  return straddles(cross(sub(b, a), sub(c, a)), cross(sub(b, a), sub(d, a)))
    && straddles(cross(sub(d, c), sub(a, c)), cross(sub(d, c), sub(b, c)));
}

function polygonPreimageBoundary(vertices: readonly Complex[]): PreimageBoundary | string {
  const real = vertices.map(point => point.re), imaginary = vertices.map(point => point.im);
  const left = Math.min(...real), bottom = Math.min(...imaginary);
  const right = Math.max(...real), top = Math.max(...imaginary);
  const extent = Math.max(right - left, top - bottom);
  if (!(extent > 0) || !Number.isFinite(extent)) return 'The saved polygon has a degenerate or nonfinite extent.';
  const translate = (point: Complex) => C((point.re - left) / extent, (point.im - bottom) / extent);
  const points = vertices.map(translate);
  const closed = [...points, points[0]];
  if (points.some((point, i) => abs(sub(closed[i + 1], point)) <= POLYGON_GEOMETRY_TOLERANCE)) {
    return 'The saved polygon has a zero-length or unresolved edge.';
  }
  const contactIssue = 'The saved polygon crosses or touches itself.';
  let twiceArea = 0;
  for (let i = 0; i < points.length; i++) {
    const a = closed[i], b = closed[i + 1], next = points[(i + 2) % points.length];
    const back = sub(a, b), forward = sub(next, b);
    // Adjacent edges may share their endpoint, but they must not retrace each other.
    if (Math.abs(cross(back, forward)) <= POLYGON_GEOMETRY_TOLERANCE
      && back.re * forward.re + back.im * forward.im > 0) return contactIssue;
    for (let j = i + 2; j < points.length; j++) {
      if (i === 0 && j === points.length - 1) continue;
      if (polygonSegmentsMeet(a, b, closed[j], closed[j + 1])) return contactIssue;
    }
    twiceArea += cross(a, b);
  }
  if (Math.abs(twiceArea) <= POLYGON_GEOMETRY_TOLERANCE) return 'The saved polygon has no numerically resolved area.';

  const poleTolerance = 1e-5 + 1e-5 / extent;
  const turnsAround = (point: Complex, uncertainty = 0) => {
    const p = translate(point);
    if (!Number.isFinite(p.re) || !Number.isFinite(p.im)) return 0;
    const tolerance = poleTolerance + uncertainty / extent;
    if (p.re < -tolerance || p.re > 1 + tolerance || p.im < -tolerance || p.im > 1 + tolerance) return 0;
    if (distanceToContourSegments(p, closed) < tolerance) return null;
    let inside = false;
    for (let i = 0; i < points.length; i++) {
      const a = closed[i], b = closed[i + 1];
      if ((a.im > p.im) !== (b.im > p.im) && p.re < a.re + (b.re - a.re) * ((p.im - a.im) / (b.im - a.im))) inside = !inside;
    }
    return inside ? 1 : 0;
  };
  const counterclockwise = twiceArea < 0 ? [...vertices].reverse() : [...vertices];
  return {
    contour: { ...DEFAULT_CONTOUR, kind: 'polygon', vertices: counterclockwise },
    bounds: { uMin: left, uMax: right, vMin: bottom, vMax: top },
    turnsAround,
  };
}

function preparePreimageBoundary(spec: ComplexMapSweepSpec, region: PreimageRegion, target: Complex): PreimageBoundary | string {
  if (spec.mapMode !== 'standard' || spec.algebraicEquation || spec.inputMode !== 'fz') {
    return 'Preimage counts require a standard rational function f(z).';
  }
  if (![target.re, target.im].every(Number.isFinite)) return 'Choose a finite target.';
  if (![spec.uMin, spec.uMax, spec.vMin, spec.vMax].every(Number.isFinite)) {
    return 'Build a map with a finite domain.';
  }
  const inDomain = (re: number, im: number) => re >= Math.min(spec.uMin, spec.uMax) && re <= Math.max(spec.uMin, spec.uMax)
    && im >= Math.min(spec.vMin, spec.vMax) && im <= Math.max(spec.vMin, spec.vMax);
  if (region.kind === 'circle') {
    const { center, radius } = region;
    if (![center.re, center.im, radius].every(Number.isFinite) || radius <= 0) {
      return 'Choose a saved circle with a finite center and positive radius.';
    }
    const bounds = { uMin: center.re - radius, uMax: center.re + radius, vMin: center.im - radius, vMax: center.im + radius };
    if (!inDomain(bounds.uMin, bounds.vMin) || !inDomain(bounds.uMax, bounds.vMax)) {
      return 'The saved circle must lie inside the built domain.';
    }
    return {
      contour: { ...DEFAULT_CONTOUR, center, radius }, bounds,
      turnsAround: (point, uncertainty) => circleTurnsAround(region, point, uncertainty),
    };
  }
  const { vertices } = region;
  if (vertices.length < 3 || vertices.length > MAX_PREIMAGE_POLYGON_VERTICES) {
    return `Preimage counts require 3 to ${MAX_PREIMAGE_POLYGON_VERTICES} polygon vertices.`;
  }
  if (!vertices.every(point => inDomain(point.re, point.im))) return 'The saved polygon must lie inside the built domain.';
  return polygonPreimageBoundary(vertices);
}

const BOUNDARY_APPROACH_GRID = 256;
const BOUNDARY_APPROACH_REFINEMENTS = 32;

/** Estimate one close approach using the actual circle and the mathematical image. */
export function findCircleBoundaryApproach(spec: ComplexMapSweepSpec, circle: Extract<PreimageRegion, { kind: 'circle' }>,
  target: Complex) {
  const boundary = preparePreimageBoundary(spec, circle, target);
  if (typeof boundary === 'string') throw new Error(boundary);
  const fn = mapFunction(spec);
  let samples = 0, unavailableSamples = 0;
  const sample = (turn: number) => {
    samples++;
    const z = add(circle.center, circleOffset(circle.radius, turn));
    const w = fn(z);
    if (w) {
      const gap = abs(sub(w, target));
      if (Number.isFinite(gap)) return { z, w, gap };
    }
    unavailableSamples++;
    return null;
  };
  let closest: ReturnType<typeof sample> = null;
  let closestStep = 0;
  for (let step = 0; step < BOUNDARY_APPROACH_GRID; step++) {
    const point = sample(step / BOUNDARY_APPROACH_GRID);
    if (point && (!closest || point.gap < closest.gap)) {
      closest = point;
      closestStep = step;
    }
  }
  if (closest) {
    // The arc parameter is periodic, so the bracket can cross turn zero.
    let left = (closestStep - 1) / BOUNDARY_APPROACH_GRID;
    let right = (closestStep + 1) / BOUNDARY_APPROACH_GRID;
    for (let i = 0; i < BOUNDARY_APPROACH_REFINEMENTS; i++) {
      const third = (right - left) / 3;
      const first = sample(left + third), second = sample(right - third);
      if (first && first.gap < closest.gap) closest = first;
      if (second && second.gap < closest.gap) closest = second;
      if (!first || !second) break;
      if (first.gap <= second.gap) right -= third;
      else left += third;
    }
  }
  return { closest, samples, unavailableSamples };
}

/** Estimate the argument-principle count on a fixed, counterclockwise boundary. */
export function countComplexContourPreimages(spec: ComplexMapSweepSpec, region: PreimageRegion, target: Complex): ContourPreimageCount {
  const boundary = preparePreimageBoundary(spec, region, target);
  if (typeof boundary === 'string') return unavailablePreimageCount(boundary);
  const rational = inspectRationalFunction(spec.fExpr, target);
  if (!rational || rational.error) {
    return unavailablePreimageCount((rational?.unresolvedCancellation || rational?.unresolvedPoleMultiplicity) && rational.error
      ? rational.error : 'Rational pole information is unavailable for this map.');
  }
  return countPreimagesOnBoundary(boundary, rational, mapFunction(spec), target);
}

const unavailablePreimageCount = (issue: string): ContourPreimageCount => ({
  winding: null, windingIssue: null, windingSamples: 0, poleMultiplicity: null, excludedHoleMultiplicity: null, count: null, issue,
});

function countPreimagesOnBoundary(boundary: Pick<PreimageBoundary, 'contour' | 'turnsAround'>,
  rational: RationalInspection, fn: ComplexFunction,
  target: Complex, maxSamples = MAX_WINDING_SAMPLES): ContourPreimageCount {
  let poleMultiplicity = 0;
  for (const pole of rational.poles) {
    const turns = boundary.turnsAround(pole.point);
    if (turns === null) return { ...unresolvedWinding('pole'), poleMultiplicity: null, excludedHoleMultiplicity: null, count: null };
    poleMultiplicity += turns * pole.order;
  }
  const removableTurns = rational.removable.map(point => boundary.turnsAround(point.point));
  if (removableTurns.includes(null)) return unavailablePreimageCount(`A removable point lies on or near the saved ${boundary.contour.kind}.`);

  const hasInteriorHole = removableTurns.includes(1);
  const excludedHoleMultiplicity = hasInteriorHole ? rational.removableTargetMultiplicity ?? null : null;
  const winding = estimateContourWinding(boundary.contour, fn, () => false, target, maxSamples);
  const evidence = { ...winding, poleMultiplicity, excludedHoleMultiplicity };
  if (winding.winding === null) return { ...evidence, count: null };
  if (hasInteriorHole && excludedHoleMultiplicity === null) {
    return { ...evidence, count: null, issue: 'The target multiplicity at the enclosed removable point could not be resolved.' };
  }
  const count = winding.winding + poleMultiplicity - (excludedHoleMultiplicity ?? 0);
  return count >= 0 ? { ...evidence, count }
    : { ...evidence, count: null, issue: 'The winding disagrees with the enclosed pole and hole evidence.' };
}

const MAX_PREIMAGE_DISK_CHECKS = 24;
const MAX_PREIMAGE_DISK_SAMPLES = 65_536;
const PREIMAGE_DISK_RADIUS_FRACTION = .002;

/** Check disjoint neighborhoods of inverse candidates against an already qualified count. */
export function locateComplexContourPreimages(spec: ComplexMapSweepSpec, region: PreimageRegion, target: Complex,
  expectedCount: number) {
  const boundary = preparePreimageBoundary(spec, region, target);
  if (typeof boundary === 'string') throw new Error(boundary);
  if (!Number.isSafeInteger(expectedCount) || expectedCount <= 0) throw new Error('A qualified positive count is required.');
  const rational = inspectRationalFunction(spec.fExpr, target);
  if (!rational || rational.error) throw new Error('Rational pole information is unavailable for this map.');

  const fn = mapFunction(spec);
  const { uMin, uMax, vMin, vMax } = boundary.bounds;
  const radius = PREIMAGE_DISK_RADIUS_FRACTION * Math.min(uMax - uMin, vMax - vMin);
  const search = findComplexMapPreimages({ ...spec, ...boundary.bounds }, target, { allVisibleSheets: false });
  const candidates: (typeof search.solutions[number] & { radius: number; count: number })[] = [];
  let remaining = expectedCount;
  let checks = 0, samples = 0;
  let limited = search.limited, precisionLimited = search.precisionLimited, boundaryUncertain = false;
  let evidenceConflict = false;
  // Flat residuals near repeated roots can fool Newton. Start with the best
  // residuals, but accept a location only when winding supports a positive local count.
  const ranked = [...search.solutions].sort((a, b) => a.inverse!.residual - b.inverse!.residual);
  for (const point of ranked) {
    const center = C(point.u, point.v);
    const side = boundary.turnsAround(center, radius);
    if (side === null) boundaryUncertain = true;
    if (side !== 1) continue;
    if ((point.positionUncertainty ?? 0) >= radius) { precisionLimited = true; continue; }
    if (candidates.some(other => Math.hypot(other.u - point.u, other.v - point.v) <= 2 * radius)) continue;
    const sampleBudget = MAX_PREIMAGE_DISK_SAMPLES - samples;
    if (checks >= MAX_PREIMAGE_DISK_CHECKS || sampleBudget < 2 * INITIAL_WINDING_STEPS + 1) { limited = true; break; }
    checks++;
    const disk = {
      contour: { ...DEFAULT_CONTOUR, center, radius },
      turnsAround: (p: Complex) => circleTurnsAround({ center, radius }, p),
    };
    const result = countPreimagesOnBoundary(disk, rational, fn, target, Math.min(MAX_WINDING_SAMPLES, sampleBudget));
    samples += result.windingSamples;
    if (result.windingIssue === 'phase-budget') limited = true;
    if (result.count === null || result.count <= 0) continue;
    // A disk with a matching hole and a valid preimage does not establish
    // which of those points the inverse search approached.
    if ((result.excludedHoleMultiplicity ?? 0) > 0) continue;
    if (result.count > remaining) { evidenceConflict = true; break; }
    candidates.push({ ...point, radius, count: result.count });
    remaining -= result.count;
    if (remaining === 0) break;
  }
  candidates.sort((a, b) => a.u - b.u || a.v - b.v);
  return {
    candidates: evidenceConflict ? [] : candidates,
    remaining: evidenceConflict ? expectedCount : remaining,
    limited, precisionLimited, boundaryUncertain, evidenceConflict,
  };
}

const MAX_QUADRATURE_EVALUATIONS = 20000;

/** Adaptive Simpson on each parametrized span. Each local parameter runs from zero to one. */
function integrateContourSpans(spanCount:number,integrand:(span:number,t:number)=>Complex|null,tolerance=1e-7){
  let evaluations=0,limited=false,error=0,valid=true,value=C();
  const simpson=(a:Complex,m:Complex,b:Complex)=>scale(add(add(a,scale(m,4)),b),1/6);
  for(let span=0;span<spanCount;span++){
    const at=(t:number)=>{
      if(evaluations>=MAX_QUADRATURE_EVALUATIONS){limited=true;return null;}
      evaluations++;
      const sample=integrand(span,t);
      return sample&&Number.isFinite(sample.re)&&Number.isFinite(sample.im)?sample:null;
    };
    const a=at(0),m=at(.5),b=at(1);if(!a||!m||!b){valid=false;break;}
    const recurse=(lo:number,hi:number,a:Complex,m:Complex,b:Complex,whole:Complex,depth:number):Complex=>{
      const mid=(lo+hi)/2,leftMid=at((lo+mid)/2),rightMid=at((mid+hi)/2);
      if(!leftMid||!rightMid){valid=false;return C();}
      const left=scale(simpson(a,leftMid,m),mid-lo),right=scale(simpson(m,rightMid,b),hi-mid),difference=sub(add(left,right),whole),estimate=abs(difference)/15;
      const target=tolerance/spanCount*(hi-lo);
      if(estimate<target||depth===12||limited){error+=estimate;if(depth===12&&estimate>target)limited=true;return add(add(left,right),scale(difference,1/15));}
      return add(recurse(lo,mid,a,leftMid,m,left,depth+1),recurse(mid,hi,m,rightMid,b,right,depth+1));
    };
    value=add(value,recurse(0,1,a,m,b,simpson(a,m,b),0));if(!valid)break;
  }
  const finite=Number.isFinite(error)&&Number.isFinite(value.re)&&Number.isFinite(value.im);
  return {value,error,evaluations,qualified:valid&&!limited&&spanCount>1&&finite,limited};
}

export function integrateComplexContour(fn:ComplexFunction,path:readonly Complex[],tolerance=1e-7){
  const deltas=path.slice(1).map((end,i)=>sub(end,path[i]));
  return integrateContourSpans(deltas.length,(i,t)=>{
    const value=fn(add(path[i],scale(deltas[i],t)));
    return value?mul(value,deltas[i]):null;
  },tolerance);
}

type Circle = {center:Complex;radius:number};

function integrateCircle(fn:ComplexFunction,circle:Circle,spanCount=128){
  // Vary the arc lengths to avoid repeated Simpson nodes at the same phase of a fast oscillation.
  const bounds=Array.from({length:spanCount+1},(_,i)=>
    i===spanCount?1:(i+.23*Math.sin(i*GOLDEN_ANGLE))/spanCount);
  return integrateContourSpans(spanCount,(i,t)=>{
    const size=bounds[i+1]-bounds[i];
    const offset=circleOffset(circle.radius,bounds[i]+size*t);
    const value=fn(add(circle.center,offset));
    const tangent=scale(C(-offset.im,offset.re),size*2*Math.PI);
    return value?mul(value,tangent):null;
  });
}

function distanceToContourSegments(point:Complex,path:readonly Complex[]){
  let distance=Infinity;
  for(let i=1;i<path.length;i++){
    const start=path[i-1],delta=sub(path[i],start),fromStart=sub(point,start);
    const t=Math.max(0,Math.min(1,(fromStart.re*delta.re+fromStart.im*delta.im)/(abs(delta)**2||1)));
    distance=Math.min(distance,abs(sub(fromStart,scale(delta,t))));
  }
  return distance;
}

export function analyzeContour(spec:ComplexMapSweepSpec,config:ContourConfig,options?:{includeDeformationEvents?:boolean}){
  const path=contourPath(config),fn=mapFunction(spec),mapped=path.map(fn);
  const circle=config.kind==='circle'?contourFrame(config):null;
  const base=createComplexMapInspector({...spec,mapMode:'standard'});
  const branches=spec.algebraicEquation?[]:getComplexMapBranches(spec,(u,v)=>base.evaluate(u,v)?.value??null);
  const touchesCut=(a:Complex,b:Complex)=>branches.some(branch=>{
    const start=branch.evaluate(a.re,a.im),end=branch.evaluate(b.re,b.im);
    return complexMapTriangleTouchesCut([start,end,end],branch.angle);
  });
  let crossesCut=false;
  for(let i=1;i<path.length;i++){
    if(touchesCut(path[i-1],path[i])){
      crossesCut=true;
      mapped[i]=null;
    }
  }
  const rational=!spec.algebraicEquation&&spec.inputMode==='fz'?inspectRationalFunction(spec.fExpr):null;
  const singularities=rational?.poles??[];
  const contactTolerance=1e-5*(1+Math.abs(config.radius));
  const turnsAround=circle?(point:Complex)=>circleTurnsAround(circle,point):(point:Complex)=>windingOfPath(path,point);
  const nearPole=singularities.some(p=>circle?turnsAround(p.point)===null:distanceToContourSegments(p.point,path)<contactTolerance);
  const integral=circle?(nearPole
    ?{value:C(),error:0,evaluations:0,qualified:false,limited:false}
    :integrateCircle(fn,circle)):integrateComplexContour(fn,path);
  const winding=spec.algebraicEquation?unresolvedWinding('algebraic'):
    nearPole?unresolvedWinding('pole'):
    crossesCut?unresolvedWinding('cut'):
    estimateContourWinding(config,fn,touchesCut);
  const events:{at:number;z:Complex}[]=[];
  for(const pole of options?.includeDeformationEvents===false?[]:singularities){
    let before=windingOfPath(contourPath(config,128,0),pole.point);
    for(let i=1;i<=40;i++){
      const after=windingOfPath(contourPath(config,128,i/40),pole.point);
      if(after!==before){let lo=(i-1)/40,hi=i/40;for(let k=0;k<15;k++){const mid=(lo+hi)/2;if(windingOfPath(contourPath(config,128,mid),pole.point)===before)lo=mid;else hi=mid;}events.push({at:(lo+hi)/2,z:pole.point});}before=after;
    }
  }
  const detectedCut=crossesCut||(circle!==null&&winding.windingIssue==='cut');
  const qualified=integral.qualified&&!detectedCut&&!nearPole&&!spec.algebraicEquation;
  let residuePrediction:Complex|null=null;
  if(rational&&!rational.error&&spec.mapMode==='standard'&&!nearPole&&qualified){
    let prediction=C(),valid=true;
    for(const pole of singularities){
      const turns=turnsAround(pole.point);if(turns==null){valid=false;break;}if(!turns)continue;
      const boundary=Math.min(pole.point.re-Math.min(spec.uMin,spec.uMax),Math.max(spec.uMin,spec.uMax)-pole.point.re,pole.point.im-Math.min(spec.vMin,spec.vMax),Math.max(spec.vMin,spec.vMax)-pole.point.im);
      const separation=Math.min(Infinity,...singularities.filter(p=>p!==pole).map(p=>abs(sub(p.point,pole.point))));
      const radius=Math.min(.01*Math.max(Math.abs(spec.uMax-spec.uMin),Math.abs(spec.vMax-spec.vMin)),boundary*.25,separation*.2);
      if(!(radius>1e-7)){valid=false;break;}
      const residueIntegral=integrateCircle(fn,{center:pole.point,radius},64);
      if(!residueIntegral.qualified){valid=false;break;}prediction=add(prediction,scale(residueIntegral.value,turns));
    }
    if(valid)residuePrediction=prediction;
  }
  const argumentPrediction=rational&&!rational.error&&spec.mapMode==='standard'&&!nearPole?[...rational.zeros.map(p=>({p,sign:1})),...rational.poles.map(p=>({p,sign:-1}))].reduce<number|null>((total,{p,sign})=>{const turns=turnsAround(p.point);return total==null||turns==null?null:total+turns*p.order*sign;},0):null;
  const contourNote=spec.algebraicEquation?'Use root continuation for algebraic contours.':nearPole?'A known pole lies on or near the contour.':detectedCut?'Sampling detected a possible branch-cut crossing.':mapped.some(w=>!w)?'Contour leaves the domain or meets an undefined point.':'Numerical quadrature and winding. Singularity search may be incomplete.';
  const notes=(rational?.unresolvedCancellation||rational?.unresolvedPoleMultiplicity)&&rational.error?`${contourNote} ${rational.error}`:contourNote;
  return {path,mapped,integral:{...integral,qualified},...winding,residuePrediction,argumentPrediction,events,crossesCut,nearPole,notes};
}
export type SeriesConfig={kind:'taylor'|'laurent';center:Complex;order:number;radius:number};
export const DEFAULT_SERIES:SeriesConfig={kind:'taylor',center:C(),order:6,radius:.75};
const TAYLOR_NEGATIVE_MODES = 8;
const TAYLOR_RELATIVE_TOLERANCE = 1e-7;
const TAYLOR_MODE_ROUNDOFF = 64 * Number.EPSILON;
const TAYLOR_MODE_SIGNAL_TO_NOISE = 4;
const TAYLOR_PROBE_TOLERANCE = 1e-6;
type SeriesModes = {modes:Complex[];amplitude:number};
export type ComplexSeriesData = {
  coefficients: { power: number; value: Complex }[];
  error: string | null;
  agreement: number;
  inner: number;
  outer: number;
  knownBounds: boolean;
  taylorResolution: { amplitude: number; modeUncertainty: number[] } | null;
};

/** Use the same approximation before and after the Series worker round trip. */
export function evaluateComplexSeries(data: ComplexSeriesData, config: SeriesConfig, z: Complex): Complex | null {
  if (data.error) return null;
  const delta = sub(z, config.center);
  const distance = abs(delta);
  if (distance === 0 && config.kind === 'laurent') return null;
  let value = C();
  for (const coefficient of data.coefficients) {
    let power = C(1);
    for (let k = 0; k < Math.abs(coefficient.power); k++) {
      power = mul(power, coefficient.power >= 0 ? delta : div(C(1), delta));
    }
    value = add(value, mul(coefficient.value, power));
  }
  const resolution = data.taylorResolution;
  if (!resolution) return value;
  const radialRatio = distance / config.radius;
  const propagated = resolution.modeUncertainty.reduce((sum, uncertainty, k) =>
    uncertainty === 0 ? sum : sum + uncertainty * radialRatio ** k, 0);
  const scale = Math.max(resolution.amplitude, abs(value));
  return Number.isFinite(scale) && Number.isFinite(propagated) && propagated <= TAYLOR_PROBE_TOLERANCE * scale
    ? value : null;
}

export function computeComplexSeries(spec:ComplexMapSweepSpec,config:SeriesConfig){
  const fn=mapFunction(spec),r=config.radius;
  const order=Number.isFinite(config.order)?Math.max(1,Math.min(16,Math.round(config.order))):DEFAULT_SERIES.order;
  const taylor=config.kind==='taylor';
  const result = (data: ComplexSeriesData) => ({ ...data, evaluate: (z: Complex) => evaluateComplexSeries(data, config, z) });
  const failure = (error: string) => result({
    coefficients: [], error, agreement: Infinity, inner: 0, outer: Infinity, knownBounds: false, taylorResolution: null,
  });
  const taylorFailure=(reason:string)=>failure(`Taylor coefficients withheld. ${reason} Reduce the radius or try Laurent.`);
  if(!(r>0)||!Number.isFinite(r))return failure('Choose a finite, positive coefficient radius.');
  if(spec.algebraicEquation)return failure('Series requires a single function branch; choose a direct function.');
  const centerValue=taylor?fn(config.center):null;
  if(taylor&&!centerValue)return failure('Taylor center must have a finite function value.');
  const rational=spec.inputMode==='fz'?inspectRationalFunction(spec.fExpr):null;
  const knownBounds=!!rational&&!rational.error&&spec.mapMode==='standard';
  const distances=(rational?.poles??[]).map(p=>abs(sub(p.point,config.center))).sort((a,b)=>a-b);
  const inner=taylor?0:Math.max(0,...distances.filter(d=>d<r)),outer=Math.min(Infinity,...distances.filter(d=>d>r));
  if(distances.some(d=>Math.abs(d-r)<1e-6*(1+r)))return failure('Coefficient circle meets a known singularity.');
  if(taylor&&distances.some(d=>d<=r))return failure('Taylor coefficient circle encloses a pole. Reduce the radius or use Laurent.');

  for(let i=0;i<12;i++){
    const z=add(config.center,C(r*Math.cos(i/12*2*Math.PI),r*Math.sin(i/12*2*Math.PI))),local=localComplexAnalysis(fn,z);
    if(!local||local.cr>1e-5||local.agreement>1e-3)return failure('A holomorphic branch could not be verified numerically around the coefficient circle.');
  }
  const inspector=createComplexMapInspector({...spec,mapMode:'standard'}),branches=getComplexMapBranches(spec,(u,v)=>inspector.evaluate(u,v)?.value??null);
  const lowestMode=taylor?-TAYLOR_NEGATIVE_MODES:-order;
  const firstCoefficient=taylor?TAYLOR_NEGATIVE_MODES:0;
  const sampleModes=(radius:number,samples:number):SeriesModes|null=>{
    const circle=Array.from({length:samples},(_,i)=>add(config.center,circleOffset(radius,i/samples)));
    const values:Complex[]=[];
    let amplitude=0;
    for(let i=0;i<samples;i++){
      const z=circle[i],previous=circle[(i+samples-1)%samples];
      const value=fn(z);
      if(!value||branches.some(b=>{
        const a=b.evaluate(previous.re,previous.im),end=b.evaluate(z.re,z.im);
        return complexMapTriangleTouchesCut([a,end,end],b.angle);
      }))return null;
      amplitude=Math.max(amplitude,abs(value));
      values.push(scale(value,1/samples));
    }
    // Keep modes in sampled value units (a_k r^k) until qualification finishes.
    const modes=Array.from({length:order-lowestMode+1},(_,i)=>{
      const power=lowestMode+i;
      let value=C();
      for(let j=0;j<samples;j++){
        const angle=-power*j/samples*2*Math.PI;
        value=add(value,mul(values[j],C(Math.cos(angle),Math.sin(angle))));
      }
      return value;
    });
    if(!Number.isFinite(amplitude)||modes.some(mode=>![mode.re,mode.im].every(Number.isFinite)))return null;
    return {modes,amplitude};
  };
  const coarse=sampleModes(r,256),fine=sampleModes(r,512);
  if(!coarse||!fine)return failure('Coefficient circle leaves the domain, meets an undefined point, crosses a cut, or exceeds the finite numerical range.');
  if(taylor&&centerValue){
    const agrees=(a:Complex,b:Complex,amplitude:number)=>{
      const difference=abs(sub(a,b));
      return difference===0||(amplitude>0&&difference/amplitude<=TAYLOR_RELATIVE_TOLERANCE);
    };
    const gridsAgree=(a:SeriesModes,b:SeriesModes)=>
      a.modes.every((mode,i)=>agrees(mode,b.modes[i],Math.max(a.amplitude,b.amplitude)));
    if(!gridsAgree(coarse,fine))return taylorFailure('The coefficient-circle sampling grids disagree.');
    if(!agrees(fine.modes[firstCoefficient],centerValue,Math.max(fine.amplitude,abs(centerValue)))){
      return taylorFailure('The constant coefficient disagrees with the function value at the center.');
    }
    if(fine.modes.slice(0,firstCoefficient).some(mode=>!agrees(mode,C(),fine.amplitude))){
      return taylorFailure('The coefficient circle has significant negative Fourier modes.');
    }

    const innerRadius=r/2;
    const innerCoarse=innerRadius>0?sampleModes(innerRadius,256):null;
    const innerFine=innerRadius>0?sampleModes(innerRadius,512):null;
    if(!innerCoarse||!innerFine||!gridsAgree(innerCoarse,innerFine)){
      return taylorFailure('The inner-circle samples do not support a stable expansion.');
    }
    if(innerFine.modes.slice(0,firstCoefficient).some(mode=>!agrees(mode,C(),innerFine.amplitude))){
      return taylorFailure('The inner circle has significant negative Fourier modes.');
    }
    const amplitude=Math.max(fine.amplitude,innerFine.amplitude);
    if(innerFine.modes.slice(firstCoefficient).some((mode,power)=>
      !agrees(mode,scale(fine.modes[firstCoefficient+power],.5**power),amplitude)
    ))return taylorFailure('The estimated coefficients disagree across the two radii.');
  }
  const modes = fine.modes.slice(firstCoefficient);
  const differences = modes.map((mode, i) => abs(sub(mode, coarse.modes[firstCoefficient + i])));
  const amplitude = Math.max(coarse.amplitude, fine.amplitude);
  const roundoffFloor = TAYLOR_MODE_ROUNDOFF * amplitude;
  const modeUncertainty: number[] = [];
  const coefficients: ComplexSeriesData['coefficients'] = [];
  for (let i = 0; i < modes.length; i++) {
    const power = lowestMode + firstCoefficient + i;
    if (taylor && power === 0 && centerValue) {
      coefficients.push({ power, value: centerValue });
      modeUncertainty.push(TAYLOR_MODE_ROUNDOFF * abs(centerValue));
      continue;
    }
    const mode = modes[i];
    const value = scale(mode, 1 / r ** power);
    const finite = Number.isFinite(value.re) && Number.isFinite(value.im);
    if (!taylor) {
      if (!finite) return failure('Series coefficients exceed the finite numerical range.');
      coefficients.push({ power, value });
      continue;
    }
    // Compare each Fourier mode with its empirical noise floor before scaling by r^-k.
    const uncertainty = Math.max(differences[i], roundoffFloor);
    const signal = abs(mode);
    if (finite && (amplitude === 0 || signal > TAYLOR_MODE_SIGNAL_TO_NOISE * uncertainty)) {
      coefficients.push({ power, value });
      modeUncertainty.push(uncertainty);
    } else {
      // When a term is omitted, its whole estimated contribution can affect the approximation.
      modeUncertainty.push(signal + uncertainty);
    }
  }
  return result({
    coefficients, error: null, agreement: Math.max(...differences), inner, outer, knownBounds,
    taylorResolution: taylor ? { amplitude, modeUncertainty } : null,
  });
}
export const FAMILY_TEMPLATES = [
  {id:'quadratic-shift',label:'z² − a',expression:'z^2-($a)',algebraic:false},
  {id:'exponential',label:'exp(a z)',expression:'exp(($a)*z)',algebraic:false},
  {id:'moving-pole',label:'(z−a)/(z+a)',expression:'(z-($a))/(z+($a))',algebraic:false},
  {id:'quadratic-cover',label:'w² = z² − a',expression:'w^2-z^2+($a)=0',algebraic:true},
  {id:'cubic-cover',label:'w³ − w = a z',expression:'w^3-w-($a)*z=0',algebraic:true},
] as const;
export function parameterFamilySpec(template:number,parameter:number):Pick<ComplexMapSweepSpec,'inputMode'|'fExpr'|'mapMode'|'sheetMode'|'sheetIndex'|'sheetCount'|'algebraicEquation'>{
  const family=FAMILY_TEMPLATES[template];if(!family||!Number.isFinite(parameter))throw new TypeError('Choose a finite family parameter.');
  const expression=family.expression.replace(/\$a/g,parameter.toPrecision(12));
  return {inputMode:'fz',fExpr:family.algebraic?'z':expression,mapMode:family.algebraic?'riemann':'standard',sheetMode:'all',sheetIndex:0,sheetCount:template===4?3:2,algebraicEquation:family.algebraic?expression:undefined};
}
/** Feature trajectories for the named families, using their explicit formulas. */
export function parameterFamilyFeatures(template:number,a:number){
  const root=sqrt(C(a));
  return template===0?{zeros:[root,scale(root,-1)],criticalValues:[C(-a)],branches:[] as Complex[]}:
    template===2?{zeros:a===0?[]:[C(a)],criticalValues:[] as Complex[],branches:[] as Complex[]}:
    template===3?{zeros:[] as Complex[],criticalValues:[] as Complex[],branches:[root,scale(root,-1)]}:
    template===4?{zeros:[] as Complex[],criticalValues:[] as Complex[],branches:Math.abs(a)>1e-8?[C(2/(3*Math.sqrt(3)*a)),C(-2/(3*Math.sqrt(3)*a))]:[]}:
    {zeros:[] as Complex[],criticalValues:[] as Complex[],branches:[] as Complex[]};
}
/** Newton candidates for f′=0 with CR qualification; numerical and not exhaustive. */
export function findComplexCriticalPoints(spec:ComplexMapSweepSpec){
  if(spec.algebraicEquation)return [];
  const fn=mapFunction(spec),out:{z:Complex;w:Complex}[]=[],span=Math.max(Math.abs(spec.uMax-spec.uMin),Math.abs(spec.vMax-spec.vMin)),h=span*1e-4;
  for(let j=0;j<5;j++)for(let i=0;i<5;i++){
    let z=C(spec.uMin+(spec.uMax-spec.uMin)*i/4,spec.vMin+(spec.vMax-spec.vMin)*j/4);
    for(let k=0;k<18;k++){
      const local=localComplexAnalysis(fn,z);if(!local||local.cr>1e-5||local.agreement>1e-3)break;
      if(local.scale<1e-7){const w=fn(z);if(w&&!out.some(p=>abs(sub(z,p.z))<span*1e-4))out.push({z,w});break;}
      const a=localComplexAnalysis(fn,add(z,C(h))),b=localComplexAnalysis(fn,sub(z,C(h)));if(!a||!b)break;
      const second=scale(sub(a.fz,b.fz),1/(2*h));if(abs(second)<1e-10)break;
      const next=sub(z,div(local.fz,second));if(next.re<Math.min(spec.uMin,spec.uMax)||next.re>Math.max(spec.uMin,spec.uMax)||next.im<Math.min(spec.vMin,spec.vMax)||next.im>Math.max(spec.vMin,spec.vMax))break;z=next;
    }
  }
  return out;
}
