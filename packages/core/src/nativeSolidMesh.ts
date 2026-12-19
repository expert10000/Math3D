import {solidVectors,solidWorld,type NativeSolid,type SolidPoint} from "./nativeSolidCommands";

const {add,sub,mul,dot,cross,normalize,frame}=solidVectors;
export type SolidTriangles={vertices:SolidPoint[];faces:SolidPoint[]};

/** Shared indexed triangles for an orthographic preview and an editable Mesh snapshot.
 * Points and lines have display thickness only. Tube uses flat caps and transported rings. */
export function solidTriangles(s:NativeSolid,sides=20):SolidTriangles{
  if(!Number.isInteger(sides)||sides<8||sides>64)throw Error("Use 8 to 64 radial segments.");
  const vertices:SolidPoint[]=[],faces:SolidPoint[]=[];
  const vertex=(p:SolidPoint)=>vertices.push(p)-1;
  const world=(x:number,y:number,z:number)=>solidWorld(s,[x,y,z]);
  const [width,height,depth]=s.size,r=width/2;
  function strip(a:number[],b:number[]){
    for(let j=0;j<sides;j++){
      const k=(j+1)%sides;
      if(a.length>1)faces.push([a[j],a[k],b[j%b.length]]);
      if(b.length>1)faces.push([a[k%a.length],b[k],b[j]]);
    }
  }
  function ring(center:SolidPoint,u:SolidPoint,v:SolidPoint,radius:number){
    return Array.from({length:sides},(_,j)=>{
      const t=j*2*Math.PI/sides;
      return vertex(add(center,add(mul(u,radius*Math.cos(t)),mul(v,radius*Math.sin(t)))));
    });
  }
  function ball(center:SolidPoint){
    const n=Math.ceil(sides/2);
    let last=[vertex(add(center,[0,0,-r]))];
    for(let i=1;i<n;i++){
      const t=Math.PI*(i/n-.5);
      const next=ring(add(center,[0,0,r*Math.sin(t)]),[1,0,0],[0,1,0],r*Math.cos(t));
      strip(last,next);last=next;
    }
    strip(last,[vertex(add(center,[0,0,r]))]);
  }
  if(s.shape==="Sphere")ball(s.center);
  else if(s.shape==="Point")s.vertices!.forEach(ball);
  else if(s.shape==="Polygon"){
    vertices.push(...s.vertices!);
    for(let i=2;i<vertices.length;i++)faces.push([0,i-1,i]);
  }else if(s.shape==="Cuboid"){
    for(const z of [-1,1])for(const [x,y] of [[-1,-1],[1,-1],[1,1],[-1,1]])
      vertex(world(width*x/2,height*y/2,depth*z/2));
    faces.push([0,2,1],[0,3,2],[4,5,6],[4,6,7]);
    for(let i=0;i<4;i++){const j=(i+1)%4;faces.push([i,j,i+4],[j,j+4,i+4]);}
  }else{
    const path=s.vertices??[world(0,-height/2,0),world(0,height/2,0)];
    const directions=path.slice(1).map((p,i)=>normalize(sub(p,path[i])));
    let u=frame(directions[0])[0],last=[vertex(path[0])];
    path.forEach((p,i)=>{
      if(i&&s.shape==="Cone"){strip(last,[vertex(p)]);return;}
      const axis=i===0?directions[0]:i===path.length-1?directions[i-1]:normalize(add(directions[i-1],directions[i]));
      const projected=sub(u,mul(axis,dot(axis,u)));
      u=Math.hypot(...projected)<1e-8?frame(axis)[0]:normalize(projected);
      const next=ring(p,u,cross(axis,u),r);
      strip(last,next);last=next;
    });
    if(s.shape!=="Cone")strip(last,[vertex(path[path.length-1])]);
  }
  return {vertices,faces};
}

export function solidMeshData(objects:NativeSolid[]){
  const positions:number[]=[],indices:number[]=[];
  for(const s of objects){
    const mesh=solidTriangles(s,32),offset=positions.length/3;
    for(const p of mesh.vertices)positions.push(...p);
    for(const face of mesh.faces)indices.push(...face.map(i=>offset+i));
  }
  return {label:"Native Graphics3D",positions:Float32Array.from(positions),indices:Uint32Array.from(indices),
    source:{kind:"detachedMesh" as const,fromLabel:"Kernel Lab · Graphics3D"}};
}
