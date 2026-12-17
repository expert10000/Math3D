import type { ScientificControl } from "./mathematicalScientificSolverControl";

export const MATHEMATICAL_SURFACE_TOPOLOGY_LIMITS = Object.freeze({maxVertices:4096,maxFaces:8192});
export type SurfaceTopologyComponent = Readonly<{
  vertices:number;edges:number;faces:number;eulerCharacteristic:number;boundaryLoops:number;
  orientable:boolean;genus:number|null;crosscaps:number|null;
  interiorAngleDefect:number;boundaryTurning:number;gaussBonnetResidual:number;
}>;
export type MathematicalSurfaceTopology = Readonly<{
  schemaVersion:1;status:"completed"|"invalid"|"unsupported"|"limit"|"cancelled";reason:string;
  components:readonly SurfaceTopologyComponent[];boundaryCycles:readonly (readonly number[])[];
  windingConflicts:number;nonManifoldEdges:number;nonManifoldVertices:number;isolatedVertices:number;
  eulerCharacteristic:number|null;gaussBonnetResidual:number|null;
}>;
type Edge={a:number;b:number;faces:{face:number;sign:1|-1}[]};
type Input=Readonly<{positions:ArrayLike<number>;indices:ArrayLike<number>}>;

/** Intrinsic topology and PL Gauss–Bonnet on an indexed triangle complex.
 * No proximity welding, embedding/solid certification, or smooth-curvature claim.
 * A vertex link must be a single path (boundary) or circle (interior).
 */
export function analyzeMathematicalSurfaceTopology(input:Input,control:ScientificControl={}):MathematicalSurfaceTopology {
  let windingConflicts=0,nonManifoldEdges=0,nonManifoldVertices=0,isolatedVertices=0;
  const components:SurfaceTopologyComponent[]=[],boundaryCycles:number[][]=[];
  const finish=(status:MathematicalSurfaceTopology["status"],reason:string):MathematicalSurfaceTopology=>({
    schemaVersion:1,status,reason,components:status==="completed"?components:[],boundaryCycles:status==="completed"?boundaryCycles:[],
    windingConflicts,nonManifoldEdges,nonManifoldVertices,isolatedVertices,
    eulerCharacteristic:status==="completed"?components.reduce((s,c)=>s+c.eulerCharacteristic,0):null,
    gaussBonnetResidual:status==="completed"?components.reduce((s,c)=>s+c.gaussBonnetResidual,0):null
  });
  const halted=()=>control.signal?.aborted||control.shouldCancel?.()?"cancelled":
    control.deadlineMs!==undefined&&Date.now()>control.deadlineMs?"limit":null;
  if(!input?.positions||!input.indices||control.deadlineMs!==undefined&&!Number.isFinite(control.deadlineMs))return finish("invalid","invalid-request");
  const V=input.positions.length/3,F=input.indices.length/3;
  if(!Number.isSafeInteger(V)||!Number.isSafeInteger(F)||V<3||F<1)return finish("invalid","invalid-triangle-buffer");
  if(V>MATHEMATICAL_SURFACE_TOPOLOGY_LIMITS.maxVertices||F>MATHEMATICAL_SURFACE_TOPOLOGY_LIMITS.maxFaces)return finish("limit","triangle-complex-size");
  const initial=halted();if(initial)return finish(initial,"interrupted");
  const p=Array.from(input.positions),ix=Array.from(input.indices);
  if(p.some(x=>!Number.isFinite(x))||ix.some(x=>!Number.isSafeInteger(x)||x<0||x>=V))return finish("invalid","invalid-position-or-index");
  const edges=new Map<string,Edge>(),triangles=new Set<string>(),angles=new Float64Array(V);
  const links=Array.from({length:V},()=>new Map<number,Set<number>>());
  const faces:number[][]=[];
  const link=(v:number,a:number,b:number)=>{
    const l=links[v]!;if(!l.has(a))l.set(a,new Set());if(!l.has(b))l.set(b,new Set());
    l.get(a)!.add(b);l.get(b)!.add(a);
  };
  const edge=(a:number,b:number,f:number)=>{
    const lo=Math.min(a,b),hi=Math.max(a,b),key=lo+":"+hi;
    let e=edges.get(key);if(!e){e={a:lo,b:hi,faces:[]};edges.set(key,e);}
    e.faces.push({face:f,sign:a===lo?1:-1});
  };
  for(let f=0;f<F;f++){
    const interrupted=halted();if(interrupted)return finish(interrupted,"interrupted");
    const a=ix[3*f]!,b=ix[3*f+1]!,c=ix[3*f+2]!,face=[a,b,c];
    if(new Set(face).size!==3)return finish("invalid","collapsed-triangle");
    const key=[...face].sort((x,y)=>x-y).join(":");
    if(triangles.has(key))return finish("invalid","duplicate-triangle");triangles.add(key);faces.push(face);
    for(let i=0;i<3;i++){
      const v=face[i]!,j=face[(i+1)%3]!,k=face[(i+2)%3]!;
      const u=[0,1,2].map(d=>p[j*3+d]!-p[v*3+d]!),w=[0,1,2].map(d=>p[k*3+d]!-p[v*3+d]!);
      const n=Math.hypot(...u),m=Math.hypot(...w);if(!Number.isFinite(n)||!Number.isFinite(m)||n===0||m===0)return finish("invalid","degenerate-triangle");
      const x=u.map(t=>t/n),y=w.map(t=>t/m);
      const sin=Math.hypot(x[1]!*y[2]!-x[2]!*y[1]!,x[2]!*y[0]!-x[0]!*y[2]!,x[0]!*y[1]!-x[1]!*y[0]!);
      if(!(sin>1e-12))return finish("invalid","degenerate-triangle");
      angles[v]!+=Math.atan2(sin,x.reduce((s,t,d)=>s+t*y[d]!,0));
      link(v,j,k);edge(v,j,f);
    }
  }
  const boundary=Array.from({length:V},()=>[] as number[]);
  const faceNeighbors=Array.from({length:F},()=>[] as {face:number;factor:1|-1}[]);
  for(const e of edges.values()){
    const interrupted=halted();if(interrupted)return finish(interrupted,"interrupted");
    if(e.faces.length>2){nonManifoldEdges++;continue;}
    if(e.faces.length===1){boundary[e.a]!.push(e.b);boundary[e.b]!.push(e.a);}
    else{
      const [a,b]=e.faces,factor=a!.sign===b!.sign?-1:1;
      if(factor===-1)windingConflicts++;
      faceNeighbors[a!.face]!.push({face:b!.face,factor});faceNeighbors[b!.face]!.push({face:a!.face,factor});
    }
  }
  for(let v=0;v<V;v++){
    const interrupted=halted();if(interrupted)return finish(interrupted,"interrupted");
    const l=links[v]!,nodes=[...l.keys()];
    if(!nodes.length){isolatedVertices++;continue;}
    const seen=new Set<number>([nodes[0]!]),queue=[nodes[0]!];
    for(let i=0;i<queue.length;i++)for(const j of l.get(queue[i]!)!)if(!seen.has(j)){seen.add(j);queue.push(j);}
    const degreeOne=nodes.filter(n=>l.get(n)!.size===1).length;
    if(seen.size!==nodes.length||nodes.some(n=>l.get(n)!.size<1||l.get(n)!.size>2)||
      (boundary[v]!.length===0?degreeOne!==0:boundary[v]!.length!==2||degreeOne!==2))nonManifoldVertices++;
  }
  if(nonManifoldEdges||nonManifoldVertices||isolatedVertices)return finish("unsupported","not-a-pure-triangulated-2-manifold");
  // Traverse undirected boundary cycles once; sorted starting vertices and neighbors are deterministic.
  const visitedBoundary=new Set<number>(),cycleFor=new Map<number,number>();
  for(let start=0;start<V;start++){
    if(!boundary[start]!.length||visitedBoundary.has(start))continue;
    const cycle:number[]=[];let prev=-1,v=start;
    do{
      const interrupted=halted();if(interrupted)return finish(interrupted,"interrupted");
      if(visitedBoundary.has(v))return finish("unsupported","boundary-not-cycle");
      visitedBoundary.add(v);cycleFor.set(v,boundaryCycles.length);cycle.push(v);
      const next=[...boundary[v]!].sort((a,b)=>a-b).find(n=>n!==prev)!;prev=v;v=next;
    }while(v!==start);
    boundaryCycles.push(cycle);
  }
  const labels=new Int8Array(F);
  for(let root=0;root<F;root++){
    if(labels[root])continue;labels[root]=1;
    const queue=[root],vertices=new Set<number>(),componentEdges=new Set<string>();let orientable=true;
    for(let i=0;i<queue.length;i++){
      const interrupted=halted();if(interrupted)return finish(interrupted,"interrupted");
      const f=queue[i]!,face=faces[f]!;
      face.forEach((v,j)=>{vertices.add(v);const w=face[(j+1)%3]!;componentEdges.add(Math.min(v,w)+":"+Math.max(v,w));});
      for(const n of faceNeighbors[f]!){const expected=labels[f]!*n.factor;
        if(!labels[n.face]){labels[n.face]=expected;queue.push(n.face);}else if(labels[n.face]!==expected)orientable=false;
      }
    }
    const cycles=new Set<number>();let interiorAngleDefect=0,boundaryTurning=0;
    for(const v of vertices){
      const cycle=cycleFor.get(v);
      if(cycle===undefined)interiorAngleDefect+=2*Math.PI-angles[v]!;
      else{cycles.add(cycle);boundaryTurning+=Math.PI-angles[v]!;}
    }
    const chi=vertices.size-componentEdges.size+queue.length,complexity=2-cycles.size-chi;
    if(complexity<0||(orientable&&complexity%2!==0)||(!orientable&&complexity===0))return finish("unsupported","classification-inconsistent");
    components.push({vertices:vertices.size,edges:componentEdges.size,faces:queue.length,eulerCharacteristic:chi,boundaryLoops:cycles.size,orientable,
      genus:orientable?complexity/2:null,crosscaps:orientable?null:complexity,interiorAngleDefect,boundaryTurning,
      gaussBonnetResidual:interiorAngleDefect+boundaryTurning-2*Math.PI*chi});
  }
  return finish("completed","indexed-piecewise-flat-manifold");
}
