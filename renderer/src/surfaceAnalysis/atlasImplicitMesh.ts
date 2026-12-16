import {atlasImplicitSource,atlasRequiresAdaptivePreview,evaluateGraph2DExpression,encloseAtlasImplicit,intervalContainsZero,supportsAdaptiveImplicitAst,type ImplicitBox,type SurfaceDocument} from "@math3d/core";
import {analyzeAtlasTriangleBranches} from "./atlasImplicitBranches";
import {marchingCubesVolume} from "../math/marchingCubes";
/** Exact reference box, native real AST evaluation and existing marching cubes. No topology proof. */
export function extractAtlasImplicitMesh(document:SurfaceDocument,cells=28){
  if(atlasRequiresAdaptivePreview(document))throw new TypeError("This reference requires the adaptive singularity-aware preview.");
  if(!Number.isInteger(cells)||cells<8||cells>48)throw new TypeError("Implicit grid resolution must be 8–48 cells per axis.");
  const {bounds,ast}=atlasImplicitSource(document),n=cells+1;
  const origin:[number,number,number]=[bounds[0],bounds[2],bounds[4]],
    spacing:[number,number,number]=[(bounds[1]-bounds[0])/cells,(bounds[3]-bounds[2])/cells,(bounds[5]-bounds[4])/cells];
  const scalars=new Float64Array(n**3);
  let invalid=0;
  for(let k=0;k<n;k++)for(let j=0;j<n;j++)for(let i=0;i<n;i++){
    const result=evaluateGraph2DExpression(ast,{x:origin[0]+i*spacing[0],y:origin[1]+j*spacing[1],z:origin[2]+k*spacing[2]});
    scalars[i+n*j+n*n*k]=result.ok?result.value:NaN;
    if(!result.ok)invalid++;
  }
  // An undefined field is not a continuous sign-change certificate.
  if(invalid)throw new TypeError("Undefined field samples in reference box: "+invalid+".");
  const mesh=marchingCubesVolume({dims:[n,n,n],scalars,spacing,origin,centering:"point"},0);
  if(!mesh||!mesh.indices.length)throw new TypeError("No sign-changing surface detected at this resolution in the reference box.");
  let maxResidual=0;
  for(let i=0;i<mesh.positions.length;i+=3){
    const value=evaluateGraph2DExpression(ast,{x:mesh.positions[i]!,y:mesh.positions[i+1]!,z:mesh.positions[i+2]!});
    if(!value.ok)throw new TypeError("Undefined field on generated mesh.");
    maxResidual=Math.max(maxResidual,Math.abs(value.value));
  }
  return {...mesh,bounds,cells,sourceHash:document.identity.structuralHash,maxResidual,sampleCount:scalars.length};
}

export type AdaptiveMaskReason="possible-critical"|"domain-risk"|"branch-ambiguous";
export type AdaptiveMask={center:readonly [number,number,number];bounds:ImplicitBox;reason:AdaptiveMaskReason};
export const canExtractAdaptiveAtlasMesh=(document:SurfaceDocument)=>supportsAdaptiveImplicitAst(atlasImplicitSource(document).ast);
/** Adaptive octree pruning with a conforming finest lattice for all contour cells.
 * Candidate stationary or undefined cells are deliberately omitted, not reconstructed.
 * Same-sign candidates are counted separately; no completeness or topology claim. */
export function extractAdaptiveAtlasImplicitMesh(document:SurfaceDocument,depth=5){
  if(!Number.isInteger(depth)||depth<4||depth>6)throw new TypeError("Adaptive depth must be 4–6.");
  const {bounds,ast}=atlasImplicitSource(document);
  if(!supportsAdaptiveImplicitAst(ast))throw new TypeError("Adaptive contour supports bounded arithmetic with integer powers only.");
  const cells=2**depth,n=cells+1;
  const origin:[number,number,number]=[bounds[0],bounds[2],bounds[4]],
    spacing:[number,number,number]=[(bounds[1]-bounds[0])/cells,(bounds[3]-bounds[2])/cells,(bounds[5]-bounds[4])/cells];
  const scalars=new Float64Array(n**3);scalars.fill(NaN);
  const seen=new Uint8Array(n**3),active=new Uint8Array(cells**3),masks:AdaptiveMask[]=[];
  let visited=0,pruned=0,sampleCount=0,finestCells=0,activeCells=0,maskedCritical=0,maskedDomain=0,maskedAmbiguous=0,unresolved=0;
  let refinementSamples=0,maxEdgeBracket=0;
  // Use the same coordinates as the sample lattice, with exact box endpoints.
  const at=(i:number,axis:number)=>i===cells?bounds[2*axis+1]!:origin[axis]!+i*spacing[axis]!;
  const sample=(i:number,j:number,k:number)=>{
    const index=i+n*(j+n*k);
    if(!seen[index]){
      seen[index]=1;sampleCount++;
      const r=evaluateGraph2DExpression(ast,{x:at(i,0),y:at(j,1),z:at(k,2)});
      scalars[index]=r.ok?r.value:NaN;
    }
    return scalars[index]!;
  };
  const mask=(b:ImplicitBox,reason:AdaptiveMaskReason)=>{
    if(reason==="possible-critical")maskedCritical++;else if(reason==="domain-risk")maskedDomain++;else maskedAmbiguous++;
    // Bound the display marker budget independently of the true totals.
    if(masks.length<1024)masks.push({center:[(b[0]+b[1])/2,(b[2]+b[3])/2,(b[4]+b[5])/2],bounds:b,reason});
  };
  const visit=(i:number,j:number,k:number,size:number)=>{
    visited++;
    const b:ImplicitBox=[at(i,0),at(i+size,0),at(j,1),at(j+size,1),at(k,2),at(k+size,2)];
    const range=encloseAtlasImplicit(ast,b,size===1);
    if(range&&!intervalContainsZero(range.value)){pruned++;return;}
    if(size>1){
      const half=size/2;
      for(let dz=0;dz<2;dz++)for(let dy=0;dy<2;dy++)for(let dx=0;dx<2;dx++)visit(i+dx*half,j+dy*half,k+dz*half,half);
      return;
    }
    finestCells++;
    if(!range){mask(b,"domain-risk");return;}
    if(range.gradient.every(intervalContainsZero)){mask(b,"possible-critical");return;}
    let negative=false,nonnegative=false,valid=true;const signs:boolean[]=[];
    for(let dz=0;dz<2;dz++)for(let dy=0;dy<2;dy++)for(let dx=0;dx<2;dx++){
      const value=sample(i+dx,j+dy,k+dz);
      signs.push(value<0);if(!Number.isFinite(value))valid=false;else if(value<0)negative=true;else nonnegative=true;
    }
    if(!valid){mask(b,"domain-risk");return;}
    if(!negative||!nonnegative){unresolved++;return;}
    // A checkerboard face has an ambiguous bilinear crossing. Do not silently
    // connect its branches using an arbitrary marching-cubes triangulation.
    const faces=[[0,1,3,2],[4,5,7,6],[0,1,5,4],[2,3,7,6],[0,2,6,4],[1,3,7,5]];
    if(faces.some(([a,b,c,d])=>signs[a!]===signs[c!]&&signs[b!]===signs[d!]&&signs[a!]!==signs[b!])){
      mask(b,"branch-ambiguous");return;
    }
    active[i+cells*(j+cells*k)]=1;activeCells++;
  };
  visit(0,0,0,cells);
  type Point=readonly [number,number,number];
  const edgeCache=new Map<string,Point>();
  const gridPoint=(id:number):Point=>[at(id%n,0),at(Math.floor(id/n)%n,1),at(Math.floor(id/(n*n)),2)];
  const refine=(a:number,b:number):Point=>{
    // Canonical endpoint order ensures adjacent cells use an identical refined vertex.
    if(a>b)[a,b]=[b,a];const key=a+":"+b,cached=edgeCache.get(key);if(cached)return cached;
    const p=gridPoint(a),q=gridPoint(b),fa=scalars[a]!,fb=scalars[b]!;
    const point=(t:number):Point=>[p[0]+t*(q[0]-p[0]),p[1]+t*(q[1]-p[1]),p[2]+t*(q[2]-p[2])];
    let lo=0,hi=1,answer:Point;
    if(fa===0){answer=p;hi=0;}else if(fb===0){answer=q;lo=1;}else{
      if(!Number.isFinite(fa)||!Number.isFinite(fb)||(fa<0)===(fb<0))throw Error("Contour root is not bracketed.");
      for(let step=0;step<14;step++){
        const mid=(lo+hi)/2,[x,y,z]=point(mid),r=evaluateGraph2DExpression(ast,{x,y,z});refinementSamples++;
        if(!r.ok||!Number.isFinite(r.value))throw Error("Undefined field during bracket refinement.");
        if(r.value===0){lo=hi=mid;break;}
        if((r.value<0)===(fa<0))lo=mid;else hi=mid;
      }
      answer=point((lo+hi)/2);
    }
    maxEdgeBracket=Math.max(maxEdgeBracket,(hi-lo)*Math.hypot(q[0]-p[0],q[1]-p[1],q[2]-p[2]));
    edgeCache.set(key,answer);return answer;
  };
  const mesh=marchingCubesVolume({dims:[n,n,n],scalars,spacing,origin,centering:"point"},0,active,refine)
    ??{positions:new Float32Array(),indices:new Uint32Array()};
  let maxResidual:number|null=null;
  for(let i=0;i<mesh.positions.length;i+=3){
    const value=evaluateGraph2DExpression(ast,{x:mesh.positions[i]!,y:mesh.positions[i+1]!,z:mesh.positions[i+2]!});
    if(!value.ok)throw new TypeError("Undefined field on generated mesh.");
    maxResidual=Math.max(maxResidual??0,Math.abs(value.value));
  }
  // Check bounded triangle centroids to estimate the local field-to-distance proxy.
  // This is a sampled approximation, not a geometric error bound.
  const triangles=mesh.indices.length/3,stride=Math.max(1,Math.ceil(triangles/1024));
  let localSamples=0,localRejected=0,maxLocalDistanceProxy:number|null=null;
  for(let t=0;t<triangles;t+=stride){
    const p=[0,0,0];for(let j=0;j<3;j++){const v=mesh.indices[3*t+j]!;for(let axis=0;axis<3;axis++)p[axis]!+=mesh.positions[3*v+axis]!/3;}
    const [x,y,z]=p as [number,number,number],r=encloseAtlasImplicit(ast,[x,x,y,y,z,z],true);
    if(!r){localRejected++;continue;}
    const g=Math.hypot(...r.gradient.map(([a,b])=>(a+b)/2)),f=Math.abs((r.value[0]+r.value[1])/2);
    if(!(g>0)||!Number.isFinite(f/g)){localRejected++;continue;}
    localSamples++;maxLocalDistanceProxy=Math.max(maxLocalDistanceProxy??0,f/g);
  }
  const branches=analyzeAtlasTriangleBranches(mesh.positions,mesh.indices);
  return {...mesh,bounds,cells,sourceHash:document.identity.structuralHash,maxResidual,sampleCount,
    adaptive:{depth,visited,pruned,finestCells,activeCells,maskedCritical,maskedDomain,maskedAmbiguous,unresolved,masks,markerLimit:1024,
      refinementSamples,maxEdgeBracket,localSamples,localRejected,maxLocalDistanceProxy,branches,topologyCertified:false as const}};
}
