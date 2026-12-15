import { MATHEMATICAL_AST_LIMITS, type MathematicalNode } from "./mathematicalAst";
import { checkMathematicalPredicate, type MathematicalAssumptionContext, type MathematicalPredicate,
  type MathematicalRuleCondition } from "./mathematicalAssumptions";
import { addExact, multiplyExact, divideExact, negateExact, powerExact, compareExact, makeExactInteger,
  MathematicalArithmeticError, type MathematicalExactValue } from "./mathematicalExactArithmetic";

/** Internal, reviewed B02 rule implementations. No callbacks from serialized/user rules. */
export type ExactRewriteCandidate=Readonly<{
  id:string; description:string; replacement:MathematicalNode; conditions:readonly MathematicalRuleCondition[];
}>;
const zero=makeExactInteger("0"),one=makeExactInteger("1");
const exact=(n:MathematicalNode):n is MathematicalExactValue=>n.kind==="integer"||n.kind==="rational";
function normal(v:MathematicalExactValue):MathematicalExactValue {
  return v.kind==="rational"&&v.denominator==="1"?makeExactInteger(v.numerator):v;
}
const isZero=(v:MathematicalExactValue)=>compareExact(v,zero)===0;
const isOne=(v:MathematicalExactValue)=>compareExact(v,one)===0;
function kids(n:MathematicalNode):readonly MathematicalNode[]{
  switch(n.kind){
    case "add":case "multiply":case "list":case "call":return n.args;
    case "negate":return [n.operand];case "divide":return [n.numerator,n.denominator];
    case "power":return [n.base,n.exponent];case "equation":return [n.left,n.right];default:return [];
  }
}
type Term={coefficient:MathematicalExactValue;symbol:Extract<MathematicalNode,{kind:"symbol"}>};
function term(n:MathematicalNode,tick:()=>void):Term|null{
  tick();
  if(n.kind==="symbol")return {coefficient:one,symbol:n};
  if(n.kind==="negate"){const t=term(n.operand,tick);return t?{coefficient:negateExact(t.coefficient),symbol:t.symbol}:null;}
  if(n.kind==="multiply"&&n.args.length===2){
    const [a,b]=n.args;
    if(exact(a)&&b.kind==="symbol")return {coefficient:a,symbol:b};
    if(exact(b)&&a.kind==="symbol")return {coefficient:b,symbol:a};
  }
  return null;
}
function makeTerm(value:MathematicalExactValue,symbol:Term["symbol"]):MathematicalNode{
  const c=normal(value);
  return isZero(c)?zero:isOne(c)?symbol:{kind:"multiply",args:[c,symbol]};
}
function combine(kind:"add"|"multiply",args:readonly MathematicalNode[]):MathematicalNode{
  return args.length===0?(kind==="add"?zero:one):args.length===1?args[0]:{kind,args};
}
function trigSquare(n:MathematicalNode):{name:"sin"|"cos";arg:MathematicalNode}|null{
  if(n.kind!=="power"||n.exponent.kind!=="integer"||n.exponent.value!=="2"||n.base.kind!=="call"||
      (n.base.name!=="sin"&&n.base.name!=="cos"))return null;
  return {name:n.base.name,arg:n.base.args[0]};
}
export function findExactRewrite(n:MathematicalNode,context:MathematicalAssumptionContext,tick:(amount?:number)=>void):ExactRewriteCandidate|null{
  tick();
  const conditions:MathematicalRuleCondition[]=[];
  function require(predicate:MathematicalPredicate,role:MathematicalRuleCondition["role"]):boolean{
    tick();
    if(checkMathematicalPredicate(context,predicate)!=="true")return false;
    conditions.push(Object.freeze({predicate:Object.freeze(predicate),role,truth:"true"}));
    return true;
  }
  const member=(id:string,domain:"complex"|"real"="complex")=>require({kind:"domain",symbolId:id,domain},"required-assumption");
  // Only exact symbolic scalar structure, never approximate leaves or unknown value shapes.
  // This is shape evidence, not proof of definedness; transformations must preserve every partial operation.
  function scalar(n:MathematicalNode):boolean{
    tick();if(n.kind==="decimal"||n.kind==="list"||n.kind==="equation")return false;
    if(n.kind==="symbol")return member(n.id);
    return kids(n).every(scalar);
  }
  const out=(id:string,description:string,replacement:MathematicalNode):ExactRewriteCandidate=>
    ({id,description,replacement,conditions:Object.freeze([...conditions])});
  function arithmetic(operation:()=>MathematicalExactValue,...args:MathematicalExactValue[]):MathematicalExactValue{
    tick(1+Math.ceil(args.reduce((s,a)=>s+JSON.stringify(a).length,0)/16));
    return normal(operation());
  }
  try{
    if(n.kind==="rational"&&n.denominator==="1")return out("exact-integral-rational","Normalize integral rational to exact integer.",normal(n));
    if(n.kind==="negate"&&exact(n.operand))return out("exact-negation","Fold exact negation.",arithmetic(()=>negateExact(n.operand),n.operand));
    if(n.kind==="divide"&&exact(n.numerator)&&exact(n.denominator))
      return out("exact-division","Reduce exact rational division.",arithmetic(()=>divideExact(n.numerator,n.denominator),n.numerator,n.denominator));
    if(n.kind==="power"&&exact(n.base)&&n.exponent.kind==="integer")
      return out("exact-power","Fold exact integer-exponent power.",arithmetic(()=>powerExact(n.base,n.exponent),n.base,n.exponent));
    if(n.kind==="call"&&n.name==="abs"&&exact(n.args[0])){
      const a=n.args[0];
      return out("exact-absolute","Fold exact absolute value.",compareExact(a,zero)<0?arithmetic(()=>negateExact(a),a):a);
    }
    if(n.kind==="add"||n.kind==="multiply"){
      const kind=n.kind;
      if(n.args.every(exact)){
        let v:MathematicalExactValue=kind==="add"?zero:one;
        for(const a of n.args)v=arithmetic(()=>kind==="add"?addExact(v,a):multiplyExact(v,a),v,a);
        return out("exact-"+kind,"Fold exact "+kind+" operands.",v);
      }
      // Flatten first, preserving argument order. No commutative sorting or distribution.
      if(n.args.some(a=>a.kind===kind)){
        const args=n.args.flatMap(a=>a.kind===kind?a.args:[a]);
        if(args.length<=MATHEMATICAL_AST_LIMITS.maxItems&&scalar(n))
          return out("flatten-"+kind,"Flatten associative scalar "+kind+".",combine(kind,args));
        conditions.length=0;
      }
      // Combine exact constants in a scalar expression without annihilating potentially undefined factors.
      const indices=n.args.flatMap((a,i)=>exact(a)?[i]:[]);
      if(indices.length>=2&&scalar(n)){
        let v:MathematicalExactValue=kind==="add"?zero:one;
        for(const i of indices){const a=n.args[i] as MathematicalExactValue;v=arithmetic(()=>kind==="add"?addExact(v,a):multiplyExact(v,a),v,a);}
        const args=n.args.flatMap((a,i)=>i===indices[0]?[v]:indices.includes(i)?[]:[a]);
        // Keep 0 as a multiplicative factor: 0 * undefined is still undefined.
        return out("combine-exact-"+kind,"Combine exact scalar operands.",combine(kind,args));
      }
      conditions.length=0;
      if(kind==="add"){
        // Identity is restricted to plain real symbols or exact literals, not partial arguments such as 1/0.
        for(let i=0;i<n.args.length;i++){
          tick();const a=trigSquare(n.args[i]);if(!a)continue;
          for(let j=i+1;j<n.args.length;j++){
            tick();const b=trigSquare(n.args[j]);
            if(!b||a.name===b.name||JSON.stringify(a.arg)!==JSON.stringify(b.arg))continue;
            if(!(exact(a.arg)||(a.arg.kind==="symbol"&&member(a.arg.id,"real")))){conditions.length=0;continue;}
            if(!scalar(n)){conditions.length=0;continue;}
            return out("pythagorean-trig","Apply sin²(t)+cos²(t)=1 for a defined real argument.",
              combine("add",n.args.flatMap((v,k)=>k===i?[one]:k===j?[]:[v])));
          }
        }
        conditions.length=0;
        // Only combine terms with a plain symbol and exact coefficient. This permits cancellation
        // to zero without discarding any possibly undefined compound expression.
        for(let i=0;i<n.args.length;i++){
          tick();const a=term(n.args[i],tick);if(!a)continue;
          const same=n.args.flatMap((v,j)=>{tick();const t=term(v,tick);return t?.symbol.id===a.symbol.id?[j]:[];});
          if(same.length<2)continue;
          if(!scalar(n)){conditions.length=0;continue;}
          let c:MathematicalExactValue=zero;
          for(const j of same){const t=term(n.args[j],tick)!;c=arithmetic(()=>addExact(c,t.coefficient),c,t.coefficient);}
          return out("collect-like-symbol-terms","Collect exact coefficients of the same scalar symbol.",
            combine("add",n.args.flatMap((v,j)=>j===i?[makeTerm(c,a.symbol)]:same.includes(j)?[]:[v])));
        }
      }
      // Exact neutral elements of n-ary operations. Never remove an annihilating zero.
      conditions.length=0;
      if(n.args.length>2&&n.args.some(a=>exact(a)&&(kind==="add"?isZero(a):isOne(a)))&&scalar(n)){
        return out("remove-nary-identity","Remove exact neutral scalar operands.",
          combine(kind,n.args.filter(a=>!(exact(a)&&(kind==="add"?isZero(a):isOne(a))))));
      }
    }
    if(n.kind==="divide"){
      const a=term(n.numerator,tick),b=term(n.denominator,tick);
      if(a&&b&&a.symbol.id===b.symbol.id&&!isZero(b.coefficient)&&member(a.symbol.id)&&
          require({kind:"comparison",symbolId:a.symbol.id,relation:"neq",value:zero},"source-domain"))
        return out("cancel-like-symbol-fraction","Cancel a proven nonzero common scalar symbol.",
          arithmetic(()=>divideExact(a.coefficient,b.coefficient),a.coefficient,b.coefficient));
      conditions.length=0;
      if(a&&exact(n.denominator)&&!isZero(n.denominator)&&member(a.symbol.id)){
        const c=arithmetic(()=>divideExact(a.coefficient,n.denominator as MathematicalExactValue),a.coefficient,n.denominator);
        return out("normalize-symbol-coefficient","Normalize exact coefficient divided by a nonzero exact literal.",makeTerm(c,a.symbol));
      }
    }
    return null;
  }catch(e){
    // A04 rejects undefined arithmetic and oversized exact values. Keep the original operation
    // unresolved instead of manufacturing a number, Infinity, NaN or approximate fallback.
    if(e instanceof MathematicalArithmeticError)return null;
    throw e;
  }
}
