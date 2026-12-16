import {ATLAS_BRANCH_TRIANGLE_LIMIT} from "./atlasImplicitBranches";
import type {AtlasPoint3} from "@math3d/core";
type Edge={a:number;b:number;faces:{face:number;direction:number}[]};
export type AtlasMeshComponent={id:number;vertices:number;edges:number;faces:number;euler:number;boundaryLoops:number|null;orientable:boolean|null;genus:number|null;crosscaps:number|null;manifold:boolean};
export type AtlasMeshTopology={status:"analyzed"|"limit"|"invalid";components:AtlasMeshComponent[];degenerateFaces:number;duplicateFaces:number;nonmanifoldVertices:number;nonmanifoldEdges:number;scope:"exact-float32-combinatorics"};
type Graph={points:AtlasPoint3[];ids:Uint32Array;faces:number[][];edges:Map<string,Edge>;links:Map<number,number[]>[];duplicates:number;degenerate:number};
const edgeKey=(a:number,b:number)=>a<b?a+":"+b:b+":"+a;
/** Identical coordinate triples only, no tolerance welding. Malformed input is rejected.
 * Degenerate/duplicate faces are counted and excluded; topology is withheld on damaged meshes. */
function graph(positions:Float32Array,indices:Uint32Array):Graph|null{
  if(positions.length%3||indices.length%3||indices.length/3>ATLAS_BRANCH_TRIANGLE_LIMIT||positions.length/3>3*ATLAS_BRANCH_TRIANGLE_LIMIT)return null;
  const points:AtlasPoint3[]=[],ids=new Uint32Array(positions.length/3),keys=new Map<string,number>(),faces:number[][]=[],seen=new Set<string>(),edges=new Map<string,Edge>(),links:Map<number,number[]>[]=[];
  for(let i=0;i<ids.length;i++){
    const p:AtlasPoint3=[positions[3*i]!,positions[3*i+1]!,positions[3*i+2]!];if(!p.every(Number.isFinite))return null;
    const k=p.join(",");let id=keys.get(k);if(id===undefined){id=points.length;keys.set(k,id);points.push(p);links.push(new Map());}ids[i]=id;
  }
  let duplicates=0,degenerate=0;
  for(let i=0;i<indices.length;i+=3){
    const orig=[indices[i]!,indices[i+1]!,indices[i+2]!];if(orig.some(v=>v>=ids.length))return null;
    const vs=orig.map(v=>ids[v]!);if(new Set(vs).size<3){degenerate++;continue;}
    const [a,b,c]=vs.map(v=>points[v]!) as [AtlasPoint3,AtlasPoint3,AtlasPoint3];
    const u=b.map((v,j)=>v-a[j]!),w=c.map((v,j)=>v-a[j]!);
    if(Math.hypot(u[1]!*w[2]!-u[2]!*w[1]!,u[2]!*w[0]!-u[0]!*w[2]!,u[0]!*w[1]!-u[1]!*w[0]!)===0){degenerate++;continue;}
    const fkey=[...vs].sort((a,b)=>a-b).join(":");if(seen.has(fkey)){duplicates++;continue;}seen.add(fkey);
    const face=faces.length;faces.push(vs);
    for(let j=0;j<3;j++){
      const v=vs[j]!,w=vs[(j+1)%3]!,z=vs[(j+2)%3]!,k=edgeKey(v,w);
      let e=edges.get(k);if(!e){e={a:Math.min(v,w),b:Math.max(v,w),faces:[]};edges.set(k,e);}e.faces.push({face,direction:v<w?1:-1});
      const link=links[v]!;if(!link.has(w))link.set(w,[]);if(!link.has(z))link.set(z,[]);link.get(w)!.push(z);link.get(z)!.push(w);
    }
  }
  return {points,ids,faces,edges,links,duplicates,degenerate};
}
/** A vertex link of a manifold is a connected cycle or path. This catches
 * pinched vertices missed by edge-incidence-only tests. */
function linkValid(link:Map<number,number[]>){
  if(!link.size)return true;
  const ends=[...link.values()].filter(n=>n.length===1).length;
  if(ends!==0&&ends!==2||[...link.values()].some(n=>n.length<1||n.length>2))return false;
  const visited=new Set<number>(),stack=[link.keys().next().value as number];
  while(stack.length){const a=stack.pop()!;if(visited.has(a))continue;visited.add(a);stack.push(...link.get(a)!);}
  return visited.size===link.size;
}
export function analyzeAtlasMeshTopology(positions:Float32Array,indices:Uint32Array):AtlasMeshTopology{
  const empty={components:[],degenerateFaces:0,duplicateFaces:0,nonmanifoldVertices:0,nonmanifoldEdges:0,scope:"exact-float32-combinatorics" as const};
  if(indices.length/3>ATLAS_BRANCH_TRIANGLE_LIMIT||positions.length/3>3*ATLAS_BRANCH_TRIANGLE_LIMIT)return {...empty,status:"limit"};
  const g=graph(positions,indices);if(!g)return {...empty,status:"invalid"};
  // Components share vertices. A point-touching pair is thereby flagged nonmanifold.
  const parent=Uint32Array.from({length:g.points.length},(_,i)=>i),root=(i:number):number=>{while(parent[i]!==i){parent[i]=parent[parent[i]!]!;i=parent[i]!;}return i;};
  for(const e of g.edges.values())parent[root(e.a)]=root(e.b);
  type Acc={vertices:Set<number>;edges:Edge[];faces:number[];badVertices:number;badEdges:number};
  const groups=new Map<number,Acc>();
  for(let t=0;t<g.faces.length;t++){const vs=g.faces[t]!,r=root(vs[0]!);let a=groups.get(r);if(!a){a={vertices:new Set(),edges:[],faces:[],badVertices:0,badEdges:0};groups.set(r,a);}a.faces.push(t);vs.forEach(v=>a!.vertices.add(v));}
  for(const e of g.edges.values()){const a=groups.get(root(e.a))!;a.edges.push(e);if(e.faces.length>2)a.badEdges++;}
  let nonmanifoldVertices=0,nonmanifoldEdges=0;
  const components:AtlasMeshComponent[]=[];
  for(const a of groups.values()){
    for(const v of a.vertices)if(!linkValid(g.links[v]!))a.badVertices++;
    nonmanifoldVertices+=a.badVertices;nonmanifoldEdges+=a.badEdges;
    const V=a.vertices.size,E=a.edges.length,F=a.faces.length,euler=V-E+F;
    const manifold=!a.badVertices&&!a.badEdges&&!g.duplicates&&!g.degenerate;
    let boundaryLoops:number|null=null,orientable:boolean|null=null,genus:number|null=null,crosscaps:number|null=null;
    if(manifold){
      const boundary=new Map<number,number[]>(),adj=new Map<number,{face:number;relative:number}[]>();
      const push=(v:number,w:number)=>{if(!boundary.has(v))boundary.set(v,[]);boundary.get(v)!.push(w);};
      for(const e of a.edges){
        if(e.faces.length===1){push(e.a,e.b);push(e.b,e.a);}
        else{const [f,h]=e.faces,relative=-f!.direction*h!.direction;for(const [x,y] of [[f!.face,h!.face],[h!.face,f!.face]]){if(!adj.has(x!))adj.set(x!,[]);adj.get(x!)!.push({face:y!,relative});}}
      }
      boundaryLoops=0;const visited=new Set<number>();
      for(const v of boundary.keys()){if(visited.has(v))continue;boundaryLoops++;const queue=[v];while(queue.length){const w=queue.pop()!;if(visited.has(w))continue;visited.add(w);queue.push(...boundary.get(w)!);}}
      orientable=true;const signs=new Map<number,number>();
      for(const f of a.faces){if(signs.has(f))continue;signs.set(f,1);const queue=[f];while(queue.length){const q=queue.pop()!;for(const n of adj.get(q)??[]){const sign=signs.get(q)!*n.relative;if(signs.has(n.face)){if(signs.get(n.face)!==sign)orientable=false;}else{signs.set(n.face,sign);queue.push(n.face);}}}}
      const deficit=2-boundaryLoops-euler;
      if(orientable&&deficit>=0&&deficit%2===0)genus=deficit/2;
      if(!orientable&&deficit>=1)crosscaps=deficit;
    }
    components.push({id:components.length+1,vertices:V,edges:E,faces:F,euler,boundaryLoops,orientable,genus,crosscaps,manifold});
  }
  return {status:"analyzed",components,degenerateFaces:g.degenerate,duplicateFaces:g.duplicates,nonmanifoldVertices,nonmanifoldEdges,scope:"exact-float32-combinatorics"};
}
/** Dijkstra on the triangulated preview edges. This is a mesh-edge path, not
 * a continuous geodesic and not a proof of shortest distance on the source. */
export function atlasMeshEdgePath(positions:Float32Array,indices:Uint32Array,start:AtlasPoint3,end:AtlasPoint3){
  const g=graph(positions,indices);if(!g||!g.edges.size||!start.every(Number.isFinite)||!end.every(Number.isFinite))return null;
  const adj=new Map<number,{id:number;w:number}[]>(),distance=(a:AtlasPoint3,b:AtlasPoint3)=>Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2]);
  for(const {a,b} of g.edges.values())for(const [u,v] of [[a,b],[b,a]]){if(!adj.has(u!))adj.set(u!,[]);adj.get(u!)!.push({id:v!,w:distance(g.points[u!]!,g.points[v!]!)});}
  const nearest=(p:AtlasPoint3)=>{let id=-1,d=Infinity;for(const k of adj.keys()){const l=distance(p,g.points[k]!);if(l<d){id=k;d=l;}}return {id,d};};
  const a=nearest(start),b=nearest(end),d=new Float64Array(g.points.length),prev=new Int32Array(g.points.length);d.fill(Infinity);prev.fill(-1);d[a.id]=0;
  type Item={id:number;d:number};const heap:Item[]=[];
  const push=(item:Item)=>{let i=heap.length;heap.push(item);while(i>0){const p=(i-1)>>1;if(heap[p]!.d<=item.d)break;heap[i]=heap[p]!;i=p;}heap[i]=item;};
  const pop=()=>{const first=heap[0]!,last=heap.pop()!;if(heap.length){let i=0;while(i*2+1<heap.length){let j=i*2+1;if(j+1<heap.length&&heap[j+1]!.d<heap[j]!.d)j++;if(heap[j]!.d>=last.d)break;heap[i]=heap[j]!;i=j;}heap[i]=last;}return first;};
  push({id:a.id,d:0});while(heap.length){const next=pop();if(next.d!==d[next.id])continue;if(next.id===b.id)break;for(const n of adj.get(next.id)??[]){const t=next.d+n.w;if(t<d[n.id]!){d[n.id]=t;prev[n.id]=next.id;push({id:n.id,d:t});}}}
  if(!Number.isFinite(d[b.id]))return null;const path:AtlasPoint3[]=[];for(let i=b.id;i>=0;i=prev[i]!){path.push(g.points[i]!);if(i===a.id)break;}
  return {path:path.reverse(),length:d[b.id]!,startSnap:a.d,endSnap:b.d,method:"mesh-edge-dijkstra" as const};
}
