import {atlasImplicitSource,encloseAtlasImplicit,intervalContainsZero,evaluateGraph2DExpression,type SurfaceDocument,type ImplicitBox} from "@math3d/core";
/** Only strictly monotone, globally bracketed height charts are admitted.
 * Interval signs on the two z faces and nonzero F_z on the whole box prove a
 * unique continuous graph for the represented arithmetic field. */
export function qualifiesAtlasMixedHeight(document:SurfaceDocument):boolean{
  const {ast,bounds:b}=atlasImplicitSource(document),g=encloseAtlasImplicit(ast,b,true);
  const low=encloseAtlasImplicit(ast,[b[0],b[1],b[2],b[3],b[4],b[4]]),high=encloseAtlasImplicit(ast,[b[0],b[1],b[2],b[3],b[5],b[5]]);
  return !!g&&!!low&&!!high&&!intervalContainsZero(g.gradient[2]!)&&(low.value[1]<0&&high.value[0]>0||low.value[0]>0&&high.value[1]<0);
}
/** Mixed-resolution quadtree height-field mesher. Every coarse edge is split
 * at all shared fine-edge lattice vertices; each leaf fans to its own center.
 * Shared vertices are evaluated once, so hanging-node seams are conforming.
 * No general 3D octree transition-cell or global Hausdorff guarantee. */
export function extractAtlasMixedHeightMesh(document:SurfaceDocument,depth=5,tolerance=.005){
  if(!Number.isInteger(depth)||depth<2||depth>6||!Number.isFinite(tolerance)||tolerance<=0||tolerance>.2)throw Error("Invalid mixed height resolution.");
  if(!qualifiesAtlasMixedHeight(document))throw Error("Requires globally monotone z and opposite strict z-face signs.");
  const {ast,bounds}=atlasImplicitSource(document),n=2**(depth+1),height=bounds[5]-bounds[4],values=new Map<string,number>(),positions:number[]=[],indices:number[]=[],vertexIds=new Map<string,number>();
  const xy=(i:number,j:number)=>[bounds[0]+(bounds[1]-bounds[0])*i/n,bounds[2]+(bounds[3]-bounds[2])*j/n] as const;
  const key=(i:number,j:number)=>i+","+j;
  const f=(x:number,y:number,z:number)=>{const a=evaluateGraph2DExpression(ast,{x,y,z});if(!a.ok)throw Error("Undefined height field sample.");return a.value;};
  let evaluations=0,maxResidual=0,maxRootBracket=0;
  function z(i:number,j:number):number{
    const k=key(i,j),prior=values.get(k);if(prior!==undefined)return prior;
    const [x,y]=xy(i,j);let lo=bounds[4],hi=bounds[5],fl=f(x,y,lo);evaluations++;
    for(let s=0;s<40;s++){const m=lo+(hi-lo)/2,fm=f(x,y,m);evaluations++;if(fm===0){lo=hi=m;break;}if((fm>0)===(fl>0)){lo=m;fl=fm;}else hi=m;}
    maxRootBracket=Math.max(maxRootBracket,hi-lo);const v=lo+(hi-lo)/2;values.set(k,v);return v;
  }
  function vertex(i:number,j:number){const k=key(i,j),old=vertexIds.get(k);if(old!==undefined)return old;
    const id=positions.length/3,[x,y]=xy(i,j),h=z(i,j),p=[Math.fround(x),Math.fround(y),Math.fround(h)];positions.push(...p);
    maxResidual=Math.max(maxResidual,Math.abs(f(p[0]!,p[1]!,p[2]!)));evaluations++;vertexIds.set(k,id);return id;}
  type Leaf={i:number;j:number;s:number;depth:number;error:number};
  const leaves:Leaf[]=[];
  function divide(i:number,j:number,s:number,d:number){
    const m=s/2;
    const corners=[z(i,j),z(i+s,j),z(i+s,j+s),z(i,j+s)];
    // Include edge midpoints as well as center, avoiding a center-only cancellation.
    const probes=[[m,m,(corners[0]!+corners[1]!+corners[2]!+corners[3]!)/4],[m,0,(corners[0]!+corners[1]!)/2],
      [s,m,(corners[1]!+corners[2]!)/2],[m,s,(corners[2]!+corners[3]!)/2],[0,m,(corners[3]!+corners[0]!)/2]];
    const error=Math.max(...probes.map(([u,v,h])=>Math.abs(z(i+u!,j+v!)-h!)));
    if(d<depth&&error>tolerance*height){for(const a of [0,m])for(const b of [0,m])divide(i+a,j+b,m,d+1);}
    else leaves.push({i,j,s,depth:d,error});
  }
  divide(0,0,n,0);
  // Collect corners by horizontal and vertical lattice lines. Coarse edges
  // are subdivided using all incident leaf corners, in consistent order.
  const horizontal=new Map<number,Set<number>>(),vertical=new Map<number,Set<number>>();
  const add=(map:Map<number,Set<number>>,a:number,b:number)=>{const s=map.get(a)??new Set<number>();s.add(b);map.set(a,s);};
  for(const {i,j,s} of leaves)for(const x of [i,i+s])for(const y of [j,j+s]){add(horizontal,y,x);add(vertical,x,y);}
  let stitched=0;
  const levels:Record<number,number>={};
  for(const {i,j,s,depth:d} of leaves){
    levels[d]=(levels[d]??0)+1;
    const edge=(set:Set<number>,lo:number,hi:number,reverse=false)=>[...set].filter(x=>x>=lo&&x<=hi).sort((a,b)=>reverse?b-a:a-b);
    const loop=[...edge(horizontal.get(j)!,i,i+s).slice(0,-1).map(x=>[x,j]),
      ...edge(vertical.get(i+s)!,j,j+s).slice(0,-1).map(y=>[i+s,y]),
      ...edge(horizontal.get(j+s)!,i,i+s,true).slice(0,-1).map(x=>[x,j+s]),
      ...edge(vertical.get(i)!,j,j+s,true).slice(0,-1).map(y=>[i,y])];
    stitched+=loop.length-4;const center=vertex(i+s/2,j+s/2);
    const ring=loop.map(([x,y])=>vertex(x!,y!));for(let k=0;k<ring.length;k++)indices.push(center,ring[k]!,ring[(k+1)%ring.length]!);
  }
  return {method:"mixed-height-quadtree" as const,sourceHash:document.identity.structuralHash,bounds:bounds as ImplicitBox,positions:Float32Array.from(positions),indices:Uint32Array.from(indices),levels,
    leafCount:leaves.length,stitchedEdgeVertices:stitched,maxLocalHeightError:Math.max(...leaves.map(l=>l.error)),maxRootBracket,maxResidual,evaluations,tolerance,depth};
}
