import { afterEach, describe, expect, it, vi } from 'vitest';
import { buildComplexMapSweep, DEFAULT_COMPLEX_MAP_MESH_OPTIONS, type ComplexMapSweepSpec } from './complexMapSweep';
import { buildAdaptiveComplexMap } from './complexMapAdaptive';
import { analyzeContour, computeComplexSeries, countComplexContourPreimages, DEFAULT_CONTOUR, DEFAULT_SERIES, findCircleBoundaryApproach, locateComplexContourPreimages, MAX_PREIMAGE_POLYGON_VERTICES, parameterFamilySpec } from './complexMapScience';
import { complexMapAnalysisSource } from './complexMapAnalysis';
import { compareComplexMapContours, computeComplexMapTask, computeComplexMapMesh, computeComplexMapPlaneGrid, computeComplexMapTools, computeComplexMapOverlays, computeComplexMapSnapshotSlice, complexMapTaskTransferBuffers, restoreComplexMapSeries, type ComplexMapTask } from './complexMapTasks';
import { ComplexMapTaskWorkerClient, type ComplexMapTaskPort } from './complexMapTaskWorkerClient';
import { COMPLEX_MAP_TASK_VERSION, type ComplexMapTaskRequest } from '../workers/complexMapTaskProtocol';
import { buildComplexMapPhaseColors } from './complexMapPresentation';

const spec: ComplexMapSweepSpec = {
  inputMode:'fz', fExpr:'z^2', reExpr:'u', imExpr:'v', uMin:-2,uMax:2,vMin:-2,vMax:2,nu:12,nv:12,
  sweepAxis:'u',outputMode:'sweep',wScale:1,clampAbs:null,showIsolines:false,isolinesCountU:7,isolinesCountV:7,
  mapMode:'standard',sheetCount:2,sheetMode:'all',sheetIndex:0,branchCutAngle:0,
};
const mesh: ComplexMapTask = {kind:'mesh',spec,options:DEFAULT_COMPLEX_MAP_MESH_OPTIONS};
const toolInput={source:complexMapAnalysisSource(spec),tab:'series' as const,contour:DEFAULT_CONTOUR,series:DEFAULT_SERIES,snapshots:[]};
const outsideCircle = { ...DEFAULT_CONTOUR, center: { re: 1.2, im: 0 }, radius: .4 };
const touchingCircle = { ...outsideCircle, center: { re: .4, im: 0 } };
const clockwiseTriangle = {
  ...DEFAULT_CONTOUR,
  kind: 'polygon' as const,
  vertices: [{ re: -.5, im: -.5 }, { re: 0, im: .5 }, { re: .5, im: -.5 }],
};
const contourComparison = {
  kind: 'contour-comparison',
  source: complexMapAnalysisSource({ ...spec, fExpr: '1/z' }),
  a: outsideCircle,
  b: clockwiseTriangle,
} satisfies ComplexMapTask;
const sliceSources=computeComplexMapTools({...toolInput,tab:'families',snapshots:[-1,-.8].map(parameter=>({
  spec:{...spec,...parameterFamilySpec(3,parameter)},parameter,family:3,
}))}).snapshotFeatures;

class Port {
  onmessage: Worker['onmessage']=null; onerror: Worker['onerror']=null; onmessageerror: Worker['onmessageerror']=null;
  request: ComplexMapTaskRequest|undefined;
  terminate=vi.fn();
  postMessage=vi.fn((request:ComplexMapTaskRequest)=>{this.request=structuredClone(request);});
  response(){const r=this.request!;return {...r,kind:r.task.kind,type:'result',result:structuredClone(computeComplexMapTask(r.task))};}
  send(message:unknown=this.response()){this.onmessage?.call(this as unknown as Worker,new MessageEvent('message',{data:message}));}
}
const clients:ComplexMapTaskWorkerClient[]=[];
function fixture(timeoutMs=30000){const ports:Port[]=[];const client=new ComplexMapTaskWorkerClient({timeoutMs,createWorker:()=>{const p=new Port();ports.push(p);return p as unknown as ComplexMapTaskPort;}});clients.push(client);return {client,ports};}
afterEach(()=>{clients.splice(0).forEach(c=>c.dispose());vi.useRealTimers();vi.unstubAllGlobals();});

describe('Complex calculations across a data-only worker boundary',()=>{
  it('preserves phase, sheet and error colors and leaves viewer input buffers attached',()=>{
    for(const source of [spec,{...spec,mapMode:'riemann' as const,algebraicEquation:'w^2-z=0'}]){
      const uvs=new Float32Array([.5,.5,1,1]),vertexSheets=new Uint8Array([0,1]);
      for(const errors of [undefined,new Float32Array([0,.025])]){
        const task={kind:'colors' as const,spec:source,uvs,vertexSheets,errors,bands:true,tolerance:.025};
        const result=computeComplexMapTask(structuredClone(task)) as {colors:Float32Array};
        expect(result.colors).toEqual(buildComplexMapPhaseColors(source,uvs,true,vertexSheets,errors,.025));
        expect(structuredClone(result,{transfer:complexMapTaskTransferBuffers(result)}).colors).toHaveLength(6);
        expect(uvs.byteLength).toBe(16);expect(vertexSheets.byteLength).toBe(2);if(errors)expect(errors.byteLength).toBe(8);
      }
    }
    const errors=buildComplexMapPhaseColors({...spec,fExpr:'invalid('},new Float32Array([0,0]),false,undefined,new Float32Array([.025]));
    expect(Array.from(errors).every(Number.isFinite)).toBe(true);
    expect(errors[0]).toBe(1);expect(errors[2]).toBe(0);
  });
  it('rejects color arrays that cannot describe the mesh',()=>{
    expect(()=>computeComplexMapTask({kind:'colors',spec,uvs:new Float32Array(3),bands:false,tolerance:.025})).toThrow('vertices');
    expect(()=>computeComplexMapTask({kind:'colors',spec,uvs:new Float32Array(4),errors:new Float32Array(1),bands:false,tolerance:.025})).toThrow('vertices');
  });
  it('preserves uniform and adaptive mesh kernels and transfers each new buffer once',()=>{
    expect(computeComplexMapMesh(spec,DEFAULT_COMPLEX_MAP_MESH_OPTIONS)).toEqual(buildComplexMapSweep(spec).build);
    const options={...DEFAULT_COMPLEX_MAP_MESH_OPTIONS,adaptive:true,maximumDepth:1};
    const result=computeComplexMapMesh(spec,options);
    expect(result).toEqual(buildAdaptiveComplexMap(spec,options).build);
    const buffers=complexMapTaskTransferBuffers(result);
    expect(new Set(buffers).size).toBe(buffers.length);
    const originalPositions=Array.from(result.positions);
    const received=structuredClone(result,{transfer:buffers});
    expect(result.positions.byteLength).toBe(0);
    expect(Array.from(received.positions)).toEqual(originalPositions);
    expect(received.indices.length).toBeGreaterThan(0);
    expect(spec.nu).toBe(12);
  });
  it.each([{...spec,uMin:NaN},{...spec,vMax:spec.vMin},{...spec,nu:Infinity},{...spec,nv:1001}])('rejects invalid or unbounded geometry input',source=>{
    expect(()=>computeComplexMapMesh(source,DEFAULT_COMPLEX_MAP_MESH_OPTIONS)).toThrow();
  });
  it('keeps plane lines split at logarithmic cuts and returns exact mathematical candidates',()=>{
    const grid=computeComplexMapPlaneGrid({...spec,fExpr:'log(z)',vMin:-1.9,vMax:2.1});
    expect(grid.zLines).toHaveLength(18);expect(grid.wLines).toHaveLength(18);
    expect(grid.wLines.some(line=>line.some(z=>!Number.isFinite(z.re)))).toBe(true);
    expect(grid.extent).toBeGreaterThan(0);
    for(const p of grid.candidates){expect(p.value.re).toBeCloseTo(Math.log(Math.hypot(p.u,p.v)),10);expect(p.value.im).toBeCloseTo(Math.atan2(p.v,p.u),10);}
  });
  it('preserves contour qualification, coefficients and local series evaluation without cloning functions',()=>{
    const series=computeComplexMapTools(toolInput);
    expect(()=>structuredClone(series)).not.toThrow();
    expect(series.seriesData).not.toHaveProperty('evaluate');
    const restored=restoreComplexMapSeries(series.seriesData!,DEFAULT_SERIES);
    const direct=computeComplexSeries(toolInput.source,DEFAULT_SERIES);
    expect(restored.coefficients).toEqual(direct.coefficients);
    expect(restored.evaluate({re:.3,im:.2})).toEqual(direct.evaluate({re:.3,im:.2}));
    const input={...toolInput,source:{...toolInput.source,fExpr:'1/z'},tab:'contours' as const};
    expect(computeComplexMapTools(input).contourResult).toEqual(analyzeContour(input.source,DEFAULT_CONTOUR));
    const failed=computeComplexMapTools({...toolInput,series:{...DEFAULT_SERIES,radius:0}}).seriesData!;
    expect(restoreComplexMapSeries(failed,DEFAULT_SERIES).evaluate({re:0,im:0})).toBeNull();
  });
  it('continues algebraic roots and calculates snapshots only for the active tool',()=>{
    const source={...spec,algebraicEquation:'w^2-z=0',mapMode:'riemann' as const};
    const input={...toolInput,source,tab:'algebraic' as const,snapshots:[{spec:source,parameter:1,family:0}]};
    const result=computeComplexMapTools(input);
    expect(result.continuation?.permutation).toEqual([1,0]);
    expect(result.snapshotFeatures).toEqual([]);
    const snapshots=computeComplexMapTools({...input,tab:'families'}).snapshotFeatures;
    expect(snapshots).toHaveLength(1);expect(snapshots[0].branches).toHaveLength(1);
    expect(()=>structuredClone(snapshots)).not.toThrow();
  });
  it('re-embeds the same tool result for display edits and calculates error tiles off-thread',()=>{
    const tools=computeComplexMapTools(toolInput);
    const input={built:spec,tools,series:DEFAULT_SERIES,tab:'series',family:0};
    const one=computeComplexMapOverlays(input);
    const three=computeComplexMapOverlays({...input,built:{...spec,wScale:3}});
    expect(one.errorTiles.length).toBeGreaterThan(0);
    expect(three.errorTiles).toEqual(one.errorTiles);
    expect(three.visuals.wLines).toEqual(one.visuals.wLines);
    expect(three.visuals.surfaceLines[0][0].y).toBeCloseTo(3*one.visuals.surfaceLines[0][0].y,10);
  });
  it('keeps unqualified Taylor coefficients out of cloned worker results and overlays',()=>{
    const built={...spec,fExpr:'exp(z)/(z-0.25)'};
    const tools=structuredClone(computeComplexMapTools({...toolInput,source:complexMapAnalysisSource(built)}));
    expect(tools.seriesData?.error).toContain('Taylor coefficients withheld');
    expect(tools.seriesData?.coefficients).toEqual([]);
    const overlays=computeComplexMapOverlays({built,tools,series:DEFAULT_SERIES,tab:'series',family:0});
    expect(overlays.errorTiles).toEqual([]);
    expect(overlays.visuals).toEqual({zLines:[],wLines:[],surfaceLines:[]});
  });
  it('round-trips Taylor resolution and withholds unreliable error tiles', () => {
    const built = { ...spec, fExpr: 'exp(z)' };
    const source = complexMapAnalysisSource(built);
    const series = { ...DEFAULT_SERIES, radius: .001, order: 16 };
    const direct = computeComplexSeries(source, series);
    const tools = structuredClone(computeComplexMapTools({ ...toolInput, source, series }));
    const restored = restoreComplexMapSeries(tools.seriesData!, series);
    expect(restored.taylorResolution).toEqual(direct.taylorResolution);
    expect(restored.coefficients).toEqual(direct.coefficients);
    expect(restored.evaluate({ re: .0005, im: .0002 })).toEqual(direct.evaluate({ re: .0005, im: .0002 }));
    expect(restored.evaluate({ re: .1, im: 0 })).toBeNull();
    const overlays = computeComplexMapOverlays({ built, tools, series, tab: 'series', family: 0 });
    expect(overlays.errorTiles).toEqual([]);
    expect(overlays.visuals.wLines).toHaveLength(1);
  });
  it.each([.53,.5])('reports and splits a saved family pole at z = -%s',parameter=>{
    const source={...spec,fExpr:`(z-${parameter})/(z+${parameter})`,outputMode:'both' as const,wScale:3};
    const tool=computeComplexMapTools({...toolInput,tab:'families',snapshots:[{spec:source,parameter,family:2}]});
    const {visuals,snapshotGaps}=computeComplexMapOverlays({built:spec,tools:tool,series:DEFAULT_SERIES,tab:'families',family:2});
    const imageSlices=visuals.wLines.filter(line=>line.color==='#64748b');
    expect(snapshotGaps).toMatchObject([[{imaginary:0,intervals:[{reasons:['pole']}]}]]);
    const [interval]=snapshotGaps[0][0].intervals;
    expect(interval.start).toBeLessThanOrEqual(-parameter);
    expect(interval.end).toBeGreaterThanOrEqual(-parameter);
    expect(interval.end-interval.start).toBeLessThan(.005);
    expect(imageSlices).toHaveLength(4);
    expect(visuals.surfaceLines).toHaveLength(8);
    const centerSlices=visuals.surfaceLines.filter(line=>line.every(point=>point.z===0));
    expect(centerSlices).toHaveLength(4);
    expect(centerSlices.every(line=>line.every(p=>p.x< -parameter)||line.every(p=>p.x> -parameter))).toBe(true);
    expect(visuals.surfaceLines[0][0].y).toBeCloseTo(3*imageSlices[0].points[0].re,12);
    expect(visuals.surfaceLines[1][0].y).toBeCloseTo(3*imageSlices[0].points[0].im,12);
  });
  it('reports branch cut evidence for a logarithm and a rotated two-sheet root',()=>{
    const log={...spec,fExpr:'log(z)',outputMode:'re' as const};
    const root={...spec,fExpr:'z',branchCutAngle:Math.PI/2,mapMode:'riemann' as const,outputMode:'re' as const};
    const tool=computeComplexMapTools({...toolInput,tab:'families',snapshots:[log,root].map(source=>({spec:source,parameter:1,family:0}))});
    const {visuals,snapshotGaps}=computeComplexMapOverlays({built:spec,tools:tool,series:DEFAULT_SERIES,tab:'families',family:0});
    expect(snapshotGaps[0].map(gap=>gap.imaginary)).toEqual([0]);
    expect(snapshotGaps[0][0].intervals.some(range=>range.reasons.includes('branch-cut'))).toBe(true);
    expect(snapshotGaps[1]).toMatchObject([{imaginary:-.5,intervals:[{reasons:['branch-cut']}]},{imaginary:0,intervals:[{reasons:['branch-cut']}]}]);
    for (const gap of snapshotGaps[1]) {
      expect(gap.intervals).toHaveLength(1);
      expect(gap.intervals[0].start).toBeLessThan(0);
      expect(gap.intervals[0].end).toBeGreaterThan(0);
      expect(gap.intervals[0].end-gap.intervals[0].start).toBeLessThan(.005);
    }
    const crossedRows=visuals.surfaceLines.filter(line=>line.every(p=>p.z===0||p.z===-.5));
    expect(crossedRows.filter(line=>line.every(p=>p.x<=0)||line.every(p=>p.x>=0)).length).toBeGreaterThanOrEqual(4);
  });
  it('leaves an unclassified sample gap unresolved and skips slices outside the saved domain',()=>{
    const unknown={...spec,fExpr:'exp(z)/z',outputMode:'re' as const};
    const narrow={...spec,fExpr:'z',vMin:.25,vMax:.75};
    const tool=computeComplexMapTools({...toolInput,tab:'families',snapshots:[unknown,narrow].map(source=>({spec:source,parameter:1,family:0}))});
    const {visuals,snapshotGaps}=computeComplexMapOverlays({built:spec,tools:tool,series:DEFAULT_SERIES,tab:'families',family:0});
    expect(snapshotGaps).toMatchObject([[{imaginary:0,intervals:expect.arrayContaining([{start:expect.any(Number),end:expect.any(Number),reasons:['unresolved']}])}],[]]);
    const center=visuals.surfaceLines.filter(line=>line.every(p=>p.z===0));
    expect(center).toHaveLength(2);
    expect(center.every(line=>line.every(p=>p.x<0)||line.every(p=>p.x>0))).toBe(true);
  });
  it('narrows the gap near an off-grid singularity without inferring its cause from steepness',()=>{
    const source={...spec,fExpr:'exp(z)/(z-0.53)',outputMode:'re' as const};
    const tool=computeComplexMapTools({...toolInput,tab:'families',snapshots:[{spec:source,parameter:1,family:0}]});
    const {visuals,snapshotGaps}=computeComplexMapOverlays({built:spec,tools:tool,series:DEFAULT_SERIES,tab:'families',family:0});
    expect(snapshotGaps).toMatchObject([[{imaginary:0,intervals:expect.arrayContaining([{start:expect.any(Number),end:expect.any(Number),reasons:['unresolved']}])}]]);
    const {intervals}=snapshotGaps[0][0];
    const aroundPole=intervals.find(({start,end})=>start<.53&&end>.53);
    expect(aroundPole).toBeDefined();
    expect(aroundPole!.end-aroundPole!.start).toBeLessThan(.012);
    const center=visuals.surfaceLines.filter(line=>line.every(point=>point.z===0));
    expect(center.every(line=>line.every(point=>point.x<.53)||line.every(point=>point.x>.53))).toBe(true);
  });
  it('finds two branch cut crossings inside a single coarse span',()=>{
    const source={...spec,fExpr:'log(-1+i*(z-0.02)*(z-0.04))',outputMode:'re' as const};
    const tool=computeComplexMapTools({...toolInput,tab:'families',snapshots:[{spec:source,parameter:1,family:0}]});
    const {visuals,snapshotGaps}=computeComplexMapOverlays({built:spec,tools:tool,series:DEFAULT_SERIES,tab:'families',family:0});
    const center=snapshotGaps[0].find(gap=>gap.imaginary===0);
    expect(center?.intervals.map(range=>range.reasons)).toEqual([['branch-cut'],['branch-cut']]);
    expect(center?.intervals).toHaveLength(2);
    for (const crossing of [.02,.04]) {
      const interval=center?.intervals.find(({start,end})=>start<crossing&&end>crossing);
      expect(interval).toBeDefined();
      expect(interval!.end-interval!.start).toBeLessThan(.005);
      expect(visuals.surfaceLines.filter(line=>line.every(p=>p.z===0)).some(line=>line.some(p=>p.x<crossing)&&line.some(p=>p.x>crossing))).toBe(false);
    }
  });
  it('keeps steep affine and strongly curved continuous spans connected',()=>{
    for (const fExpr of ['1000000*z','exp(32*(z-0.53))']) {
      const source={...spec,fExpr,outputMode:'re' as const};
      const tool=computeComplexMapTools({...toolInput,tab:'families',snapshots:[{spec:source,parameter:1,family:0}]});
      const {visuals,snapshotGaps}=computeComplexMapOverlays({built:spec,tools:tool,series:DEFAULT_SERIES,tab:'families',family:0});
      expect(snapshotGaps).toEqual([[]]);
      expect(visuals.surfaceLines).toHaveLength(3);
      for (const line of visuals.surfaceLines) {
        expect(line[0].x).toBe(source.uMin);
        expect(line.at(-1)?.x).toBe(source.uMax);
        if (fExpr.startsWith('exp')) expect(line.length).toBeGreaterThan(65);
      }
    }
  });
  it('distinguishes estimated collisions in a saved algebraic family from rational poles',()=>{
    const source={...spec,uMin:-1.5,algebraicEquation:'w^2-z^2+(0.5)=0',mapMode:'riemann' as const,outputMode:'re' as const};
    const tool=computeComplexMapTools({...toolInput,tab:'families',snapshots:[{spec:source,parameter:.5,family:3}]});
    const {visuals,snapshotGaps}=computeComplexMapOverlays({built:spec,tools:tool,series:DEFAULT_SERIES,tab:'families',family:3});
    expect(snapshotGaps[0].find(gap=>gap.imaginary===0)?.intervals.flatMap(range=>range.reasons)).toContain('branch-collision');
    expect(snapshotGaps[0].flatMap(gap=>gap.intervals.flatMap(range=>range.reasons))).not.toContain('pole');
    const center=visuals.surfaceLines.filter(line=>line.every(p=>p.z===0));
    for (const root of [-Math.sqrt(.5),Math.sqrt(.5)]) {
      expect(center.some(line=>line.some(p=>p.x<root)&&line.some(p=>p.x>root))).toBe(false);
    }
  });
  it('finds a branch collision on a custom slice outside the three defaults',()=>{
    const {imaginary,slices}=computeComplexMapSnapshotSlice(sliceSources,1);
    expect(imaginary).toBe(1);
    expect(slices[0]?.intervals.some(({start,end,reasons})=>start<=0&&end>=0&&reasons.includes('branch-collision'))).toBe(true);
    expect(slices[1]?.intervals.some(({reasons})=>reasons.includes('branch-collision'))).toBe(false);
  });
  it('separates unresolved evidence, a smooth slice, and a slice outside the domain',()=>{
    const unknown={snapshot:{spec:{...spec,fExpr:'exp(z)/(z-(0.53+0.25*i))'},parameter:1,family:0},branches:[]};
    const smooth={snapshot:{spec:{...spec,fExpr:'z',vMax:.25},parameter:1,family:0},branches:[]};
    const {slices}=computeComplexMapSnapshotSlice([unknown,smooth],.25);
    expect(slices[0]?.intervals.some(({start,end,reasons})=>start<.53&&end>.53&&reasons.includes('unresolved'))).toBe(true);
    expect(slices[0]?.intervals.every(({reasons})=>reasons.length===1&&reasons[0]==='unresolved')).toBe(true);
    expect(slices[1]).toEqual({imaginary:.25,intervals:[]});
    expect(computeComplexMapSnapshotSlice([smooth],.26).slices).toEqual([null]);
    expect(()=>computeComplexMapSnapshotSlice([smooth],Infinity)).toThrow('finite');
  });
});

describe('saved contour comparison', () => {
  it('keeps the integrals and image windings separate and subtracts A from B', () => {
    const { source, a, b } = contourComparison;
    const result = compareComplexMapContours(source, a, b);
    expect(result.a).toMatchObject({ integral: { qualified: true, value: { re: expect.closeTo(0, 7), im: expect.closeTo(0, 7) } }, winding: 0 });
    expect(result.b).toMatchObject({ integral: { qualified: true, value: { re: expect.closeTo(0, 7), im: expect.closeTo(-2 * Math.PI, 7) } }, winding: 1 });
    expect(result.difference?.value).toEqual({ re: expect.closeTo(0, 7), im: expect.closeTo(-2 * Math.PI, 7) });
    expect(result.difference?.error).toBe(result.a.integral.error + result.b.integral.error);
    expect(compareComplexMapContours(source, b, a).difference?.value.im).toBeCloseTo(2 * Math.PI, 7);
  });

  it('keeps valid evidence when the other path touches a pole', () => {
    const result = compareComplexMapContours(contourComparison.source, outsideCircle, touchingCircle);
    expect(result.a).toMatchObject({ integral: { qualified: true }, winding: 0 });
    expect(result.b).toMatchObject({ integral: { qualified: false }, winding: null, windingIssue: 'pole' });
    expect(result.b.path.length).toBeGreaterThan(3);
    expect(result.difference).toBeNull();
  });
});

describe('preimage counts in a saved circle', () => {
  const circle = { kind: 'circle' as const, center: { re: 0, im: 0 }, radius: 1 };
  const reciprocal = { ...spec, fExpr: '1/z' };
  it.each([[.5, -1, 0], [2, 0, 1], [1.01, 0, 1]])('counts the target %s with enclosed pole multiplicity', (re, winding, count) => {
    expect(countComplexContourPreimages(reciprocal, circle, { re, im: 0 })).toMatchObject({
      winding, poleMultiplicity: 1, count,
    });
  });

  it.each([1e-12, 1, 1e12])('preserves reciprocal counts and boundary refusal at output scale %s', scale => {
    const source = { ...spec, fExpr: `${scale}/z` };
    for (const [multiple, winding, count] of [[.5, -1, 0], [2, 0, 1]]) {
      expect(countComplexContourPreimages(source, circle, { re: multiple * scale, im: 0 })).toMatchObject({
        winding, windingIssue: null, poleMultiplicity: 1, count,
      });
    }
    expect(countComplexContourPreimages(source, circle, { re: scale, im: 0 })).toMatchObject({
      count: null, windingIssue: 'near-zero',
    });
    const theta = .37;
    const offSample = countComplexContourPreimages(source, circle, {
      re: scale * Math.cos(theta), im: -scale * Math.sin(theta),
    });
    expect(offSample.count).toBeNull();
    expect(offSample.windingSamples).toBeLessThanOrEqual(32768);
  });

  it('distinguishes a small translated image from a target difference near rounding precision', () => {
    const target = { re: 1, im: 0 };
    expect(countComplexContourPreimages({ ...spec, fExpr: '1+1e-12*z' }, circle, target)).toMatchObject({
      winding: 1, windingIssue: null, poleMultiplicity: 0, count: 1,
    });
    for (const fExpr of ['1+1e-14*z', '1+1e-16*z']) {
      expect(countComplexContourPreimages({ ...spec, fExpr }, circle, target)).toMatchObject({
        winding: null, windingIssue: 'near-zero', windingSamples: 1, count: null,
      });
    }
  });

  it('counts multiple preimages with their multiplicity', () => {
    expect(countComplexContourPreimages({ ...spec, fExpr: '1/z^2' }, circle, { re: 2, im: 0 })).toMatchObject({
      winding: 0, poleMultiplicity: 2, count: 2,
    });
  });

  it('counts the target using only the enclosed quadratic pole and withholds contact or ambiguous poles', () => {
    const split = { ...spec, fExpr: '1/((z-1)*(z-1.0003))' };
    const savedCircle = { kind: 'circle' as const, center: { re: .9991, im: 0 }, radius: .001 };
    const target = { re: 20_000_000, im: 0 };
    expect(countComplexContourPreimages(split, savedCircle, target)).toMatchObject({ winding: 0, poleMultiplicity: 1, count: 1 });
    expect(countComplexContourPreimages(split, { ...savedCircle, center: { re: .9993, im: 0 } }, target)).toMatchObject({
      winding: null, windingIssue: 'pole', poleMultiplicity: null, count: null,
    });
    expect(countComplexContourPreimages({ ...spec, fExpr: '1/((z-1)*(z-1.00000001))' }, savedCircle, target)).toMatchObject({
      winding: null, poleMultiplicity: null, count: null, issue: expect.stringContaining('Quadratic poles could not be resolved'),
    });
  });

  it('keeps target contact unresolved, including an off-sample double contact', () => {
    expect(countComplexContourPreimages(reciprocal, circle, { re: 1, im: 0 })).toMatchObject({
      winding: null, windingIssue: 'near-zero', count: null,
    });
    const theta = .37;
    expect(countComplexContourPreimages(reciprocal, circle, { re: Math.cos(theta), im: -Math.sin(theta) })).toMatchObject({
      winding: null, count: null,
    });
    const doubled = countComplexContourPreimages({ ...spec, fExpr: '(z^2-z+1)^2+2' }, circle, { re: 2, im: 0 });
    expect(doubled).toMatchObject({ winding: null, count: null });
    expect(doubled.windingSamples).toBeGreaterThan(0);
    expect(doubled.windingSamples).toBeLessThanOrEqual(32768);
    expect(analyzeContour(reciprocal, DEFAULT_CONTOUR).integral.value.im).toBeCloseTo(2 * Math.PI, 7);
  });

  it('withholds a count when the circle touches a pole or hole, leaves the domain, or has ambiguous cancellation', () => {
    const target = { re: 1, im: 0 };
    expect(countComplexContourPreimages(reciprocal, { ...circle, center: { re: .6, im: .8 } }, target)).toMatchObject({
      winding: null, windingIssue: 'pole', poleMultiplicity: null, count: null,
    });
    expect(countComplexContourPreimages(reciprocal, circle, target)).toMatchObject({ count: null });
    expect(countComplexContourPreimages({ ...reciprocal, uMax: .5 }, circle, target)).toMatchObject({
      winding: null, count: null, issue: 'The saved circle must lie inside the built domain.',
    });
    expect(countComplexContourPreimages({ ...spec, fExpr: '(z^3-z^2)/(z-1)' }, circle, { re: .25, im: 0 })).toMatchObject({
      winding: null, count: null, issue: 'A removable point lies on or near the saved circle.',
    });
    expect(countComplexContourPreimages({ ...spec, fExpr: '(z-0.50000000000001)/(z-0.5)' }, circle, target)).toMatchObject({
      winding: null, count: null, issue: expect.stringContaining('could not be classified'),
    });
    expect(countComplexContourPreimages({ ...spec, fExpr: 'exp(z)' }, circle, target)).toMatchObject({
      winding: null, count: null, issue: expect.stringContaining('Rational pole information'),
    });
  });
});

describe('sampled closest boundary approach', () => {
  const source = { ...spec, fExpr: '1/z' };
  const region = { kind: 'circle', center: { re: 0, im: 0 }, radius: 1 } as const;
  const contact = { re: .6, im: .8 };
  const separated = { re: .606, im: .808 };

  it.each([[contact, 0, null], [separated, .01, 1]] as const)(
    'refines the mapped circle approach to %j independently of winding', async (target, gap, count) => {
      expect(countComplexContourPreimages(source, region, target).count).toBe(count);
      const { client, ports } = fixture();
      const pending = client.run({ kind: 'contour-boundary-approach', source, region, target });
      ports[0].send();
      const { closest, samples, unavailableSamples } = await pending;
      expect(samples).toBeLessThanOrEqual(320);
      expect(unavailableSamples).toBe(0);
      expect(Math.abs(closest!.gap - gap)).toBeLessThan(1e-5);
      expect(Math.hypot(closest!.z.re - .6, closest!.z.im + .8)).toBeLessThan(1e-5);
      expect(Math.hypot(closest!.w.re - .6, closest!.w.im - .8)).toBeLessThan(1e-5);
    },
  );

  it('refines across the periodic seam and records undefined pole samples', () => {
    const seam = findCircleBoundaryApproach(source, region, { re: Math.cos(.002), im: Math.sin(.002) });
    expect(seam).toMatchObject({ closest: { gap: expect.any(Number) }, unavailableSamples: 0 });
    expect(seam.closest!.gap).toBeLessThan(1e-5);
    const pole = findCircleBoundaryApproach({ ...source, fExpr: '1/(z-1)' }, region, { re: -.5, im: 0 });
    expect(pole).toMatchObject({ closest: { z: { re: -1 }, gap: expect.any(Number) }, unavailableSamples: 1 });
  });

  it('discards a delayed approach when the target changes', async () => {
    const { client, ports } = fixture();
    const request = { kind: 'contour-boundary-approach', source, region } as const;
    const old = client.run({ ...request, target: contact }).catch(error => error.name);
    const stale = ports[0].response();
    const onMessage = ports[0].onmessage!;
    const current = client.run({ ...request, target: separated });
    expect(await old).toBe('AbortError');
    onMessage.call(ports[0] as unknown as Worker, new MessageEvent('message', { data: stale }));
    ports[1].send();
    expect((await current).closest!.gap).toBeCloseTo(.01, 6);
  });
});

describe('preimage counts with a certified removable hole', () => {
  const source = { ...spec, fExpr: '(z^3-z^2)/(z-1)' };
  const region = { kind: 'circle', center: { re: 0, im: 0 }, radius: 1.5 } as const;

  it.each([[1, 1, [-1]], [.25, 0, [-.5, .5]]] as const)(
    'counts and pins preimages of %s in the original domain', async (re, excludedHoleMultiplicity, roots) => {
      const target = { re, im: 0 };
      const { client, ports } = fixture();
      const countPending = client.run({ kind: 'contour-preimages', source, region, target });
      ports[0].send();
      await expect(countPending).resolves.toMatchObject({ winding: 2, poleMultiplicity: 0, excludedHoleMultiplicity, count: roots.length });
      const locationsPending = client.run({ kind: 'contour-preimage-locations', source, region, target, expectedCount: roots.length });
      ports[1].send();
      const { candidates, remaining } = await locationsPending;
      expect(candidates).toHaveLength(roots.length);
      expect(remaining).toBe(0);
      for (const [i, root] of roots.entries()) {
        expect(Math.hypot(candidates[i].u - root, candidates[i].v)).toBeLessThan(1e-6);
        expect(candidates[i].count).toBe(1);
      }
    },
  );

  it('subtracts the full order at a matching hole, including a non-unit linear denominator', () => {
    expect(countComplexContourPreimages({ ...source, fExpr: 'z^3/(2*z)' }, region, { re: 0, im: 0 })).toMatchObject({
      winding: 2, excludedHoleMultiplicity: 2, count: 0,
    });
    expect(countComplexContourPreimages({ ...source, fExpr: '(8*z^3-1)/(2*z-1)' }, region, { re: 3, im: 0 })).toMatchObject({
      winding: 2, excludedHoleMultiplicity: 1, count: 1,
    });
  });

  it('withholds a pin where a valid root and a matching hole share its evidence disk', () => {
    const closeRoot = {
      ...source, fExpr: '(z^3-3.0009765625*z^2+3.001953125*z-1.0009765625)/(z-1)',
    };
    const target = { re: 0, im: 0 };
    expect(countComplexContourPreimages(closeRoot, region, target)).toMatchObject({
      winding: 2, excludedHoleMultiplicity: 1, count: 1,
    });
    expect(locateComplexContourPreimages(closeRoot, region, target, 1)).toMatchObject({ candidates: [], remaining: 1 });
  });

  it('keeps targets outside the certified scope unresolved when the contour surrounds the hole', () => {
    expect(countComplexContourPreimages(source, region, { re: 1, im: .25 })).toMatchObject({
      winding: 2, excludedHoleMultiplicity: null, count: null, issue: expect.stringContaining('removable point'),
    });
  });
});

describe('preimage counts in a saved polygon', () => {
  const source = { ...spec, fExpr: '(z^2-1)/z' };
  const vertices = [
    [-1.5, -.5], [-.5, -.5], [-.5, .5], [.5, .5], [.5, -.5], [1.5, -.5], [1.5, 1.5], [-1.5, 1.5],
  ].map(([re, im]) => ({ re, im }));
  const target = { re: 0, im: 0 };

  it('locates both preimages around the notch and excludes the root in the notch', async () => {
    const source = { ...spec, fExpr: 'z^3-z' };
    const region = { kind: 'polygon', vertices } as const;
    expect(countComplexContourPreimages(source, region, target).count).toBe(2);
    const { client, ports } = fixture();
    const pending = client.run({ kind: 'contour-preimage-locations', source, region, target, expectedCount: 2 });
    ports[0].send();
    const { candidates } = await pending;
    expect(candidates).toHaveLength(2);
    for (const [i, re] of [-1, 1].entries()) {
      expect(Math.hypot(candidates[i].u - re, candidates[i].v)).toBeLessThan(1e-6);
      expect(candidates[i].inverse?.converged).toBe(true);
    }
  });

  it('measures image winding and preimages of a tiny scaled identity on a square', () => {
    const scaledIdentity = { ...spec, fExpr: '1e-12*z' };
    const square = [{ re: -1, im: -1 }, { re: 1, im: -1 }, { re: 1, im: 1 }, { re: -1, im: 1 }];
    const region = { kind: 'polygon', vertices: square } as const;
    expect(analyzeContour(scaledIdentity, { ...DEFAULT_CONTOUR, ...region })).toMatchObject({
      winding: 1, windingIssue: null, argumentPrediction: 1,
    });
    expect(countComplexContourPreimages(scaledIdentity, region, target)).toMatchObject({
      winding: 1, windingIssue: null, poleMultiplicity: 0, count: 1,
    });
  });

  it('finds both preimages around a concave notch without including the pole', () => {
    for (const [order, signedWinding] of [[vertices, 2], [[...vertices].reverse(), -2]] as const) {
      const saved = structuredClone(order);
      const request = { kind: 'contour-preimages', source, region: { kind: 'polygon', vertices: order }, target } as const;
      expect(computeComplexMapTask(request)).toMatchObject({ winding: 2, poleMultiplicity: 0, count: 2 });
      expect(analyzeContour(source, { ...DEFAULT_CONTOUR, kind: 'polygon', vertices: order }).winding).toBe(signedWinding);
      expect(order).toEqual(saved);
    }
  });

  it('normalizes the count without reversing the signed contour integral', () => {
    const reciprocal = { ...spec, fExpr: '1/z' };
    const square = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([re, im]) => ({ re, im }));
    for (const [order, sign] of [[square, 1], [[...square].reverse(), -1]] as const) {
      const result = countComplexContourPreimages(reciprocal, { kind: 'polygon', vertices: order }, { re: 2, im: 0 });
      expect(result).toMatchObject({ winding: 0, poleMultiplicity: 1, count: 1 });
      const contour = analyzeContour(reciprocal, { ...DEFAULT_CONTOUR, kind: 'polygon', vertices: order });
      expect(contour.integral.qualified).toBe(true);
      expect(contour.integral.value.im).toBeCloseTo(sign * 2 * Math.PI, 7);
    }
  });

  it('withholds counts for a target or pole on the interior of a polygon edge', () => {
    expect(countComplexContourPreimages(source, { kind: 'polygon', vertices }, { re: 5 / 6, im: 0 })).toMatchObject({
      count: null, windingIssue: 'near-zero', poleMultiplicity: 0,
    });
    const touching = vertices.map(point => point.im === .5 ? { ...point, im: 0 } : point);
    expect(countComplexContourPreimages(source, { kind: 'polygon', vertices: touching }, target)).toMatchObject({
      count: null, windingIssue: 'pole', poleMultiplicity: null, windingSamples: 0,
    });
  });

  it.each([
    [[[-1, -1], [1, 1], [-1, 1], [1, -1]], 'crosses or touches itself'],
    [[[-1, -1], [1, -1], [.5, -1], [1, 1], [-1, 1]], 'crosses or touches itself'],
    [[[-1, -1], [1, -1], [1, 1], [1, 1], [-1, 1]], 'zero-length'],
    [[[-1, -1], [3, -1], [1, 1]], 'inside the built domain'],
  ] as const)('rejects unsupported polygon geometry %j', (coords, issue) => {
    const points = coords.map(([re, im]) => ({ re, im }));
    expect(countComplexContourPreimages(source, { kind: 'polygon', vertices: points }, target)).toMatchObject({
      count: null, windingSamples: 0, issue: expect.stringContaining(issue),
    });
  });

  it('keeps polygon geometry and winding sampling bounded at the vertex limit', () => {
    const regular = (n: number) => Array.from({ length: n }, (_, i) => {
      const angle = 2 * Math.PI * i / n;
      return { re: Math.cos(angle), im: Math.sin(angle) };
    });
    const identity = { ...spec, fExpr: 'z' };
    const allowed = countComplexContourPreimages(identity, { kind: 'polygon', vertices: regular(MAX_PREIMAGE_POLYGON_VERTICES) }, target);
    expect(allowed).toMatchObject({ count: 1, winding: 1, poleMultiplicity: 0 });
    expect(allowed.windingSamples).toBeLessThanOrEqual(32768);
    const oversized = countComplexContourPreimages(identity, { kind: 'polygon', vertices: regular(MAX_PREIMAGE_POLYGON_VERTICES + 1) }, target);
    expect(oversized).toMatchObject({ count: null, windingSamples: 0, issue: expect.stringContaining('64 polygon vertices') });
  });
});

describe('preimage locations in a saved circle', () => {
  const region = { kind: 'circle', center: { re: 0, im: 0 }, radius: 1 } as const;
  const target = { re: 0, im: 0 };
  it('reports a single numerical location for a count with multiplicity two', () => {
    expect(countComplexContourPreimages(spec, region, target).count).toBe(2);
    const { candidates } = locateComplexContourPreimages(spec, region, target, 2);
    expect(candidates).toHaveLength(1);
    expect(Math.hypot(candidates[0].u, candidates[0].v)).toBeLessThan(1e-6);
    expect(candidates[0].count).toBe(2);
  });

  it('qualifies one local disk with count 12 for a flat inverse residual', async () => {
    const source = { ...spec, fExpr: '(z-0.137)^12' };
    const disk = { ...region, radius: 1.5 };
    expect(countComplexContourPreimages(source, disk, target).count).toBe(12);
    const { client, ports } = fixture();
    const pending = client.run({ kind: 'contour-preimage-locations', source, target, region: disk, expectedCount: 12 });
    ports[0].send();
    const { candidates, remaining } = await pending;
    expect(candidates).toHaveLength(1);
    const [qualified] = candidates;
    expect(qualified.count).toBe(12);
    expect(qualified.radius).toBeLessThanOrEqual(.006);
    expect(Math.hypot(qualified.u - .137, qualified.v)).toBeLessThan(qualified.radius);
    expect(remaining).toBe(0);
  });

  it('assigns separate local counts to a double root and a simple root', () => {
    const source = { ...spec, fExpr: 'z^2*(z-1)' };
    const disk = { ...region, radius: 1.5 };
    expect(countComplexContourPreimages(source, disk, target).count).toBe(3);
    const { candidates, remaining } = locateComplexContourPreimages(source, disk, target, 3);
    expect(candidates.map(candidate => candidate.count)).toEqual([2, 1]);
    candidates.forEach((candidate, i) => {
      expect(Math.hypot(candidate.u - i, candidate.v)).toBeLessThan(candidate.radius);
    });
    expect(remaining).toBe(0);
  });

  it('keeps the interior disk and withholds the disk that would cross the saved boundary', () => {
    const source = { ...spec, fExpr: 'z*(z-0.998)' };
    expect(countComplexContourPreimages(source, region, target).count).toBe(2);
    const { candidates, boundaryUncertain, remaining } = locateComplexContourPreimages(source, region, target, 2);
    expect(candidates).toHaveLength(1);
    expect(Math.hypot(candidates[0].u, candidates[0].v)).toBeLessThan(candidates[0].radius);
    expect(candidates[0].count).toBe(1);
    expect(boundaryUncertain).toBe(true);
    expect(remaining).toBe(1);
  });

  it('discards a delayed location reply when the search moves to another contour', async () => {
    const { client, ports } = fixture();
    const task = { kind: 'contour-preimage-locations', source: { ...spec, fExpr: 'z^2' },
      region: { ...region, radius: 1.5 }, target: { re: 1, im: 0 }, expectedCount: 2 } as const;
    const old = client.run(task).catch(error => error.name);
    const oldReply = ports[0].response();
    const saved = ports[0].onmessage!;
    const current = client.run({ ...task, region: { ...region, center: { re: 1, im: 0 }, radius: .5 }, expectedCount: 1 });
    expect(await old).toBe('AbortError');
    saved.call(ports[0] as unknown as Worker, new MessageEvent('message', { data: oldReply }));
    ports[1].send();
    const { candidates } = await current;
    expect(candidates).toHaveLength(1);
    expect(candidates[0].u).toBeCloseTo(1, 7);
  });
});

describe('Complex calculation worker lifecycle',()=>{
  const tasks:ComplexMapTask[]=[{kind:'colors',spec,uvs:new Float32Array([0,0,1,1]),bands:false,tolerance:.025},mesh,{kind:'grid',spec},{kind:'tools',input:toolInput},{kind:'overlays',input:{built:spec,tools:null,series:DEFAULT_SERIES,tab:'families',family:0}},{kind:'inverse',spec,target:{re:1,im:0},allSheets:true}];
  it.each(tasks)('round-trips $kind results and releases the owned worker',async task=>{
    const {client,ports}=fixture();const pending=client.run(task),response=ports[0].response();ports[0].send(response);
    expect(await pending).toEqual(response.result);expect(ports[0].terminate).toHaveBeenCalledOnce();expect(ports[0].onmessage).toBeNull();
  });
  it('interrupts old geometry and ignores saved late callbacks',async()=>{
    const {client,ports}=fixture();const old=client.run(mesh).catch(e=>e.name),reply=ports[0].response(),saved=ports[0].onmessage!;
    const latest=client.run({...mesh,spec:{...spec,wScale:3}});
    expect(await old).toBe('AbortError');saved.call(ports[0] as unknown as Worker,new MessageEvent('message',{data:reply}));
    ports[1].send();expect(await latest).toEqual(computeComplexMapTask({...mesh,spec:{...spec,wScale:3}}));
  });
  it('ignores a superseded slice callback and rejects evidence for the wrong coordinate',async()=>{
    const {client,ports}=fixture();
    const old=client.run({kind:'snapshot-slice',sources:sliceSources,imaginary:1}).catch(error=>error.name);
    const oldReply=ports[0].response(), saved=ports[0].onmessage!;
    const latest=client.run({kind:'snapshot-slice',sources:sliceSources,imaginary:1.5});
    expect(await old).toBe('AbortError');
    saved.call(ports[0] as unknown as Worker,new MessageEvent('message',{data:oldReply}));
    ports[1].send();
    expect((await latest).imaginary).toBe(1.5);
    const mismatch=client.run({kind:'snapshot-slice',sources:sliceSources,imaginary:3});
    ports[2].send({...ports[2].response(),result:{imaginary:4,slices:[null,null]}});
    await expect(mismatch).rejects.toThrow('requested coordinate');
  });
  it('cancels a superseded contour comparison and delivers evidence for the new ordered pair', async () => {
    const { client, ports } = fixture();
    const old = client.run({ ...contourComparison, b: touchingCircle }).catch(error => error.name);
    const oldReply = ports[0].response();
    const saved = ports[0].onmessage!;
    const latest = client.run(contourComparison);
    expect(await old).toBe('AbortError');
    saved.call(ports[0] as unknown as Worker, new MessageEvent('message', { data: oldReply }));
    ports[1].send();
    expect((await latest).difference?.value.im).toBeCloseTo(-2 * Math.PI, 7);
  });
  it('discards a late preimage count for a previous target', async () => {
    const { client, ports } = fixture();
    const task = {
      kind: 'contour-preimages',
      source: { ...spec, fExpr: '1/z' },
      region: { kind: 'circle', center: { re: 0, im: 0 }, radius: 1 },
      target: { re: .5, im: 0 },
    } satisfies ComplexMapTask;
    const previous = client.run(task).catch(error => error.name);
    const reply = ports[0].response();
    const saved = ports[0].onmessage!;
    const current = client.run({ ...task, target: { re: 2, im: 0 } });
    expect(await previous).toBe('AbortError');
    saved.call(ports[0] as unknown as Worker, new MessageEvent('message', { data: reply }));
    ports[1].send();
    await expect(current).resolves.toMatchObject({ winding: 0, poleMultiplicity: 1, count: 1 });
  });
  it('requires matching request identity, kind, version and result shape',async()=>{
    const {client,ports}=fixture();const promise=client.run(mesh),reply=ports[0].response();let settled=false;void promise.then(()=>{settled=true;});
    ports[0].send({...reply,key:'stale'});ports[0].send({...reply,requestId:99});await Promise.resolve();expect(settled).toBe(false);
    ports[0].send(reply);await promise;
    for(const patch of [{version:'old'},{kind:'tools'},{result:{}},{type:'unknown'}]){
      const request=client.run(mesh);ports.at(-1)!.send({...ports.at(-1)!.response(),...patch});await expect(request).rejects.toThrow();
    }
  });
  it('reports calculation, worker-load and decoding failures and can retry',async()=>{
    const {client,ports}=fixture();let pending=client.run(mesh);
    ports[0].send({...ports[0].response(),type:'error',error:'singular mesh'});await expect(pending).rejects.toThrow('singular mesh');
    pending=client.run(mesh);ports[1].onerror!.call(ports[1] as unknown as Worker,{message:'load failed'} as ErrorEvent);await expect(pending).rejects.toThrow('load failed');
    pending=client.run(mesh);ports[2].onmessageerror!.call(ports[2] as unknown as Worker,new MessageEvent('messageerror'));await expect(pending).rejects.toThrow('decoded');
    pending=client.run(mesh);ports[3].send();await expect(pending).resolves.toHaveProperty('positions');
  });
  it('cancels explicitly, disposes, and rejects deadlines without leaking workers',async()=>{
    vi.useFakeTimers();const {client,ports}=fixture(25);let pending=client.run(mesh);client.cancel();await expect(pending).rejects.toHaveProperty('name','AbortError');
    pending=client.run(mesh);client.dispose();await expect(pending).rejects.toHaveProperty('name','AbortError');
    pending=client.run(mesh);const rejection=expect(pending).rejects.toHaveProperty('name','TimeoutError');await vi.advanceTimersByTimeAsync(26);await rejection;
    expect(ports.every(p=>p.terminate.mock.calls.length===1)).toBe(true);expect(vi.getTimerCount()).toBe(0);
  });
  it('cleans up construction and postMessage errors',async()=>{
    const client=new ComplexMapTaskWorkerClient({createWorker:()=>{throw new Error('construct');}});await expect(client.run(mesh)).rejects.toThrow('construct');
    const port=new Port();port.postMessage.mockImplementation(()=>{throw new Error('post');});
    const posting=new ComplexMapTaskWorkerClient({createWorker:()=>port as unknown as ComplexMapTaskPort});await expect(posting.run(mesh)).rejects.toThrow('post');expect(port.terminate).toHaveBeenCalledOnce();
  });
  it('runs the actual worker entry point with transferable arrays and error envelopes',async()=>{
    const postMessage=vi.fn();const scope={onmessage:null as ((event:MessageEvent)=>void)|null,postMessage};vi.stubGlobal('self',scope);
    await import('../workers/complexMapTaskWorker');
    const request={requestId:1,key:'mesh:1',version:COMPLEX_MAP_TASK_VERSION,task:mesh};
    scope.onmessage!(new MessageEvent('message',{data:request}));
    const [reply,buffers]=postMessage.mock.calls[0];expect(reply.type).toBe('result');expect(buffers).toContain(reply.result.positions.buffer);
    expect(structuredClone(reply,{transfer:buffers}).result.indices.length).toBeGreaterThan(0);
    scope.onmessage!(new MessageEvent('message',{data:{...request,version:'old'}}));expect(postMessage.mock.calls[1][0]).toMatchObject({type:'error',requestId:1,key:request.key});
  });
});
