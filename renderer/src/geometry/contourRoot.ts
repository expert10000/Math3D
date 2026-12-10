export type ContourPoint=[number,number,number];
export type ContourSample={point:ContourPoint;value:number|null};
export const straddlesContour=(a:number,b:number,level:number)=>
  [a,b,level].every(Number.isFinite)&&(a===level||b===level||(a<level)!==(b<level));

/** Avoid products and differences that overflow or underflow on rescaled fields. */
export function contourFraction(a:number,b:number,level:number):number{
  if(a===level)return 0;if(b===level)return 1;
  const da=Math.abs(a-level),db=Math.abs(b-level);
  if(Number.isFinite(da)&&Number.isFinite(db)){const scale=Math.max(da,db);return(da/scale)/(da/scale+db/scale);}
  const scale=Math.max(Math.abs(a),Math.abs(b),Math.abs(level));
  const x=Math.abs(a/scale-level/scale),y=Math.abs(b/scale-level/scale);return x/(x+y);
}

/** A sign jump alone is insufficient: the final evaluation must approach the level. */
export function refineContourRoot(a:ContourSample,b:ContourSample,level:number,evaluate:(t:number)=>ContourSample):ContourPoint|null{
  if(a.value===null||b.value===null||!straddlesContour(a.value,b.value,level))return null;
  if(a.value===level)return a.point;if(b.value===level)return b.point;
  const residualTolerance=Math.min(Math.abs(a.value-level),Math.abs(b.value-level))*1e-7;
  let lo=0,hi=1,left=a.value,right=b.value,point:ContourPoint|null=null,value:number|null=null;
  for(let iteration=0;iteration<49;iteration++){
    const t=iteration===0?contourFraction(a.value,b.value,level):(lo+hi)/2;
    if(!(t>=lo&&t<=hi)||!Number.isFinite(t))return null;
    const sample=evaluate(t);value=sample.value;point=sample.point;
    if(value===null||!Number.isFinite(value)||!point.every(Number.isFinite))return null;
    if(value===level||Math.abs(value-level)<=residualTolerance)return point;
    if((left<level)!==(value<level)){hi=t;right=value;}else{lo=t;left=value;}
  }
  // A root can lie between adjacent representable chart parameters (e.g. cos(v)=0.5).
  // Both sides must approach zero; one tiny side of a large discontinuity is insufficient.
  const scale=Math.max(Math.abs(a.value),Math.abs(b.value),Math.abs(level));
  if(point&&[left,right].every(v=>Math.abs(v/scale-level/scale)<=1e-7))return point;
  return null;
}
