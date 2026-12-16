/** Connected triangle patches via exact shared Float32 edges; no tolerance welding or global topology claim. */
export const ATLAS_BRANCH_TRIANGLE_LIMIT=160000;
export type AtlasBranchAnalysis={
  status:"sampled"|"limit";
  branchCount:number|null;triangleBranchIds:Uint32Array;
  branches:readonly {id:number;triangles:number;boundaryEdges:number;nonmanifoldEdges:number}[];
  degenerateTriangles:number;boundaryEdges:number;nonmanifoldEdges:number;
};
export function analyzeAtlasTriangleBranches(positions:Float32Array,indices:Uint32Array):AtlasBranchAnalysis{
  const count=indices.length/3;
  if(count>ATLAS_BRANCH_TRIANGLE_LIMIT)return {status:"limit",branchCount:null,triangleBranchIds:new Uint32Array(),branches:[],degenerateTriangles:0,boundaryEdges:0,nonmanifoldEdges:0};
  const vertexIds=new Map<string,number>(),ids=new Uint32Array(positions.length/3);
  for(let i=0;i<ids.length;i++){
    const key=[positions[3*i],positions[3*i+1],positions[3*i+2]].join(",");
    let id=vertexIds.get(key);if(id===undefined){id=vertexIds.size;vertexIds.set(key,id);}ids[i]=id;
  }
  const parents=Uint32Array.from({length:count},(_,i)=>i),valid=new Uint8Array(count);
  const root=(i:number):number=>{while(parents[i]!==i){parents[i]=parents[parents[i]!]!;i=parents[i]!;}return i;};
  const edges=new Map<string,{first:number;count:number}>();
  let degenerateTriangles=0;
  for(let t=0;t<count;t++){
    const vertices=[ids[indices[t*3]!]!,ids[indices[t*3+1]!]!,ids[indices[t*3+2]!]!];
    if(new Set(vertices).size!==3){degenerateTriangles++;continue;}
    valid[t]=1;
    for(let i=0;i<3;i++){
      const a=vertices[i]!,b=vertices[(i+1)%3]!,key=a<b?a+":"+b:b+":"+a,edge=edges.get(key);
      if(edge){parents[root(t)]=root(edge.first);edge.count++;}else edges.set(key,{first:t,count:1});
    }
  }
  const branches:{id:number;triangles:number;boundaryEdges:number;nonmanifoldEdges:number}[]=[],byRoot=new Map<number,number>(),triangleBranchIds=new Uint32Array(count);
  for(let t=0;t<count;t++){
    if(!valid[t])continue;
    const r=root(t);let id=byRoot.get(r);
    if(id===undefined){id=branches.length+1;byRoot.set(r,id);branches.push({id,triangles:0,boundaryEdges:0,nonmanifoldEdges:0});}
    triangleBranchIds[t]=id;branches[id-1]!.triangles++;
  }
  let boundaryEdges=0,nonmanifoldEdges=0;
  for(const edge of edges.values()){
    const branch=branches[triangleBranchIds[edge.first]!-1]!;
    if(edge.count===1){boundaryEdges++;branch.boundaryEdges++;}
    if(edge.count>2){nonmanifoldEdges++;branch.nonmanifoldEdges++;}
  }
  return {status:"sampled",branchCount:branches.length,triangleBranchIds,branches,degenerateTriangles,boundaryEdges,nonmanifoldEdges};
}
