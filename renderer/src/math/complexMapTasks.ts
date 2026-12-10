import { C, add, sub, mul, div, abs, type Complex } from './complex';
import { createComplexMapInspector, embedComplexMapValue, type MapPoint3, type MapValue, type ComplexMapLinkedPoint } from './complexMapInspection';
import { buildComplexMapSweep, type ComplexMapSweepSpec, type ComplexMapMeshOptions } from './complexMapSweep';
import { buildAdaptiveComplexMap } from './complexMapAdaptive';
import { getComplexMapBranches, complexMapTriangleTouchesCut } from './complexMapBranches';
import { matchAlgebraicRoots, continueAlgebraicPath, findAlgebraicDiscriminant } from './complexAlgebraic';
import { analyzeContour, computeComplexSeries, findComplexCriticalPoints, parameterFamilyFeatures, type ContourConfig, type SeriesConfig } from './complexMapScience';
import { findComplexMapPreimages } from './complexMapInverse';
import { computeAdjacency, computeMeanEdgeLength, computeVertexNormals, validateMesh } from '../mesh/meshOps';
import type { SurfaceMeshData } from '../mesh/surfaceMesh';
import { buildComplexMapPhaseColors } from './complexMapPresentation';
import { buildComplexMapHoverIndex } from './complexMapHover';
import { inspectRationalFunction } from './rationalInspector';

export type ComplexMapSnapshot = {spec: ComplexMapSweepSpec; parameter: number; family: number};
export type ComplexMapToolInput = {source: ComplexMapSweepSpec; tab: 'contours'|'series'|'families'|'algebraic'; contour: ContourConfig; series: SeriesConfig; snapshots: ComplexMapSnapshot[]};
export type ComplexMapSeriesData = Omit<ReturnType<typeof computeComplexSeries>, 'evaluate'>;
/** Rehydrate only the small finite polynomial used for local point inspection. */
export function restoreComplexMapSeries(data: ComplexMapSeriesData, config: SeriesConfig) {
  return {...data, evaluate: (z: Complex): Complex|null => {
    if(data.error)return null;
    const delta=sub(z,config.center);if(abs(delta)===0&&config.kind==='laurent')return null;
    let value=C();for(const c of data.coefficients){let power=C(1);for(let k=0;k<Math.abs(c.power);k++)power=mul(power,c.power>=0?delta:div(C(1),delta));value=add(value,mul(c.value,power));}return value;
  }};
}
export function computeComplexMapTools(input: ComplexMapToolInput) {
  const {source,tab,contour,series,snapshots}=input;
  const contourResult=tab==='contours'||tab==='algebraic'?analyzeContour(source,contour):null;
  const seriesResult=tab==='series'?computeComplexSeries(source,series):null;
  const algebraic=tab==='algebraic'?createComplexMapInspector(source).algebraic:null;
  const continuation=algebraic&&contourResult?continueAlgebraicPath(algebraic,contourResult.path):null;
  const snapshotFeatures=tab==='families'?snapshots.map(snapshot=>{
    const compiled=createComplexMapInspector(snapshot.spec);
    return {snapshot,critical:findComplexCriticalPoints(snapshot.spec),branches:compiled.algebraic?findAlgebraicDiscriminant(compiled.algebraic,snapshot.spec):[]};
  }):[];
  let seriesData: ComplexMapSeriesData|null=null;
  if(seriesResult){const {evaluate: _evaluate,...data}=seriesResult;seriesData=data;}
  return {contourResult,seriesData,continuation,snapshotFeatures};
}
export type ComplexMapToolData = ReturnType<typeof computeComplexMapTools>;
export type ComplexMapOverlayInput = {built: ComplexMapSweepSpec; tools: ComplexMapToolData|null; series: SeriesConfig; tab: string; family: number};
type PlaneLine={points:MapValue[];color:string;dashed?:boolean};

export type SnapshotPreviewBreak = 'pole' | 'branch-cut' | 'branch-collision' | 'sheet-match' | 'unresolved';
type SnapshotPreviewGap = { imaginary: number; reasons: SnapshotPreviewBreak[] };

/** Draw saved slices and report the evidence that caused each slice to break. */
function appendSnapshotSlices(entry:ComplexMapToolData['snapshotFeatures'][number],wLines:PlaneLine[],surfaceLines:MapPoint3[][]) {
  const {spec} = entry.snapshot;
  const inspector = createComplexMapInspector(spec);
  const base = createComplexMapInspector({...spec, mapMode:'standard'});
  const cuts = inspector.algebraic ? [] : getComplexMapBranches(spec, (u,v) => base.evaluate(u,v)?.value ?? null);
  const poles = spec.inputMode === 'fz' && !inspector.algebraic ? inspectRationalFunction(spec.fExpr)?.poles ?? [] : [];
  const components = spec.outputMode === 'both' ? 2 : 1;
  const gaps:SnapshotPreviewGap[] = [];

  for (const v of [-.5, 0, .5]) {
    if (v < Math.min(spec.vMin, spec.vMax) || v > Math.max(spec.vMin, spec.vMax)) continue;
    const reasons = new Set<SnapshotPreviewBreak>();
    const describeSingularities = (start:number, end:number) => {
      const reaches = (z:MapValue) => Math.abs(z.im-v) <= 1e-8*Math.max(1,Math.abs(v)) && z.re >= Math.min(start,end) && z.re <= Math.max(start,end);
      const reachesPole = poles.some(pole => reaches(pole.point));
      const reachesCollision = entry.branches.some(branch => reaches(branch.z));
      if (reachesPole) reasons.add('pole');
      if (reachesCollision) reasons.add('branch-collision');
      return reachesPole || reachesCollision;
    };
    let run:ComplexMapLinkedPoint[] = [];
    let previousRoots:ReturnType<NonNullable<typeof inspector.algebraic>['rootsAt']> | undefined;
    const flush = () => {
      if (run.length > 1) {
        wLines.push({points:run.map(sample => sample.value), color:'#64748b', dashed:true});
        for (let component=0; component<components; component++) surfaceLines.push(run.map(sample => sample.points[component]));
      }
      run = [];
    };
    for (let i=0; i<=64; i++) {
      // Preserve the saved endpoint even when the last interpolation rounds outside the domain.
      const u = i === 64 ? spec.uMax : spec.uMin+(spec.uMax-spec.uMin)*i/64;
      const previous = run.at(-1);
      const sample = inspector.evaluate(u,v);
      if (!sample || !sample.points.every(p => Number.isFinite(p.x) && Number.isFinite(p.y) && Number.isFinite(p.z))) {
        if (!describeSingularities(previous?.u ?? u,u)) reasons.add('unresolved');
        flush();
        previousRoots = undefined;
        continue;
      }
      const currentRoots = inspector.algebraic?.rootsAt({re:u, im:v});
      if (previous) {
        const crossesSingularity = describeSingularities(previous.u,u);
        let touchesCut = false, missingCutValue = false;
        for (const cut of cuts) {
          const start = cut.evaluate(previous.u,v), end = cut.evaluate(u,v);
          if (!start || !end) missingCutValue = true;
          else if (complexMapTriangleTouchesCut([start,end,end],cut.angle)) touchesCut = true;
        }
        if (touchesCut) reasons.add('branch-cut');
        const matching = previousRoots && currentRoots ? matchAlgebraicRoots(previousRoots.roots,currentRoots.roots) : null;
        const switchesRoot = !!inspector.algebraic && (!matching || matching[previous.sheet] !== sample.sheet);
        if (!crossesSingularity && !touchesCut) {
          if (switchesRoot) reasons.add('sheet-match');
          if (missingCutValue) reasons.add('unresolved');
        }
        if (crossesSingularity || touchesCut || switchesRoot || missingCutValue) flush();
      }
      run.push(sample);
      previousRoots = currentRoots;
    }
    flush();
    if (reasons.size) gaps.push({imaginary:v, reasons:[...reasons]});
  }
  return gaps;
}

export function computeComplexMapOverlays(input: ComplexMapOverlayInput) {
  const {built,series,tab,family}=input;
  const {contourResult,seriesData,continuation,snapshotFeatures}=input.tools??{contourResult:null,seriesData:null,continuation:null,snapshotFeatures:[]};
  const inspector=createComplexMapInspector(built);
  const seriesResult=seriesData?restoreComplexMapSeries(seriesData,series):null;
  const snapshotGaps:SnapshotPreviewGap[][]=[];
  const visuals=(()=>{
    const zLines:PlaneLine[]=[],wLines:PlaneLine[]=[],surfaceLines:{x:number;y:number;z:number}[][]=[];
    const project=(path:MapValue[],mask?:(MapValue|null)[])=>{
      if(!inspector)return;
      const components=built?.outputMode==='both'?2:1;
      for(let component=0;component<components;component++){
        let line:{x:number;y:number;z:number}[]=[];
        for(let i=0;i<path.length;i++){const z=path[i],p=mask&&!mask[i]?null:inspector.evaluate(z.re,z.im)?.points[component];if(p)line.push(p);else{if(line.length>1)surfaceLines.push(line);line=[];}}
        if(line.length>1)surfaceLines.push(line);
      }
    };
    if(contourResult){
      zLines.push({points:contourResult.path,color:'#db2777'});project(contourResult.path,contourResult.mapped);
      let line:MapValue[]=[];for(const w of contourResult.mapped){if(w)line.push(w);else{if(line.length>1)wLines.push({points:line,color:'#db2777'});line=[];}}if(line.length>1)wLines.push({points:line,color:'#db2777'});
    }
    if(continuation&&built){wLines.length=0;surfaceLines.length=0;continuation.tracks.forEach((points,i)=>{
      wLines.push({points,color:['#db2777','#16a34a','#7c3aed','#ea580c','#0284c7','#64748b'][i]});
      for(let component=0;component<(built.outputMode==='both'?2:1);component++)surfaceLines.push(points.map((w,j)=>embedComplexMapValue(built,continuation.path[j].re,continuation.path[j].im,w).points[component]));
    });}
    if(seriesResult&&!seriesResult.error){
      const circle=(r:number)=>Array.from({length:129},(_,i)=>({re:series.center.re+r*Math.cos(i/128*2*Math.PI),im:series.center.im+r*Math.sin(i/128*2*Math.PI)}));
      zLines.push({points:circle(series.radius),color:'#7c3aed'});
      if(seriesResult.inner>0)zLines.push({points:circle(seriesResult.inner),color:'#dc2626',dashed:true});
      if(Number.isFinite(seriesResult.outer))zLines.push({points:circle(seriesResult.outer),color:'#15803d',dashed:true});
      const circlePath=circle(series.radius*.65),approx=circlePath.map(z=>seriesResult.evaluate(z));
      if(approx.every(v=>v)&&built){wLines.push({points:approx as MapValue[],color:'#7c3aed'});for(let component=0;component<(built.outputMode==='both'?2:1);component++)surfaceLines.push(circlePath.map((z,i)=>embedComplexMapValue(built,z.re,z.im,approx[i]!).points[component]));}
    }
    if(tab==='families'){
      for(const field of ['zeros','branches','criticalValues'] as const)for(let branch=0;branch<2;branch++){
        let line:MapValue[]=[];const lines=field==='criticalValues'?wLines:zLines;
        for(let i=0;i<=80;i++){const value=parameterFamilyFeatures(family,-2+i/20)[field][branch];if(value&&Math.hypot(value.re,value.im)<1e3)line.push(value);else{if(line.length>1)lines.push({points:line,color:field==='zeros'?'#15803d':field==='branches'?'#7c3aed':'#ea580c',dashed:true});line=[];}}
        if(line.length>1)lines.push({points:line,color:field==='zeros'?'#15803d':field==='branches'?'#7c3aed':'#ea580c',dashed:true});
      }
      for(const entry of snapshotFeatures)snapshotGaps.push(appendSnapshotSlices(entry,wLines,surfaceLines));
    }
    return {zLines,wLines,surfaceLines};
  })();
  const errorTiles=(()=>{
    if(!built||!inspector||!seriesResult||seriesResult.error)return [];
    const tiles:{z:MapValue;size:MapValue;error:number}[]=[],n=24;
    for(let j=0;j<n;j++)for(let i=0;i<n;i++){
      const size={re:(built.uMax-built.uMin)/n,im:(built.vMax-built.vMin)/n};
      const z={re:built.uMin+(i+.5)*size.re,im:built.vMin+(j+.5)*size.im},distance=Math.hypot(z.re-series.center.re,z.im-series.center.im);
      if(distance<=seriesResult.inner||distance>=seriesResult.outer)continue;
      const exact=inspector.evaluate(z.re,z.im)?.value,approx=seriesResult.evaluate(z);
      if(exact&&approx)tiles.push({z,size,error:Math.hypot(exact.re-approx.re,exact.im-approx.im)/(1+Math.hypot(exact.re,exact.im))});
    }
    return tiles;
  })();

  return {visuals,errorTiles,snapshotGaps};
}
export function computeComplexMapPlaneGrid(builtSpec: ComplexMapSweepSpec) {
  const inspector=createComplexMapInspector(builtSpec);

    const zLines: MapValue[][] = [], wLines: MapValue[][] = [], candidates: ComplexMapLinkedPoint[] = [];

    const branchBase = createComplexMapInspector({ ...builtSpec, mapMode: "standard" });
    const branches = builtSpec.algebraicEquation ? [] : getComplexMapBranches(builtSpec, (u, v) => branchBase.evaluate(u, v)?.value ?? null);
    for (let k = 0; k < 9; k++) for (const axis of ["u", "v"] as const) {
      const zLine: MapValue[] = [], wLine: MapValue[] = [];
      for (let j = 0; j <= 64; j++) {
        const u = builtSpec.uMin + (builtSpec.uMax - builtSpec.uMin) * (axis === "u" ? k / 8 : j / 64);
        const v = builtSpec.vMin + (builtSpec.vMax - builtSpec.vMin) * (axis === "v" ? k / 8 : j / 64);
        const previous = zLine.at(-1);
        if(previous&&inspector.algebraic){const matching=matchAlgebraicRoots(inspector.algebraic.rootsAt(previous).roots,inspector.algebraic.rootsAt({re:u,im:v}).roots);if(!matching||matching.some((v,i)=>v!==i))wLine.push({re:NaN,im:NaN});}
        if (previous && branches.some(branch => complexMapTriangleTouchesCut([
          branch.evaluate(previous.re, previous.im), branch.evaluate(u, v), branch.evaluate(u, v)
        ], branch.angle))) wLine.push({ re: NaN, im: NaN });
        zLine.push({ re: u, im: v });
        const sample = inspector.evaluate(u, v);
        wLine.push(sample?.value ?? { re: NaN, im: NaN });
      }
      zLines.push(zLine); wLines.push(wLine);
    }
    const nu = Math.max(2, Math.round(builtSpec.nu)), nv = Math.max(2, Math.round(builtSpec.nv));
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
      const sample = inspector.evaluate(builtSpec.uMin + (builtSpec.uMax - builtSpec.uMin) * i / (nu - 1), builtSpec.vMin + (builtSpec.vMax - builtSpec.vMin) * j / (nv - 1));
      if (sample) candidates.push(sample);
    }
    const magnitudes = candidates.map((p) => Math.max(Math.abs(p.value.re), Math.abs(p.value.im))).sort((a, b) => a - b);
    const extent = Math.max(0.1, Math.min(1e8, (magnitudes[Math.floor(magnitudes.length * 0.97)] ?? 3) * 1.15));
    return { zLines, wLines, candidates, extent, hoverIndex:buildComplexMapHoverIndex(candidates) };

}
export type ComplexMapTask =
 | {kind:'colors'; spec:ComplexMapSweepSpec; uvs:Float32Array; vertexSheets?:Uint8Array; errors?:Float32Array; bands:boolean; tolerance:number}
 | {kind:'mesh'; spec:ComplexMapSweepSpec; options:ComplexMapMeshOptions}
 | {kind:'grid'; spec:ComplexMapSweepSpec}
 | {kind:'tools'; input:ComplexMapToolInput}
 | {kind:'overlays'; input:ComplexMapOverlayInput}
 | {kind:'inverse'; spec:ComplexMapSweepSpec; target:MapValue; allSheets:boolean};
export type ComplexMapTaskResults = {
 colors: {colors:Float32Array};
 mesh: ReturnType<typeof computeComplexMapMesh> & {preparedMesh:SurfaceMeshData};
 grid: ReturnType<typeof computeComplexMapPlaneGrid>;
 tools: ComplexMapToolData;
 overlays: ReturnType<typeof computeComplexMapOverlays>;
 inverse: ReturnType<typeof findComplexMapPreimages>;
};
export type ComplexMapTaskResult<K extends ComplexMapTask['kind']> = ComplexMapTaskResults[K];
export function computeComplexMapMesh(spec:ComplexMapSweepSpec,options:ComplexMapMeshOptions) {
 if(![spec.uMin,spec.uMax,spec.vMin,spec.vMax].every(Number.isFinite)||spec.uMin===spec.uMax||spec.vMin===spec.vMax)throw new TypeError('Enter finite domain bounds with nonzero width and height.');
 if(![spec.nu,spec.nv].every(n=>Number.isFinite(n)&&n>=2&&n<=1000))throw new TypeError('Choose between 2 and 1000 samples per axis.');
 const result=options.adaptive||spec.algebraicEquation?buildAdaptiveComplexMap(spec,options):buildComplexMapSweep(spec);
 if(result.error||!result.build)throw new Error(result.error??'Failed to build complex map surface.');
 if(!result.build.indices.length)throw new Error('No finite surface faces in this domain. Adjust the function or domain.');
 return result.build;
}
export function computeComplexMapTask(task:ComplexMapTask):ComplexMapTaskResults[ComplexMapTask['kind']] {
 switch(task.kind){
 case 'colors': {
   const vertices=task.uvs.length/2;
   if(!Number.isInteger(vertices)||task.vertexSheets&&task.vertexSheets.length!==vertices||task.errors&&task.errors.length!==vertices)throw new Error('Complex color inputs do not match the mesh vertices.');
   return {colors:buildComplexMapPhaseColors(task.spec,task.uvs,task.bands,task.vertexSheets,task.errors,task.tolerance)};
 }
 case 'mesh': {
   const build=computeComplexMapMesh(task.spec,task.options);
   // Match applySurfaceMeshOps without importing its UI module into a worker.
   const mesh:SurfaceMeshData={label:'Complex map',positions:build.positions,indices:build.indices,uvs:build.uvs,source:{kind:'bakedFromParam'}};
   const preparedMesh=validateMesh(computeMeanEdgeLength(computeAdjacency(computeVertexNormals(mesh))));
   return {...build,preparedMesh};
 }
 case 'grid':return computeComplexMapPlaneGrid(task.spec);
 case 'tools':return computeComplexMapTools(task.input);
 case 'overlays':return computeComplexMapOverlays(task.input);
 case 'inverse':return findComplexMapPreimages(task.spec,task.target,{allVisibleSheets:task.allSheets});
 }
}
/** Only newly generated worker-owned buffers are transferred. Never accepts viewer buffers as input. */
export function complexMapTaskTransferBuffers(result:unknown):ArrayBuffer[] {
 const buffers=new Set<ArrayBuffer>();
 const visit=(value:unknown)=>{
  if(ArrayBuffer.isView(value)){if(value.buffer instanceof ArrayBuffer)buffers.add(value.buffer);return;}
  if(value&&typeof value==='object')for(const entry of Object.values(value))visit(entry);
 };
 visit(result);return [...buffers];
}
