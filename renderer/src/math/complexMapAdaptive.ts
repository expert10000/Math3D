import { createComplexMapInspector } from './complexMapInspection';
import { getComplexMapBranches, complexMapTriangleTouchesCut } from './complexMapBranches';
import { matchAlgebraicRoots } from './complexAlgebraic';
import { inspectRationalFunction } from './rationalInspector';
import { DEFAULT_COMPLEX_MAP_MESH_OPTIONS, type ComplexMapMeshOptions, type ComplexMapSweepBuild, type ComplexMapSweepSpec } from './complexMapSweep';

/** Conforming quadtree: coarse edges include every neighboring leaf endpoint. */
export function buildAdaptiveComplexMap(spec: ComplexMapSweepSpec, options: ComplexMapMeshOptions = DEFAULT_COMPLEX_MAP_MESH_OPTIONS): { build?: ComplexMapSweepBuild; error?: string } {
  const inspector = createComplexMapInspector(spec);
  if (inspector.error) return { error: inspector.error };
  const depth = Math.max(0, Math.min(6, Math.round(options.maximumDepth)));
  const tolerance = Math.max(1e-5, Math.min(1, options.tolerance));
  const sheets = spec.sheetMode === 'all' ? Array.from({ length: inspector.count }, (_, i) => i) : [inspector.activeSheet];
  const components = spec.outputMode === 'both' ? 2 : 1;
  const budget = Math.max(1000, Math.min(120000, options.maximumVertices));
  let baseCells=8;while(baseCells>1&&baseCells**2*9*sheets.length*components>budget)baseCells/=2;
  const size=baseCells*2**depth;
  const rational = !spec.algebraicEquation && spec.inputMode === 'fz' ? inspectRationalFunction(spec.fExpr) : null;
  const exclusions = (rational?.poles ?? []).map(p => ({ ...p.point, radius: Math.max(0, options.exclusionRadius) }));
  const base = createComplexMapInspector({ ...spec, mapMode: 'standard' });
  const branches = spec.algebraicEquation ? [] : getComplexMapBranches(spec, (u, v) => base.evaluate(u, v)?.value ?? null);
  const uv = (x: number, y: number) => ({ re: spec.uMin + (spec.uMax - spec.uMin) * x / size, im: spec.vMin + (spec.vMax - spec.vMin) * y / size });
  const cache = new Map<string, ReturnType<typeof inspector.evaluate>>();
  const sample = (x: number, y: number, sheet: number) => {
    const key = `${x},${y},${sheet}`; if (cache.has(key)) return cache.get(key)!;
    const z = uv(x, y); let p = inspector.evaluate(z.re, z.im, sheet);
    if (exclusions.some(e => Math.hypot(z.re - e.re, z.im - e.im) <= e.radius) || (p && Math.hypot(p.value.re, p.value.im) > options.maximumMagnitude)) p = null;
    cache.set(key, p); return p;
  };
  type Cell = { x: number; y: number; s: number; error: number; blocked: boolean };
  const cells: Cell[] = []; let limited = false, excluded = 0;
  const refine = (x: number, y: number, s: number) => {
    const coords = [[x,y],[x+s,y],[x+s,y+s],[x,y+s],[x+s/2,y+s/2],[x+s/2,y],[x+s,y+s/2],[x+s/2,y+s],[x,y+s/2]];
    let error = 0, invalid = false, allInvalid = true, phase = false;
    for (const sheet of sheets) {
      const p = coords.map(([a,b]) => sample(a,b,sheet));
      invalid ||= p.some(v => !v); allInvalid &&= p.every(v => !v);
      if (p.every(v => v)) {
        for (const [middle, a, b] of [[5,0,1],[6,1,2],[7,2,3],[8,3,0]]) {
          const value = p[middle]!.value, left = p[a]!.value, right = p[b]!.value;
          error = Math.max(error, Math.hypot(value.re-(left.re+right.re)/2, value.im-(left.im+right.im)/2)/(1+Math.hypot(value.re,value.im)));
          phase ||= left.re * right.re + left.im * right.im < 0;
        }
        const average = p.slice(0,4).reduce((a,v) => ({ re:a.re+v!.value.re/4, im:a.im+v!.value.im/4 }), {re:0,im:0});
        error = Math.max(error, Math.hypot(p[4]!.value.re-average.re,p[4]!.value.im-average.im)/(1+Math.hypot(p[4]!.value.re,p[4]!.value.im)));
      }
    }
    const z0=uv(x,y),z1=uv(x+s,y+s);
    const crossesExclusion = exclusions.some(e => e.re+e.radius >= Math.min(z0.re,z1.re) && e.re-e.radius <= Math.max(z0.re,z1.re) && e.im+e.radius >= Math.min(z0.im,z1.im) && e.im-e.radius <= Math.max(z0.im,z1.im));
    const needs = !allInvalid && (invalid || error > tolerance || phase || crossesExclusion);
    // At most nine unique vertices per leaf, before sharing. Reserve the unvisited base cells.
    const canSplit = (cells.length + pending + 4) * 9 * sheets.length * components <= budget;
    if (needs && s > 1 && canSplit) {
      pending += 4;
      for (const [dx,dy] of [[0,0],[1,0],[1,1],[0,1]]) { pending--; refine(x+dx*s/2,y+dy*s/2,s/2); }
    } else {
      if (needs && (!canSplit || s === 1)) limited = true;
      cells.push({x,y,s,error,blocked:allInvalid});
    }
  };
  let pending = baseCells**2;
  for(let j=0;j<baseCells;j++) for(let i=0;i<baseCells;i++){pending--;refine(i*size/baseCells,j*size/baseCells,size/baseCells);}
  const horizontal = new Map<number, Set<number>>(), vertical = new Map<number, Set<number>>();
  const add = (map: Map<number, Set<number>>, key: number, value: number) => { if(!map.has(key))map.set(key,new Set());map.get(key)!.add(value); };
  for (const c of cells) for(const [x,y] of [[c.x,c.y],[c.x+c.s,c.y],[c.x+c.s,c.y+c.s],[c.x,c.y+c.s]]) {add(horizontal,y,x);add(vertical,x,y);}
  const positions:number[]=[], indices:number[]=[], uvs:number[]=[], values:number[]=[], vertexSheets:number[]=[], errors:number[]=[], vertices=new Map<string,number>();
  const vertex=(x:number,y:number,sheet:number,component:number,error:number) => {
    const p=sample(x,y,sheet);if(!p)return -1;
    const key=`${x},${y},${sheet},${component}`, found=vertices.get(key);
    if(found!=null){errors[found]=Math.max(errors[found],error);return found;}
    const id=positions.length/3, point=p.points[component];
    positions.push(point.x,point.y,point.z);uvs.push(p.u,p.v);values.push(p.value.re,p.value.im);vertexSheets.push(sheet);errors.push(error);vertices.set(key,id);return id;
  };
  const edge=(map:Map<number,Set<number>>,key:number,a:number,b:number) => [...map.get(key)!].filter(n=>n>=a&&n<=b).sort((a,b)=>a-b);
  for(const c of cells){
    if(c.blocked){excluded++;continue;}
    const boundary=[...edge(horizontal,c.y,c.x,c.x+c.s).slice(0,-1).map(x=>[x,c.y]),...edge(vertical,c.x+c.s,c.y,c.y+c.s).slice(0,-1).map(y=>[c.x+c.s,y]),...edge(horizontal,c.y+c.s,c.x,c.x+c.s).reverse().slice(0,-1).map(x=>[x,c.y+c.s]),...edge(vertical,c.x,c.y,c.y+c.s).reverse().slice(0,-1).map(y=>[c.x,y])];
    let emitted=false;
    for(const sheet of sheets)for(let component=0;component<components;component++)for(let k=0;k<boundary.length;k++){
      const coords=[[c.x+c.s/2,c.y+c.s/2],boundary[k],boundary[(k+1)%boundary.length]];
      const zs=coords.map(([x,y])=>uv(x,y));
      if(branches.some(branch=>complexMapTriangleTouchesCut(zs.map(z=>branch.evaluate(z.re,z.im)),branch.angle)))continue;
      // Exclude whole triangles intersecting a pole disk, including poles between samples.
      if(exclusions.some(e=>{
        const sign=(a:typeof e,b:typeof zs[0])=> (b.re-e.re)*(a.im-e.im)-(a.re-e.re)*(b.im-e.im);
        const ds=zs.map((z,i)=>sign({...zs[(i+1)%3],radius:0},z));
        if(ds.every(d=>d>=0)||ds.every(d=>d<=0))return true;
        return zs.some((a,i)=>{const b=zs[(i+1)%3],dx=b.re-a.re,dy=b.im-a.im,t=Math.max(0,Math.min(1,((e.re-a.re)*dx+(e.im-a.im)*dy)/(dx*dx+dy*dy||1)));return Math.hypot(a.re+t*dx-e.re,a.im+t*dy-e.im)<=e.radius;});
      }))continue;
      if(inspector.algebraic){
        const roots=zs.map(z=>inspector.algebraic!.rootsAt(z));
        if(roots.some(r=>!r.qualified||r.separation<1e-6)||roots.some((r,i)=>matchAlgebraicRoots(r.roots,roots[(i+1)%3].roots)?.some((v,j)=>v!==j)))continue;
      }
      const ids=coords.map(([x,y])=>vertex(x,y,sheet,component,c.error));
      if(ids.every(id=>id>=0)){indices.push(...ids);emitted=true;}
    }
    if(!emitted)excluded++;
  }
  if(!indices.length)return {error:'No finite faces remain. Adjust exclusions, domain, or equation.'};
  return {build:{positions:Float32Array.from(positions),indices:Uint32Array.from(indices),uvs:Float32Array.from(uvs),values:Float64Array.from(values),vertexSheets:Uint8Array.from(vertexSheets),errors:Float32Array.from(errors),polylines:null,quality:{mode:'adaptive',cells:cells.length,vertices:positions.length/3,excludedCells:excluded,maximumError:Math.max(...cells.map(c=>c.error)),budgetLimited:limited,tolerance,exclusions}}};
}
