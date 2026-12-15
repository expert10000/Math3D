import {createSurfaceDocument,createDocumentIdentity,createStableDocumentId,prepareSurfaceDocumentDifferential,
  type SurfaceDocumentSource,type SurfaceDocument} from "@math3d/core";

type V3=Readonly<{x:number;y:number;z:number}>;
type ObjectInput=Readonly<{id:string;name:string;type:string;params:Readonly<Record<string,unknown>>;
  transform:Readonly<{position:V3;rotation:V3;scale:V3}>}>;
type Axis=Readonly<{min:number;max:number;periodic:boolean;singularBoundaries?:readonly ("min"|"max")[]}>;
type ExactChart=Readonly<{domain:{u:Axis;v:Axis};orientation:{sign:1|-1};units:{position:string};
  evaluate:(u:number,v:number)=>readonly[number,number,number]}>;
// The legacy Real parser treats e as a mathematical constant. Emit ordinary decimal literals.
const f=(n:number)=>{
  if(!Number.isFinite(n))throw new TypeError("Non-finite chart coefficient.");
  const text=String(n),match=/^(-?)([0-9]+)(?:\.([0-9]+))?e([+-]?[0-9]+)$/i.exec(text);
  if(!match)return "("+text+")";
  const [,sign,whole,fraction="",exponent]=match,digits=whole!+fraction,index=whole!.length+Number(exponent);
  if(Math.abs(index)>100)throw new TypeError("Chart coefficient outside decimal-expression range.");
  const decimal=index<=0?"0."+"0".repeat(-index)+digits:index>=digits.length?digits+"0".repeat(index-digits.length):digits.slice(0,index)+"."+digits.slice(index);
  return "("+sign+decimal+")";
};
const vector=(v:V3)=>[v.x,v.y,v.z] as const;

/** Build a native world-coordinate chart for supported procedural primitives. The Geometry workbench's
 * independent analytical evaluator must agree at interior verification points before the source is offered.
 * Caps, trimmed/constructed objects, arbitrary meshes and unsupported primitives are never inferred. */
export function nativeGeometryStudySource(object:ObjectInput|null,revision:number,exact:ExactChart|null):SurfaceDocument|null{
  if(!object||!exact||!["plane","sphere","cylinder","torus"].includes(object.type)||!Number.isSafeInteger(revision)||revision<0)return null;
  try{
    const p=object.params,n=(key:string,fallback:number)=>Number(p[key]??fallback),radius=n("radius",1),tube=n("tube",.35);
    let local:readonly[string,string,string];
    if(object.type==="sphere"){if(!(radius>0))return null;local=[f(radius)+"*sin(v)*cos(u)",f(radius)+"*sin(v)*sin(u)",f(radius)+"*cos(v)"];}
    else if(object.type==="cylinder"){const r=n("radiusTop",1);if(!(r>0)||r!==n("radiusBottom",1))return null;local=[f(r)+"*cos(u)","v","-"+f(r)+"*sin(u)"];}
    else if(object.type==="torus"){if(!(radius>tube&&tube>0))return null;const t="("+f(radius)+"+"+f(tube)+"*cos(v))";local=[t+"*cos(u)",t+"*sin(u)",f(tube)+"*sin(v)"];}
    else{const axis=String(p.axis??"xy");if(!["xy","xz","yz"].includes(axis))return null;local=axis==="xz"?["u","0","-v"]:axis==="yz"?["0","v","-u"]:["u","v","0"];}
    const {position,rotation,scale}=object.transform;
    if(![...vector(position),...vector(rotation),...vector(scale)].every(Number.isFinite)||vector(scale).some(v=>Math.abs(v)<=1e-10))return null;
    // Same XYZ Euler convention as Geometry's Matrix4.compose, including nonuniform and reflected scales.
    const [x,y,z]=vector(rotation).map(a=>a*Math.PI/180),a=Math.cos(x!),b=Math.sin(x!),c=Math.cos(y!),d=Math.sin(y!),e=Math.cos(z!),g=Math.sin(z!);
    const m=[[c*e,-c*g,d],[a*g+b*e*d,a*e-b*g*d,-b*c],[b*g-a*e*d,b*e+a*g*d,a*c]],s=vector(scale),t=vector(position);
    const expressions=m.map((row,i)=>f(t[i]!)+"+"+row.map((v,j)=>f(v*s[j]!)+"*("+local[j]+")").join("+"));
    const axes=[exact.domain.u,exact.domain.v] as const;
    if(axes.some(q=>!Number.isFinite(q.min)||!Number.isFinite(q.max)||q.min>=q.max))return null;
    // Exclude known singular chart poles by a fixed small inset; do not claim a welded/closed primitive.
    const bound=(q:Axis,label:string)=>{const inset=(q.max-q.min)/64;
      return {min:q.min+(q.singularBoundaries?.includes("min")?inset:0),max:q.max-(q.singularBoundaries?.includes("max")?inset:0),periodic:false,label};};
    const source:SurfaceDocumentSource={representation:"parametric",domain:{kind:"parameter",u:bound(axes[0],"u"),v:bound(axes[1],"v")},
      units:{length:exact.units.position,angle:"rad"},orientation:{convention:"parameter-cross",sign:exact.orientation.sign,description:"Geometry primitive world chart"},
      definition:{familyId:"geometry.native-study."+object.type,expressions:{x:expressions[0]!,y:expressions[1]!,z:expressions[2]!}},
      parameters:{geometryObjectId:object.id,geometryObjectRevision:revision,chartScope:"primitive-smooth-patch",geometryPeriodic:axes.map(q=>q.periodic)},branchPolicy:null};
    const identity=createDocumentIdentity(createStableDocumentId("surface",{geometryStudyObject:object.id}),source,revision+1);
    const document=createSurfaceDocument({source,identity,metadata:{title:object.name+" · native world chart"}});
    const prepared=prepareSurfaceDocumentDifferential(document);if(prepared.status!=="ready")return null;
    for(const [u,v] of [[.23,.31],[.67,.43],[.41,.79],[.5,.5]]){
      const q=prepared.plan.axes.map((axis,i)=>axis.min+(axis.max-axis.min)*(i===0?u!:v!));
      const d=prepared.plan.evaluate(q,{method:"automatic",maxWork:100000,maxEvaluations:1});
      const expected=exact.evaluate(q[0]!,q[1]!);
      if(d.status!=="value"||!d.position||!expected.every(Number.isFinite)||
        d.position.some((value,i)=>Math.abs(value-expected[i]!)>1e-9*Math.max(1,Math.abs(value),Math.abs(expected[i]!))))return null;
    }
    return document;
  }catch{return null;}
}
