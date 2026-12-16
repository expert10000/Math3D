import {atlasImplicitSource,atlasRequiresAdaptivePreview,evaluateGraph2DExpression,encloseAtlasImplicit,intervalContainsZero,supportsAdaptiveImplicitAst,type ImplicitBox,type SurfaceDocument} from "@math3d/core";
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

export type AdaptiveMaskReason="possible-critical"|"domain-risk";
export type AdaptiveMask={center:readonly [number,number,number];reason:AdaptiveMaskReason};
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
  let visited=0,pruned=0,sampleCount=0,finestCells=0,activeCells=0,maskedCritical=0,maskedDomain=0,unresolved=0;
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
    if(reason==="possible-critical")maskedCritical++;else maskedDomain++;
    // Bound the display marker budget independently of the true totals.
    if(masks.length<1024)masks.push({center:[(b[0]+b[1])/2,(b[2]+b[3])/2,(b[4]+b[5])/2],reason});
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
    let negative=false,nonnegative=false,valid=true;
    for(let dz=0;dz<2;dz++)for(let dy=0;dy<2;dy++)for(let dx=0;dx<2;dx++){
      const value=sample(i+dx,j+dy,k+dz);
      if(!Number.isFinite(value))valid=false;else if(value<0)negative=true;else nonnegative=true;
    }
    if(!valid){mask(b,"domain-risk");return;}
    if(!negative||!nonnegative){unresolved++;return;}
    active[i+cells*(j+cells*k)]=1;activeCells++;
  };
  visit(0,0,0,cells);
  const mesh=marchingCubesVolume({dims:[n,n,n],scalars,spacing,origin,centering:"point"},0,active)
    ??{positions:new Float32Array(),indices:new Uint32Array()};
  let maxResidual:number|null=null;
  for(let i=0;i<mesh.positions.length;i+=3){
    const value=evaluateGraph2DExpression(ast,{x:mesh.positions[i]!,y:mesh.positions[i+1]!,z:mesh.positions[i+2]!});
    if(!value.ok)throw new TypeError("Undefined field on generated mesh.");
    maxResidual=Math.max(maxResidual??0,Math.abs(value.value));
  }
  return {...mesh,bounds,cells,sourceHash:document.identity.structuralHash,maxResidual,sampleCount,
    adaptive:{depth,visited,pruned,finestCells,activeCells,maskedCritical,maskedDomain,unresolved,masks,markerLimit:1024,topologyCertified:false as const}};
}
