import {fitSplineToPoints,evaluateSpline,evaluateSplineDerivative,type CurvePoint,type SplineFitOptions} from "@math3d/core";

const xyz=(p:CurvePoint)=>[p.x,p.y,"z" in p?p.z:0];
function curvature(a:number[],b:number[]){
  const [x,y,z]=a,[u,v,w]=b,speed=Math.hypot(...a);
  return speed>1e-10?Math.hypot(y*w-z*v,z*u-x*w,x*v-y*u)/speed**3:null;
}
export function compareFits(points:readonly CurvePoint[],options:Omit<SplineFitOptions,"parameters"|"spacing">,units:string){
  if(points.length>8192)throw Error("Compare up to 8192 saved observations.");
  return (["chord-length","centripetal"] as const).map(spacing=>{
    const fit=fitSplineToPoints(points,{...options,spacing});
    const rows=points.map((point,index)=>{
      const t=fit.parameters[index],source=xyz(point),fitted=xyz(evaluateSpline(fit.definition,t));
      const residual=fitted.map((v,i)=>v-source[i]);
      const a=xyz(evaluateSplineDerivative(fit.definition,t)),b=xyz(evaluateSplineDerivative(fit.definition,t,2));
      return {id:index+1,source,fitted,residual,t,weight:1,units,error:Math.hypot(...residual),
        spatial:curvature(a,b),projected:curvature([a[0],a[1],0],[b[0],b[1],0])};
    });
    const worst=rows.reduce((a,b)=>a.error>=b.error?a:b);
    const rms=Math.hypot(...rows.map(r=>r.error))/Math.sqrt(rows.length);
    return {spacing,rows,worst,rms};
  });
}
