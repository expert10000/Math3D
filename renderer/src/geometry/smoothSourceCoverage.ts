import type {GeometryAnalyticSurfaceDefinition} from "./exactSurfaceAnalysis";
type UV=[number,number];
/** Check every parameter segment against the represented chart faces, including missing regions. */
export function smoothPathCoveredByMesh(path:UV[],d:GeometryAnalyticSurfaceDefinition,uvs:(UV|null)[],indices:number[]):boolean{
  if(d.trims.length||indices.length>75000||path.length<2)return false;
  const domains=[d.domain.u,d.domain.v],spans=domains.map(p=>p.max-p.min),normalized=(q:UV)=>q.map((v,i)=>(v-domains[i].min)/spans[i]) as UV;
  const unwrap=(p:UV,origin:UV)=>p.map((v,i)=>v+(domains[i].periodic?Math.round(origin[i]-v):0)) as UV;
  const triangles:UV[][]=[];
  for(let i=0;i<indices.length;i+=3){const raw=indices.slice(i,i+3).map(id=>uvs[id]);if(raw.some(q=>!q))continue;
    const a=normalized(raw[0]!),b=unwrap(normalized(raw[1]!),a),c=unwrap(normalized(raw[2]!),a);
    // A pole has no unique inverse longitude. Its ordinary UV triangle could cover an absent sector.
    if([a,b,c].some(q=>q.some((v,j)=>domains[j].singularBoundaries?.some(side=>Math.abs(v-(side==="min"?0:1))<1e-10))))continue;
    triangles.push([a,b,c]);}
  const parameters=path.map(normalized);for(let i=1;i<parameters.length;i++)parameters[i]=unwrap(parameters[i],parameters[i-1]);
  const epsilon=1e-9;let checks=0;
  for(let i=1;i<parameters.length;i++){
    const p=parameters[i-1],q=parameters[i],mid=p.map((v,j)=>(v+q[j])/2) as UV,intervals:[number,number][]=[];
    for(const triangle of triangles){
      if(++checks>2500000)return false;
      const shift=triangle[0].map((v,j)=>domains[j].periodic?Math.round(mid[j]-v):0),[a,b,c]=triangle.map(v=>v.map((x,j)=>x+shift[j]) as UV);
      if([0,1].some(j=>Math.min(a[j],b[j],c[j])>Math.max(p[j],q[j])+epsilon||Math.max(a[j],b[j],c[j])<Math.min(p[j],q[j])-epsilon))continue;
      const bx=b[0]-a[0],by=b[1]-a[1],cx=c[0]-a[0],cy=c[1]-a[1],det=bx*cy-by*cx;if(Math.abs(det)<1e-16)continue;
      const bary=(r:UV)=>{const x=r[0]-a[0],y=r[1]-a[1],v=(x*cy-y*cx)/det,w=(bx*y-by*x)/det;return[1-v-w,v,w];},x=bary(p),y=bary(q);
      let start=0,end=1;
      for(let j=0;j<3;j++){const delta=y[j]-x[j];if(Math.abs(delta)<Number.EPSILON){if(x[j]<-epsilon){end=-1;break;}}
        else if(delta>0)start=Math.max(start,(-epsilon-x[j])/delta);else end=Math.min(end,(-epsilon-x[j])/delta);}
      if(end>=start)intervals.push([start,end]);
    }
    intervals.sort((a,b)=>a[0]-b[0]);let covered=0;
    for(const [a,b]of intervals){if(a>covered+epsilon)break;covered=Math.max(covered,b);if(covered>=1-epsilon)break;}
    if(covered<1-epsilon)return false;
  }
  return true;
}
