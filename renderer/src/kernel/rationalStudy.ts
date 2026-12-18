import { compileMathematicalNumericExpression, normalizeRationalForm, parseMathematicalExpression,
  type MathematicalExactValue as Q, type RationalForm } from "@math3d/core";

export const exactText = (x:Q) => x.kind==="integer" ? x.value :
  x.denominator==="1" ? x.numerator : x.numerator+"/"+x.denominator;
const numeric = (x:Q) => x.kind==="integer" ? Number(x.value) : Number(x.numerator)/Number(x.denominator);
export function rationalStudy(text:string) {
  const parsed = parseMathematicalExpression(text,[{id:"x",name:"x"}]);
  if (!parsed.ok) throw Error(parsed.diagnostic.message);
  return normalizeRationalForm(parsed.ast,"x");
}

/** Binary64 is used only for plotting. Never draw across a pole or unlocated exclusion. */
export function rationalPlot(form:RationalForm, left=-3, right=3) {
  if (!form.pointsComplete || !(right>left) || !Number.isFinite(right-left)) return null;
  const points = form.points.map(p=>({x:numeric(p.x),y:p.limit===null?null:numeric(p.limit)}))
    .filter(p=>p.x>=left&&p.x<=right);
  const plan = compileMathematicalNumericExpression(form.expression);
  const line = Array.from({length:241},(_,i)=>{
    const x=left+(right-left)*i/240;
    const y=plan.evaluate({x}).value;
    return {x,y:typeof y==="number"&&Number.isFinite(y)?y:null};
  });
  const values = [...line,...points].flatMap(p=>p.y===null?[]:[p.y]);
  const lo=Math.min(0,...values), hi=Math.max(0,...values);
  if (!values.length || !Number.isFinite(hi-lo)) return null;
  const sx=(x:number)=>14+372*((x-left)/(right-left));
  const sy=(y:number)=>156-142*((y-lo)/(hi-lo||1));
  let pen=false, previous=left, path="";
  for(const {x,y} of line) {
    if(points.some(p=>previous<p.x&&p.x<=x))pen=false;
    previous=x;
    if(y===null || points.some(p=>p.x===x)){pen=false;continue;}
    path+=(pen?"L":"M")+sx(x).toFixed(3)+" "+sy(y).toFixed(3);
    pen=true;
  }
  return {path,axis:sy(0),holes:points.flatMap(p=>p.y===null?[]:[{x:sx(p.x),y:sy(p.y),at:p.x}])};
}
