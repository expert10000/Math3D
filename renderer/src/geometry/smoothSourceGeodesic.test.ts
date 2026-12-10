import {describe,it,expect} from "vitest";
import {refineSmoothSourceGeodesic} from "./smoothSourceGeodesic";
import {getGeometryExactSurfacePreset,type GeometryAnalyticSurfaceDefinition} from "./exactSurfaceAnalysis";
const parabola=(scale=1):GeometryAnalyticSurfaceDefinition=>({...getGeometryExactSurfacePreset("plane"),id:"parabolic-cylinder",intrinsicPrimitive:undefined,
  domain:{u:{min:-1,max:1,periodic:false,seam:"none"},v:{min:-1,max:1,periodic:false,seam:"none"}},
  evaluate:(u,v)=>[u*scale,v*scale,u*u*scale/2],derivativeU:u=>[scale,0,u*scale],derivativeV:()=>[0,scale,0],
  derivativeUU:()=>[0,0,scale],derivativeUV:()=>[0,0,0],derivativeVV:()=>[0,0,0]});
const developed=(u:number)=>(u*Math.hypot(1,u)+Math.asinh(u))/2;
describe("smooth-source local geodesic refinement",()=>{
  it("solves a curved developable source against its exact flattened metric",()=>{
    const d=parabola(),path=refineSmoothSourceGeodesic(d,[-.8,-.4],[.9,.7]),length=Math.hypot(developed(.9)-developed(-.8),1.1);
    expect(path.length).toBeCloseTo(length,4);expect(path.refinementChange).toBeLessThan(.001);expect(path.residual).toBeLessThan(.002);
    [-.8,-.4].forEach((v,i)=>expect(path.parameters[0][i]).toBeCloseTo(v,12));[.9,.7].forEach((v,i)=>expect(path.parameters.at(-1)![i]).toBeCloseTo(v,12));
    path.points.forEach(([x,y,z])=>{expect(z).toBeCloseTo(x*x/2,12);const t=(developed(x)-developed(-.8))/(developed(.9)-developed(-.8));expect(y).toBeCloseTo(-.4+1.1*t,3);});
  });
  it.each([1e-15,1e15])("scales the source metric at %s",scale=>{
    const path=refineSmoothSourceGeodesic(parabola(scale),[-.8,-.4],[.9,.7]);expect(path.length/scale).toBeCloseTo(Math.hypot(developed(.9)-developed(-.8),1.1),4);
  });
  it("respects a periodic torus seam while preferring a short local winding",()=>{
    const d=getGeometryExactSurfacePreset("torus"),path=refineSmoothSourceGeodesic(d,[2*Math.PI-.1,0],[.1,0]);
    const r=Math.hypot(...d.evaluate(0,0));expect(path.length).toBeCloseTo(r*.2,5);
    path.parameters.forEach(([u,v],i)=>{const expected=d.evaluate(u,v);expected.forEach((value,k)=>expect(path.points[i][k]).toBeCloseTo(value,10));});
  });
  it("shortens a non-geodesic torus seed on the actual source and resolves its length",()=>{
    const d=getGeometryExactSurfacePreset("torus"),a:[number,number]=[0,.4],b:[number,number]=[2,1.8];
    const path=refineSmoothSourceGeodesic(d,a,b,"fine");let initial=0;
    for(let i=0;i<10000;i++){const t=(i+.5)/10000,u=a[0]+(b[0]-a[0])*t,v=a[1]+(b[1]-a[1])*t,ru=d.derivativeU(u,v),rv=d.derivativeV(u,v);initial+=Math.hypot(...ru.map((x,k)=>x*(b[0]-a[0])+rv[k]*(b[1]-a[1])))/10000;}
    expect(path.length).toBeLessThan(initial*.995);expect(path.refinementChange).toBeLessThan(.005);expect(path.evaluations).toBeLessThanOrEqual(400000);
  });
  it("matches a spherical great-circle length away from chart poles",()=>{
    const d=getGeometryExactSurfacePreset("sphere"),a:[number,number]=[.3,1],b:[number,number]=[1.2,1.7],p=d.evaluate(...a),q=d.evaluate(...b),exact=Math.acos(p.reduce((s,v,i)=>s+v*q[i],0));
    const path=refineSmoothSourceGeodesic(d,a,b);expect(path.length).toBeCloseTo(exact,4);
  });
  it("matches an elliptical cylinder's unwrapped arc metric",()=>{
    const d={...getGeometryExactSurfacePreset("cylinder"),intrinsicPrimitive:undefined,evaluate:(u:number,v:number)=>[2*Math.cos(u),Math.sin(u),v] as const,
      derivativeU:(u:number)=>[-2*Math.sin(u),Math.cos(u),0] as const,derivativeV:()=>[0,0,1] as const,derivativeUU:(u:number)=>[-2*Math.cos(u),-Math.sin(u),0] as const,derivativeUV:()=>[0,0,0] as const,derivativeVV:()=>[0,0,0] as const};
    let arc=0;for(let i=0;i<10000;i++){const u=(i+.5)*Math.PI/20000;arc+=Math.hypot(2*Math.sin(u),Math.cos(u))*Math.PI/20000;}
    const path=refineSmoothSourceGeodesic(d,[0,-.2],[Math.PI/2,.7]);expect(path.length).toBeCloseTo(Math.hypot(arc,.9),4);
  });
  it("rejects unknown trims, singular metrics and false periodic identifications",()=>{
    const d=parabola();expect(()=>refineSmoothSourceGeodesic({...d,trims:[{id:"hole",description:"unknown boundary"}]},[-.5,0],[.5,0])).toThrow("trim");
    expect(()=>refineSmoothSourceGeodesic({...d,derivativeV:()=>[0,0,0]},[-.5,0],[.5,0])).toThrow("singular");
    expect(()=>refineSmoothSourceGeodesic({...d,domain:{...d.domain,u:{...d.domain.u,periodic:true}}},[-.5,0],[.5,0])).toThrow("seam does not close");
  });
});
