import {validateMathematicalAst,type MathematicalNode as Node} from "./mathematicalAst";
import {compileMathematicalNumericExpression} from "./mathematicalNumericEvaluator";
import {mathematicalPolynomialFromAst} from "./mathematicalPolynomial";
import {MATHEMATICAL_QUADRATURE_LIMITS as limits} from "./mathematicalQuadrature";

// Positive half of the Gauss 7 / Kronrod 15 pair, then the common centre.
const nodes=[.9914553711208126,.9491079123427585,.8648644233597691,.7415311855993945,
  .5860872354676911,.4058451513773972,.2077849550078985,0];
const kronrod=[.02293532201052922,.06309209262997855,.1047900103222502,.1406532597155259,
  .1690047266392679,.1903505780647854,.2044329400752989,.2094821410847278];
const gauss=[0,.1294849661688697,0,.2797053914892767,0,.3818300505051189,0,.4179591836734694];
export type EmbeddedIntegral={expression:unknown;variable:string;lower:number;upper:number;breakpoints?:number[];
  absoluteTolerance?:number;maxEvaluations?:number};
type Panel={lower:number;upper:number;estimate:number;error:number;depth:number};
export function integrateEmbedded(request:EmbeddedIntegral){
  const {variable,lower,upper,breakpoints=[],absoluteTolerance:tol=1e-9,maxEvaluations:budget=limits.maxEvaluations}=request;
  let evaluations=0,operations=0,frequency=0;
  const panels:Panel[]=[];
  const finish=(status:"converged"|"unconverged"|"unsupported"|"divergent",reason:string,complete=false)=>({
    method:"gauss-kronrod-7-15",status,reason,evaluations,operations,panels,frequency,absoluteTolerance:tol,
    estimate:complete?(lower>upper?-1:1)*panels.reduce((s,p)=>s+p.estimate,0):null,
    estimatedError:complete?panels.reduce((s,p)=>s+p.error,0):null
  });
  const a=Math.min(lower,upper),b=Math.max(lower,upper);
  if(![lower,upper,b-a,tol].every(Number.isFinite)||tol<=0||!Number.isInteger(budget)||budget<15||
     budget>limits.maxEvaluations||!Array.isArray(breakpoints)||breakpoints.length>64||
     breakpoints.some(x=>!Number.isFinite(x)||x<=a||x>=b)||new Set(breakpoints).size!==breakpoints.length)
    return finish("unsupported","Invalid finite bounds, breakpoints or budget.");
  try{
    const ast=validateMathematicalAst(request.expression);
    const isVariable=(n:Node)=>n.kind==="symbol"&&n.id===variable;
    const r=ast.root;
    const reciprocal=r.kind==="divide"&&r.numerator.kind==="integer"&&r.numerator.value!=="0"&&
      (isVariable(r.denominator)||(r.denominator.kind==="power"&&isVariable(r.denominator.base)&&
        r.denominator.exponent.kind==="integer"&&Number(r.denominator.exponent.value)>0));
    if(reciprocal&&a<=0&&b>=0)return finish("divergent","The reciprocal has a pole on the interval.");
    const transform=a===0&&r.kind==="divide"&&r.numerator.kind==="integer"&&r.numerator.value==="1"&&
      r.denominator.kind==="call"&&r.denominator.name==="sqrt"&&isVariable(r.denominator.args[0]);
    // Bound the phase of a product by the sum of its affine frequencies.
    function inspect(n:Node):number{
      switch(n.kind){
        case "integer":case "rational":case "decimal":case "constant":return 0;
        case "symbol":if(isVariable(n))return 0;break;
        case "negate":return inspect(n.operand);
        case "multiply":case "add":return n.args.reduce((s,x)=>s+inspect(x),0);
        case "power":if(n.exponent.kind==="integer"&&Number(n.exponent.value)>0&&Number(n.exponent.value)<=32)
          return Number(n.exponent.value)*inspect(n.base);break;
        case "divide":if(n.denominator.kind==="integer"&&n.denominator.value!=="0")return inspect(n.numerator);break;
        case "call":{
          if(n.name==="sqrt"&&a>=0&&isVariable(n.args[0]))return 0;
          if(n.name==="exp"||n.name==="abs")return inspect(n.args[0]);
          if(n.name!=="sin"&&n.name!=="cos")break;
          const p=mathematicalPolynomialFromAst({...ast,root:n.args[0]},variable,"Q").polynomial;
          if(!p||p.terms.some(t=>t.exponent>1))break;
          const c=p.terms.find(t=>t.exponent===1)?.coefficient;
          return !c?0:Math.abs(c.kind==="integer"?Number(c.value):Number(c.numerator)/Number(c.denominator));
        }
      }
      throw Error("Outside the bounded quadrature profile.");
    }
    frequency=transform||reciprocal?0:inspect(r);
    const plan=compileMathematicalNumericExpression(ast);
    const sample=(t:number)=>{
      evaluations++;
      const x=transform?t*t:t;
      const result=plan.evaluate({[variable]:x});
      operations+=result.operations;
      if(operations>limits.maxOperations)throw RangeError("Operation budget.");
      if(result.status==="limit")throw RangeError("Sample work limit.");
      if(result.status!=="value"||typeof result.value!=="number"||!Number.isFinite(result.value))
        throw Error("Undefined sample.");
      return transform?2*t*result.value:result.value;
    };
    function panel(l:number,h:number,depth:number):Panel{
      const half=(h-l)/2,m=l+half;
      let k=0,g=0,scale=0;
      for(let j=0;j<nodes.length;j++){
        const d=half*nodes[j];
        if(!(m-d>l&&m+d<h))throw RangeError("Node resolution.");
        const left=sample(m-d),right=d?sample(m+d):0;
        k+=kronrod[j]*(left+right);g+=gauss[j]*(left+right);
        scale+=kronrod[j]*(Math.abs(left)+Math.abs(right));
      }
      const estimate=k*half,error=Math.max(Math.abs(k-g),50*Number.EPSILON*scale)*half;
      if(!Number.isFinite(estimate)||!Number.isFinite(error))throw Error("Nonfinite panel.");
      return {lower:transform?l*l:l,upper:transform?h*h:h,estimate,error,depth};
    }
    if(a===b)return finish("converged","Zero interval.",true);
    const cuts=[a,...breakpoints.slice().sort((x,y)=>x-y),b];
    for(let i=1;i<cuts.length;i++){
      const l=transform?Math.sqrt(cuts[i-1]):cuts[i-1],h=transform?Math.sqrt(cuts[i]):cuts[i];
      const count=Math.max(1,Math.ceil(frequency*(h-l)/Math.PI));
      if(!Number.isFinite(count)||evaluations+count*15>budget)return finish("unconverged","Phase or panel budget.");
      for(let j=0;j<count;j++)panels.push(panel(l+(h-l)*j/count,j+1===count?h:l+(h-l)*(j+1)/count,0));
    }
    while(true){
      const error=panels.reduce((s,p)=>s+p.error,0);
      if(!Number.isFinite(panels.reduce((s,p)=>s+p.estimate,0)))return finish("unsupported","Nonfinite sum.");
      if(error<=tol)return finish("converged",transform?"x = t² endpoint transform.":"Embedded error estimate.",true);
      const i=panels.reduce((best,p,j)=>p.error>panels[best].error?j:best,0),p=panels[i];
      if(p.depth>=limits.maxDepth||evaluations+30>budget)return finish("unconverged","Refinement budget.",true);
      const l=transform?Math.sqrt(p.lower):p.lower,h=transform?Math.sqrt(p.upper):p.upper,m=l+(h-l)/2;
      panels.splice(i,1,panel(l,m,p.depth+1),panel(m,h,p.depth+1));
    }
  }catch(error){return finish(error instanceof RangeError?"unconverged":"unsupported",String(error));}
}
