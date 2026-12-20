import {createCurveDocument,type CurveDocument} from "./curveDocument";
import {prepareCurveDocumentDifferential} from "./mathematicalParametricDocuments";
import {curveBending,curveTorsion,speedTolerance} from "./geometry/curve-core/eval/regularity";
import {crossPoint3,normalizePoint} from "./geometry/curve-core/utils/vector";
import {parseLanguage,LanguageError,type SyntaxNode} from "./languageParser";
import {constant,heads} from "./nativePlotSyntax";
import {plotTokens,plotCoordinate} from "./nativeSpaceCurve";

type Options={tolerance?:number;maxEvaluations?:number};
const vec=([x,y,z=0]:readonly number[])=>({x,y,z});

/** Traversal distance counts every visit. Never substitute a partial integral for the requested length. */
export function prepareNativeCurveStudy(document:CurveDocument){
  const prepared=prepareCurveDocumentDifferential(document);
  if(prepared.status!=="ready")throw Error(prepared.reason);
  const plan=prepared.plan,axis=plan.axes[0]!;
  const jet=(t:number)=>plan.evaluate([t],{method:"automatic"});
  const velocity=(t:number)=>jet(t).jacobian?.map(row=>row[0]);
  function distance(a:number,b:number,{tolerance=1e-8,maxEvaluations=4097}:Options={}){
    if(!Number.isFinite(tolerance)||tolerance<=0||!Number.isSafeInteger(maxEvaluations)||maxEvaluations<1||maxEvaluations>65537)
      throw Error("Use positive tolerance and a work budget of 1–65537 evaluations.");
    const lo=Math.min(a,b),hi=Math.max(a,b);
    let evaluations=0;
    const finish=(reason:string,value:number|null=null,errorEstimate:number|null=null)=>({
      method:"nested Simpson on AD speed",status:value===null?"incomplete" as const:"complete" as const,
      tolerance,evaluations,value,errorEstimate,reason,from:a,to:b});
    if(!(lo>=axis.min&&hi<=axis.max))return finish("Outside the parameter interval");
    const cache=new Map<number,number>();
    let prior:number|undefined;
    // Cross-check on an independent grid before accepting nested-grid agreement.
    // Repeated visits can otherwise alias on powers of two.
    let independent=0;
    for(let scale=8;scale<=65536;scale*=2)for(const n of [scale*3/4,scale]){
      let sum=0;
      for(let i=0;i<=n;i++){
        const f=i/n;
        let speed=cache.get(f);
        if(speed===undefined){
          if(evaluations>=maxEvaluations)return finish("Evaluation budget exhausted");
          evaluations++;
          const v=velocity(i===n?hi:lo+f*(hi-lo));
          if(!v)return finish("Speed is undefined or unavailable");
          speed=Math.hypot(...v);cache.set(f,speed);
        }
        sum+=speed*(i===0||i===n?1:i%2?4:2);
      }
      const estimate=sum*(hi-lo)/(3*n);
      if(!Number.isFinite(estimate))return finish("Non-finite length");
      if(n!==scale){independent=estimate;continue;}
      if(prior!==undefined){
        const error=Math.max(Math.abs(estimate-prior)/15,Math.abs(estimate-independent));
        if(error<=tolerance)return finish("Estimated absolute tolerance met",estimate,error);
      }
      prior=estimate;
    }
    return finish("Refinement limit");
  }
  function visit(t:number,options?:Options){
    const j=jet(t);
    if(!j.jacobian||!j.hessians)throw Error(j.diagnostic?.message??j.reason);
    const v=j.jacobian.map(r=>r[0]),speed=Math.hypot(...v),d=vec(v);
    const bending=curveBending(d,vec(j.hessians.map(m=>m[0][0])));
    const tangent=speed>speedTolerance?normalizePoint(d):null;
    const binormal=bending.defined?normalizePoint(bending.cross):null;
    const normal=binormal&&tangent?normalizePoint(crossPoint3(binormal,tangent)):null;
    // The automatic plan supplies two orders. Estimate jerk only at interior regular points.
    let torsion:number|null=null;
    const h=Math.min((axis.max-axis.min)*1e-5,(axis.max-t)/2,(t-axis.min)/2,1e-4);
    if(bending.defined&&plan.ambientDimension===3&&h>0&&t+h>t&&t-h<t){
      const a=jet(t-h).hessians,b=jet(t+h).hessians;
      if(a&&b)torsion=curveTorsion(bending,vec(b.map((m,i)=>(m[0][0]-a[i][0][0])/(2*h))));
    }
    return {t,point:j.position,speed,curvature:bending.curvature,torsion,tangent,normal,binormal,
      frameMethod:"Frenet from automatic derivatives",torsionMethod:torsion===null?null:"centered difference of AD acceleration",
      cumulative:distance(axis.min,t,options)};
  }
  return {visit,distance};
}

export function curveStudySpec(source:string,n:SyntaxNode){
  const [coords,range]=n.args;
  const frame=n.text==="FrenetSerretSystem";
  if(coords.kind!=="list"||![2,3].includes(coords.args.length))throw new LanguageError("LANG005","Use two or three coordinates",coords.span);
  const variable=frame?range:range.args[0];
  if(!frame&&(range.kind!=="list"||range.args.length!==3)||variable?.kind!=="symbol"||heads.has(variable.text)||["I","Pi","E"].includes(variable.text))
    throw new LanguageError("LANG005",frame?"Use a local symbol":"Use {t,a,b}",range.span);
  const expressions=coords.args.map(c=>plotCoordinate(source,c,[variable.text],["t"]));
  const [x,y,z]=expressions;
  const unit=x==="cos(t)"&&y==="sin(t)"&&(!z||z==="t");
  if(frame){
    if(!unit||!z)throw new LanguageError("LANG005","Exact frames currently support the unit helix. Use a numerical Curve study otherwise.",coords.span);
    return {frame:true as const,name:variable.text};
  }
  const limits=range.args.slice(1).map(node=>{
    try{return constant(plotTokens(source,node));}catch{throw new LanguageError("LANG005","Use finite real bounds",node.span);}
  });
  const [a,b]=limits;
  if(a===b||!Number.isFinite(b-a))throw new LanguageError("LANG005","Use distinct finite bounds",range.span);
  const ends=range.args.slice(1).map(node=>plotTokens(source,node).join(""));
  if(n.text==="ArcLength"&&(!unit||!ends.includes("0")||!ends.some(s=>s==="2Pi"||s==="2*Pi")))
    throw new LanguageError("LANG005","Use M3DTraversalLength for an explicitly numerical estimate outside the exact circle and helix forms.",coords.span);
  return {frame:false as const,x,y,z,a,b};
}

const formatList=(x:unknown):string=>Array.isArray(x)?"{"+x.map(formatList).join(", ")+"}":String(x);
export function runCurveStudyCommand(source:string){
  const n=parseLanguage(source).root.args[0];
  if(!["FrenetSerretSystem","ArcLength","M3DTraversalLength"].includes(n.text)||n.args.length!==2)
    throw new LanguageError("LANG002","Expected a curve study with two arguments",n.span);
  const spec=curveStudySpec(source,n);
  if(spec.frame){
    const q=spec.name,s="Sin["+q+"]",c="Cos["+q+"]";
    // Unit helix. v = sqrt(2), T' = N/sqrt(2), B' = -N/sqrt(2).
    const result=[["1/2","1/2"],[["-"+s+"/Sqrt[2]",c+"/Sqrt[2]","1/Sqrt[2]"],
      ["-"+c,"-"+s,"0"],[s+"/Sqrt[2]","-"+c+"/Sqrt[2]","1/Sqrt[2]"]]] as const;
    return {kind:"CurveStudy" as const,source,exact:true,result,display:formatList(result)};
  }
  const {x,y,z,a,b}=spec;
  if(n.text==="ArcLength"){
    const result=z?"2 Pi Sqrt[2]":"2 Pi";
    return {kind:"CurveStudy" as const,source,exact:true,result,display:result};
  }
  const doc=createCurveDocument({stableKey:source,source:{representation:"parametric",dimension:z?3:2,
    domain:{parameter:"t",min:Math.min(a,b),max:Math.max(a,b),closed:false,periodic:false},
    orientation:{direction:b<a?"reverse":"forward"},units:{position:"unitless",parameter:"unitless",angle:"rad"},
    dependencies:[],derivatives:{},definition:{familyId:"native.traversal",expressions:z?{x,y,z}:{x,y}}}});
  const result=prepareNativeCurveStudy(doc).distance(a,b);
  return {kind:"CurveStudy" as const,source,exact:false,result,
    display:result.value===null?"Incomplete · "+result.reason:"≈ "+result.value+" · estimated tolerance "+result.tolerance+" · "+result.method};
}
