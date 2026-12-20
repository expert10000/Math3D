import {prepareCurveChart,prepareSurfaceDocumentDifferential,analyzeCurveDifferentialGeometry,
  type Curve3D,type CurveDocument,type SurfaceDocument} from "@math3d/core";

const vec=([x,y,z]:number[])=>({x,y,z});
export function chartFrame(curve:CurveDocument,surface:SurfaceDocument,t:number,reverse=false){
  const link=curve.source.definition.surfaceLink;
  if(link?.surfaceId!==surface.identity.id||link.surfaceRevision!==surface.identity.revision)
    throw Error("Surface link is stale.");
  const chart=prepareCurveChart(curve),map=prepareSurfaceDocumentDifferential(surface);
  if(chart.status!=="ready")throw Error(chart.reason);
  if(map.status!=="ready")throw Error(map.reason);
  const {min,max,closed,periodic}=curve.source.domain;
  if(!(t>=min&&t<=max))throw Error("Parameter outside chart.");
  const cache=new Map<number,ReturnType<typeof jet>>();
  function jet(q:number){
    if(chart.status!=="ready"||map.status!=="ready")throw Error("Missing chart");
    const c=chart.plan.evaluate([q],{method:"automatic"});
    if(!c.position||!c.jacobian||!c.hessians)throw Error("Chart gap");
    const s=map.plan.evaluate(c.position,{method:"automatic"});
    if(!s.position||!s.jacobian||!s.hessians)throw Error("Surface gap");
    const [u,v]=c.jacobian.map(r=>r[0]),[a,b]=c.hessians.map(m=>m[0][0]);
    const d=s.jacobian,h=s.hessians;
    const sign=reverse?-1:1;
    return {p:vec([...s.position]),d:vec(d.map(r=>r[0]*u+r[1]*v)),
      dd:vec(d.map((r,i)=>r[0]*a+r[1]*b+h[i][0][0]*u*u+2*h[i][0][1]*u*v+h[i][1][1]*v*v)),
      n:vec([0,1,2].map(i=>{const x=d[(i+1)%3],y=d[(i+2)%3];return sign*(x[0]*y[1]-x[1]*y[0]);}))};
  }
  function at(q:number){
    const row=cache.get(q)??jet(q);cache.set(q,row);return row;
  }
  const path:Curve3D={kind:"parametric",dimension:3,id:curve.identity.id,name:"Linked chart curve",
    domain:{tMin:min,tMax:max,closed,periodic},eval:q=>at(q).p,derivative:q=>at(q).d,secondDerivative:q=>at(q).dd};
  const field=analyzeCurveDifferentialGeometry(path,{parameters:[...Array.from({length:65},(_,i)=>i===64?max:min+(max-min)*i/64),t],
    surfaceContext:{dependency:link,normalAt:q=>at(q).n}});
  const row=field.points.find(p=>Math.abs(p.t-t)<1e-14);
  if(!row?.tangent)throw Error("Moving frame unavailable at this visit.");
  const {curvature:k,normalCurvature:n,geodesicCurvature:g}=row;
  return {row,initial:field.points.find(p=>p.bishopNormal)?.bishopNormal,rotation:field.bishopHolonomy,
    warnings:field.warnings,defect:k===null||n===null||g===null?null:Math.abs(k*k-n*n-g*g)};
}
