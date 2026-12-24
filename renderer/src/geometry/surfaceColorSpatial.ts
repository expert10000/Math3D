import {Box3,Ray,Triangle,Vector3} from "three";
import type {SurfaceMeshData} from "../mesh/surfaceMesh";

type Face={triangle:Triangle;normal:Vector3;bounds:Box3;center:Vector3};
type Node={bounds:Box3;faces?:Face[];left?:Node;right?:Node};
type Hit={distance:number;point:Vector3;normal:Vector3};
type BoundaryMesh = Pick<SurfaceMeshData, "positions" | "indices">;

export function surfaceBoundaryFitsVerificationLimits(mesh: BoundaryMesh): boolean {
  const vertexCount = mesh.positions.length / 3;
  return vertexCount <= 150_000 && (mesh.indices?.length ?? vertexCount) <= 600_000;
}
export const boundaryPositionKey = (x:number,y:number,z:number,epsilon:number) =>
  `${Math.round(x/epsilon)},${Math.round(y/epsilon)},${Math.round(z/epsilon)}`;
function facesCross(a:Face,b:Face,epsilon:number){
  if(!a.bounds.intersectsBox(b.bounds))return false;
  const av=[a.triangle.a,a.triangle.b,a.triangle.c],bv=[b.triangle.a,b.triangle.b,b.triangle.c];
  const distances=bv.map(p=>p.clone().sub(av[0]).dot(a.normal));
  if(distances.every(d=>d>epsilon)||distances.every(d=>d<-epsilon))return false;
  const reverse=av.map(p=>p.clone().sub(bv[0]).dot(b.normal));
  if(reverse.every(d=>d>epsilon)||reverse.every(d=>d<-epsilon))return false;
  if(distances.every(d=>Math.abs(d)<=epsilon)&&reverse.every(d=>Math.abs(d)<=epsilon)){
    const n=a.normal.toArray().map(Math.abs),drop=n.indexOf(Math.max(...n)),axes=[0,1,2].filter(i=>i!==drop);
    const xy=(p:Vector3)=>axes.map(i=>p.getComponent(i));const aa=av.map(xy),bb=bv.map(xy);
    const orient=(p:number[],q:number[],r:number[])=>(q[0]-p[0])*(r[1]-p[1])-(q[1]-p[1])*(r[0]-p[0]);
    const tol=epsilon*Math.max(a.bounds.getSize(new Vector3()).length(),b.bounds.getSize(new Vector3()).length());
    const interior=(p:number[],tri:number[][])=>{const s=tri.map((q,i)=>orient(q,tri[(i+1)%3],p));return s.every(v=>v>tol)||s.every(v=>v<-tol);};
    if(aa.some(p=>interior(p,bb))||bb.some(p=>interior(p,aa)))return true;
    for(let i=0;i<3;i++)for(let j=0;j<3;j++){
      const p=aa[i],q=aa[(i+1)%3],r=bb[j],s=bb[(j+1)%3];
      if(orient(p,q,r)*orient(p,q,s)<-tol*tol&&orient(r,s,p)*orient(r,s,q)<-tol*tol)return true;
    }
    return false;
  }
  if(av.filter(p=>bv.some(q=>p.distanceToSquared(q)<=epsilon**2)).length>=2)return false;
  const point=new Vector3();
  for(const [vertices,other] of [[av,b.triangle],[bv,a.triangle]] as const)for(let i=0;i<3;i++){
    // A non-coplanar edge incident to an exact shared vertex meets the
    // other plane there. Near parallelism can move this endpoint hit into
    // the edge numerically. Test the opposite edges in both directions
    // for a crossing beyond that vertex. Coplanar pairs were handled above.
    const end=vertices[(i+1)%3];
    if([other.a,other.b,other.c].some(v=>v.equals(vertices[i])||v.equals(end)))continue;
    const origin=vertices[i],edge=end.clone().sub(origin),length=edge.length();
    if(length<=epsilon)continue;
    if(new Ray(origin,edge.multiplyScalar(1/length)).intersectTriangle(other.a,other.b,other.c,false,point)){
      const t=point.distanceTo(origin);if(t>epsilon&&t<length-epsilon)return true;
    }
  }
  return false;
}
/** Small worker-local spatial index. No mutable scene/render objects cross the worker boundary. */
export class SurfaceColorSpatial {
  readonly root:Node;
  readonly epsilon:number;
  readonly closedOriented:boolean;
  readonly componentCount:number;
  /** Vertex-to-component identities for a verified disconnected boundary, with -1 for unused vertices. */
  readonly disconnectedComponentIds:Int32Array|null;
  readonly boundaryReason:string;
  readonly reason:string;
  constructor(mesh:BoundaryMesh,{countComponents=false}:{countComponents?:boolean}={}){
    if(!surfaceBoundaryFitsVerificationLimits(mesh))throw new Error("Opposite-wall and reference queries support up to 200,000 triangles. Use a smaller analysis tessellation.");
    const count=mesh.positions.length/3,ids=mesh.indices?Array.from(mesh.indices):Array.from({length:count},(_,i)=>i);
    const points=Array.from({length:count},(_,i)=>new Vector3().fromArray(mesh.positions,i*3));
    const bounds=new Box3().setFromPoints(points),size=bounds.getSize(new Vector3()).length();
    this.epsilon=Math.max(size*1e-8,1e-12);
    const keys=points.map(p=>boundaryPositionKey(p.x,p.y,p.z,this.epsilon));
    const edges=new Map<string,{count:number;balance:number}>(),faces:Face[]=[],links=new Map<string,[string,string][]>();
    let invalid=points.some(p=>!p.toArray().every(Number.isFinite))||ids.length%3!==0;
    for(let i=0;i+2<ids.length;i+=3){
      const abc=ids.slice(i,i+3);if(abc.some(id=>!Number.isInteger(id)||id<0||id>=count)){invalid=true;continue;}
      const [a,b,c]=abc.map(id=>points[id]);const cross=b.clone().sub(a).cross(c.clone().sub(a));
      // Display spheres duplicate pole vertices; zero-area faces carry no boundary.
      if(cross.lengthSq()<=this.epsilon**4)continue;
      const triangle=new Triangle(a,b,c),normal=cross.normalize();
      faces.push({triangle,normal,bounds:new Box3().setFromPoints([a,b,c]),center:a.clone().add(b).add(c).multiplyScalar(1/3)});
      for(let v=0;v<3;v++){const key=keys[abc[v]],link=links.get(key)??[];link.push([keys[abc[(v+1)%3]],keys[abc[(v+2)%3]]]);links.set(key,link);}
      for(let e=0;e<3;e++){const ka=keys[abc[e]],kb=keys[abc[(e+1)%3]];if(ka===kb){invalid=true;continue;}
        const key=ka<kb?`${ka}|${kb}`:`${kb}|${ka}`,edge=edges.get(key)??{count:0,balance:0};edge.count++;edge.balance+=ka<kb?1:-1;edges.set(key,edge);}
    }
    const vertexManifold=Array.from(links.values()).every(link=>{
      const neighbors=new Map<string,string[]>();for(const [a,b] of link){neighbors.set(a,[...(neighbors.get(a)??[]),b]);neighbors.set(b,[...(neighbors.get(b)??[]),a]);}
      if(Array.from(neighbors.values()).some(n=>n.length!==2))return false;
      const visited=new Set<string>(),queue=[neighbors.keys().next().value!];
      while(queue.length){const key=queue.pop()!;if(visited.has(key))continue;visited.add(key);queue.push(...neighbors.get(key)!);}
      return visited.size===neighbors.size;
    });
    const topologyValid=!invalid&&vertexManifold&&faces.length>3&&Array.from(edges.values()).every(e=>e.count===2&&e.balance===0);
    const build=(list:Face[]):Node=>{
      const box=new Box3();for(const face of list)box.union(face.bounds);
      if(list.length<=12)return{bounds:box,faces:list};
      const size=box.getSize(new Vector3()),axis=size.x>=size.y&&size.x>=size.z?"x":size.y>=size.z?"y":"z";
      list.sort((a,b)=>a.center[axis]-b.center[axis]);const mid=Math.floor(list.length/2);
      return{bounds:box,left:build(list.slice(0,mid)),right:build(list.slice(mid))};
    };
    this.root=build(faces);
    let checks=0,crossing=false,incomplete=false;
    const pairs=(a:Node,b:Node,same:boolean)=>{
      if(crossing||incomplete||!a.bounds.intersectsBox(b.bounds))return;
      if(a.faces&&b.faces){for(let i=0;i<a.faces.length;i++)for(let j=same?i+1:0;j<b.faces.length;j++){
        if(++checks>2000000){incomplete=true;return;}if(facesCross(a.faces[i],b.faces[j],this.epsilon)){crossing=true;return;}}}
      else if(same){pairs(a.left!,a.left!,true);pairs(a.left!,a.right!,false);pairs(a.right!,a.right!,true);}
      else if(a.faces){pairs(a,b.left!,false);pairs(a,b.right!,false);}
      else{pairs(a.left!,b,false);pairs(a.right!,b,false);}
    };
    if(topologyValid)pairs(this.root,this.root,true);
    this.closedOriented=topologyValid&&!crossing&&!incomplete;
    let componentCount = 0;
    const componentByKey = new Map<string, number>();
    if (this.closedOriented && countComponents) {
      for (const start of links.keys()) {
        if (componentByKey.has(start)) continue;
        const id = componentCount++;
        componentByKey.set(start, id);
        const stack = [start];
        while (stack.length) {
          const key = stack.pop()!;
          for (const edge of links.get(key)!) for (const neighbor of edge) {
            if (componentByKey.has(neighbor)) continue;
            componentByKey.set(neighbor, id);
            stack.push(neighbor);
          }
        }
      }
    }
    this.componentCount=componentCount;
    this.disconnectedComponentIds=componentCount>1 ? Int32Array.from(keys,key=>componentByKey.get(key)??-1) : null;
    this.boundaryReason=crossing?"The boundary has intersecting triangles."
      :incomplete?"Boundary verification exceeded its limit. Reduce the display tessellation and try again."
      :this.closedOriented?"Closed, consistently wound triangle boundary."
      :"A finite, closed, consistently wound manifold boundary is required.";
    this.reason=crossing?"Intersecting boundary triangles: signed reference deviation and thickness are undefined.":incomplete?"Boundary intersection verification exceeded the analysis budget. Use a smaller tessellation; signed deviation and thickness are undefined.":this.closedOriented?"Closed, consistently wound triangle boundary; orientation is checked locally against material occupancy.":"Requires a finite, closed, consistently oriented manifold boundary. Open, nonmanifold or inconsistent surfaces are undefined.";
  }
  hits(origin:Vector3,direction:Vector3):Hit[]{
    const ray=new Ray(origin,direction),hits:Hit[]=[],point=new Vector3();
    const visit=(node:Node)=>{if(!ray.intersectsBox(node.bounds))return;
      if(node.faces)for(const face of node.faces){if(ray.intersectTriangle(face.triangle.a,face.triangle.b,face.triangle.c,false,point)){
        const distance=point.distanceTo(origin);if(distance>this.epsilon)hits.push({distance,point:point.clone(),normal:face.normal});}}
      else{visit(node.left!);visit(node.right!);}};
    visit(this.root);hits.sort((a,b)=>a.distance-b.distance);
    // A ray through an edge hits both incident triangles at one physical crossing.
    return hits.filter((h,i)=>!i||Math.abs(h.distance-hits[i-1].distance)>this.epsilon*8);
  }
  inside(point:Vector3):boolean|null{
    if(!this.closedOriented)return null;
    const votes=[[1,.371,.529],[.217,1,.693],[.613,.419,1]].map(v=>{
      const direction=new Vector3(...v).normalize(),hits=this.hits(point,direction);
      if(hits.some(h=>Math.abs(h.normal.dot(direction))<1e-7))return null;
      return hits.length%2===1;
    });
    return votes.every(v=>v===votes[0])?votes[0]:null;
  }
  orientedAt(point:Vector3,normal:Vector3):boolean{
    const offset=this.epsilon*32;
    return this.inside(point.clone().addScaledVector(normal,-offset))===true&&this.inside(point.clone().addScaledVector(normal,offset))===false;
  }
  closest(point:Vector3):{point:Vector3;normal:Vector3;distance:number}|null{
    let best:{point:Vector3;normal:Vector3;distance:number}|null=null;const q=new Vector3();
    const visit=(node:Node)=>{if(best&&node.bounds.distanceToPoint(point)>best.distance)return;
      if(node.faces)for(const face of node.faces){face.triangle.closestPointToPoint(point,q);const distance=q.distanceTo(point);
        if(!best||distance<best.distance)best={point:q.clone(),normal:face.normal,distance};}
      else{const children=[node.left!,node.right!].sort((a,b)=>a.bounds.distanceToPoint(point)-b.bounds.distanceToPoint(point));children.forEach(visit);}};
    visit(this.root);return best;
  }
  deviation(point:Vector3):number|null{
    if(!this.closedOriented)return null;
    const closest=this.closest(point);if(!closest||!this.orientedAt(closest.point,closest.normal))return null;
    if(closest.distance<this.epsilon)return 0;
    const inside=this.inside(point);return inside===null?null:(inside?-1:1)*closest.distance;
  }
  thickness(point:Vector3,normal:Vector3):number|null{
    if(!this.closedOriented||!this.orientedAt(point,normal))return null;
    const offset=this.epsilon*32,origin=point.clone().addScaledVector(normal,-offset),direction=normal.clone().negate();
    const hit=this.hits(origin,direction)[0];
    if(!hit||hit.normal.dot(normal)>-1e-4||!this.orientedAt(hit.point,hit.normal))return null;
    return hit.distance+offset;
  }
}
