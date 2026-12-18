import { inspectDefinedness, type MathematicalDefinedness } from "./mathematicalDefinedness";
import { findExactRewrite } from "./mathematicalExactRewriteRules";
import { MATHEMATICAL_AST_LIMITS, MATHEMATICAL_FUNCTIONS, validateMathematicalAst, serializeMathematicalAst,
  type MathematicalAst, type MathematicalCallName, mathematicalCallArity, type MathematicalNode } from "./mathematicalAst";
import { assertMathematicalAssumptionScope, checkMathematicalPredicate, createMathematicalAssumptions,
  type MathematicalAssumptionContext, type MathematicalPredicate, type MathematicalRelation, type MathematicalRuleCondition } from "./mathematicalAssumptions";
import { makeExactInteger, validateExactMathematicalValue, type MathematicalExactValue } from "./mathematicalExactArithmetic";
import { MATHEMATICAL_DOMAINS, type MathematicalDomain } from "./mathematicalTypes";

/** Closed declarative patterns: no executable callbacks or backend strings. */
type Operator = "add" | "multiply" | "list" | "negate" | "divide" | "power" | "call" | "equation";
type Leaf = Extract<MathematicalNode, {kind:"integer"|"rational"|"decimal"|"constant"}>;
export type MathematicalRewritePattern =
  | Readonly<{ kind:"capture"; name:string }>
  | Readonly<{ kind:"literal"; node:Leaf }>
  | Readonly<{ kind:"operator"; operator:Operator; args:readonly MathematicalRewritePattern[]; name?:MathematicalCallName }>;
export type MathematicalRewriteGuard =
  | Readonly<{kind:"scalar";capture:string}>
  | Readonly<{kind:"domain";capture:string;domain:MathematicalDomain;role:"required-assumption"|"source-domain"}>
  | Readonly<{kind:"comparison";capture:string;relation:MathematicalRelation;value:MathematicalExactValue;role:"required-assumption"|"source-domain"}>;
export type MathematicalRewriteRule = Readonly<{
  id:string; description:string; pattern:MathematicalRewritePattern; replacement:MathematicalRewritePattern;
  guards:readonly MathematicalRewriteGuard[];
}>;
export type MathematicalRuleRegistry = Readonly<{rules:readonly MathematicalRewriteRule[]}>;
export type MathematicalRewriteBudget = Readonly<{maxSteps:number;maxWork:number;maxStoredChars:number}>;
export const MATHEMATICAL_REWRITE_LIMITS = Object.freeze({maxRules:64,maxPatternNodes:64,maxPatternDepth:16,maxGuards:16,
  maxSteps:256,maxWork:200000,maxStoredChars:2097152});
export const DEFAULT_MATHEMATICAL_REWRITE_BUDGET:MathematicalRewriteBudget = Object.freeze({maxSteps:128,maxWork:50000,maxStoredChars:1048576});
export type MathematicalRewriteStep = Readonly<{
  ruleId:string; description:string; path:readonly number[]; before:MathematicalNode; after:MathematicalNode;
  guards:readonly MathematicalRewriteGuard[]; conditions:readonly MathematicalRuleCondition[];
}>;
export type MathematicalRewriteOutcome = Readonly<{
  schemaVersion:1; status:"fixed-point"|"cycle"|"step-limit"|"work-limit"|"size-limit"|"storage-limit";
  source:MathematicalAst; expression:MathematicalAst; context:MathematicalAssumptionContext;
  definedness:MathematicalDefinedness; steps:readonly MathematicalRewriteStep[]; work:number; storedChars:number;
}>;
const bad=(message:string):never=>{throw new TypeError(message);};
const idPattern=/^[A-Za-z][A-Za-z0-9_.-]{0,63}$/;
const registries=new WeakSet<MathematicalRuleRegistry>();
const name=(v:unknown):string=>typeof v==="string"&&idPattern.exec(v)?.[0]===v?v:bad("Invalid rewrite identifier.");
function record(value:unknown,keys:readonly string[], optional:readonly string[]=[]):Record<string,unknown>{
  if(!value||typeof value!=="object"||Array.isArray(value)||
      ![Object.prototype,null].includes(Object.getPrototypeOf(value)))return bad("Expected rewrite record.");
  const own=Reflect.ownKeys(value);
  if(own.length>keys.length+optional.length||keys.some(k=>!own.includes(k)))return bad("Invalid rewrite fields.");
  const out:Record<string,unknown>=Object.create(null);
  for(const k of own){
    if(typeof k!=="string"||(!keys.includes(k)&&!optional.includes(k)))return bad("Unknown rewrite field.");
    const d=Object.getOwnPropertyDescriptor(value,k);
    if(!d||!d.enumerable||!("value" in d))return bad("Expected rewrite data field.");
    out[k]=d.value;
  }
  return out;
}
function array(value:unknown, max:number):unknown[]{
  if(!Array.isArray(value)||Object.getPrototypeOf(value)!==Array.prototype||value.length>max||
      Reflect.ownKeys(value).length!==value.length+1)return bad("Invalid rewrite array.");
  return Array.from({length:value.length},(_,i)=>{
    const d=Object.getOwnPropertyDescriptor(value,String(i));
    if(!d||!d.enumerable||!("value" in d))return bad("Expected rewrite data element.");
    return d.value;
  });
}
function readKind(value:unknown):unknown{
  if(!value||typeof value!=="object")return undefined;
  const d=Object.getOwnPropertyDescriptor(value,"kind");
  return d&&"value" in d?d.value:undefined;
}
const ops:readonly Operator[]=["add","multiply","list","negate","divide","power","call","equation"];
function arity(op:Operator,n:number):boolean{
  return op==="list"?n<=MATHEMATICAL_AST_LIMITS.maxItems:
    op==="add"||op==="multiply"?n>=2&&n<=MATHEMATICAL_AST_LIMITS.maxItems:
    op==="call"?(n===1||n===2):op==="negate"?n===1:n===2;
}
function checkedPattern(input:unknown,captures:Set<string>,replacement:boolean):MathematicalRewritePattern{
  let nodes=0;
  function visit(raw:unknown,depth:number):MathematicalRewritePattern{
    if(++nodes>MATHEMATICAL_REWRITE_LIMITS.maxPatternNodes||depth>MATHEMATICAL_REWRITE_LIMITS.maxPatternDepth)
      return bad("Rewrite pattern exceeds limits.");
    switch(readKind(raw)){
      case "capture":{
        const x=record(raw,["kind","name"]), n=name(x.name);
        if(replacement&&!captures.has(n))return bad("Unbound replacement capture.");
        captures.add(n);
        return Object.freeze({kind:"capture",name:n});
      }
      case "literal":{
        const x=record(raw,["kind","node"]);
        const node=validateMathematicalAst({schemaVersion:1,symbols:[],root:x.node}).root;
        if(node.kind!=="integer"&&node.kind!=="rational"&&node.kind!=="decimal"&&node.kind!=="constant")
          return bad("Exact pattern leaves must be numeric literals or constants.");
        return Object.freeze({kind:"literal",node});
      }
      case "operator":{
        const x=record(raw,["kind","operator","args"],["name"]);
        if(!ops.some(o=>o===x.operator))return bad("Unknown rewrite operator.");
        const operator=x.operator as Operator;
        const args=array(x.args,MATHEMATICAL_REWRITE_LIMITS.maxPatternNodes);
        if(!arity(operator,args.length)||operator==="call"&&typeof x.name==="string"&&args.length!==mathematicalCallArity(x.name))return bad("Invalid rewrite pattern arity.");
        if(operator==="call"?!MATHEMATICAL_FUNCTIONS.some(f=>f===x.name):Object.prototype.hasOwnProperty.call(x,"name"))
          return bad("Invalid rewrite function name.");
        return Object.freeze({kind:"operator",operator,args:Object.freeze(args.map(a=>visit(a,depth+1))),
          ...(operator==="call"?{name:x.name as MathematicalCallName}:{})});
      }
      default:return bad("Unknown rewrite pattern.");
    }
  }
  return visit(input,1);
}
function checkedGuard(raw:unknown,captures:Set<string>):MathematicalRewriteGuard{
  const kind=readKind(raw);
  if(kind!=="scalar"&&kind!=="domain"&&kind!=="comparison")return bad("Unknown rewrite guard.");
  const x=record(raw,kind==="scalar"?["kind","capture"]:kind==="domain"?["kind","capture","domain","role"]:["kind","capture","relation","value","role"]);
  const capture=name(x.capture);
  if(!captures.has(capture))return bad("Unbound guard capture.");
  if(kind==="scalar")return Object.freeze({kind,capture});
  const role=x.role;
  if(role!=="required-assumption"&&role!=="source-domain")return bad("Invalid guard role.");
  if(kind==="domain"){
    if(!MATHEMATICAL_DOMAINS.some(d=>d===x.domain))return bad("Invalid rewrite domain.");
    return Object.freeze({kind,capture,role,domain:x.domain as MathematicalDomain});
  }
  if(!["eq","neq","lt","le","gt","ge"].includes(x.relation as string))return bad("Invalid rewrite comparison.");
  return Object.freeze({kind,capture,role,relation:x.relation as MathematicalRelation,value:validateExactMathematicalValue(x.value)});
}
/** Registration validates syntax, bindings and budgets, not the mathematical truth of custom rules.
 * Only reviewed, trusted rules should be registered by application code. */
export function createMathematicalRuleRegistry(input:unknown):MathematicalRuleRegistry{
  const ids=new Set<string>();
  const rules=array(input,MATHEMATICAL_REWRITE_LIMITS.maxRules).map(raw=>{
    const x=record(raw,["id","description","pattern","replacement","guards"]), id=name(x.id);
    if(ids.has(id))return bad("Duplicate rewrite rule ID.");
    ids.add(id);
    if(typeof x.description!=="string"||!x.description.trim()||x.description.length>256)return bad("Invalid rewrite description.");
    const captures=new Set<string>();
    const pattern=checkedPattern(x.pattern,captures,false),replacement=checkedPattern(x.replacement,captures,true);
    const guards=array(x.guards,MATHEMATICAL_REWRITE_LIMITS.maxGuards).map(g=>checkedGuard(g,captures));
    return Object.freeze({id,description:x.description,pattern,replacement,guards:Object.freeze(guards)});
  });
  const result=Object.freeze({rules:Object.freeze(rules)});
  registries.add(result);return result;
}
const C=(name:string):MathematicalRewritePattern=>({kind:"capture",name});
const I=(value:string):MathematicalRewritePattern=>({kind:"literal",node:makeExactInteger(value)});
const O=(operator:Operator,args:readonly MathematicalRewritePattern[],name?:MathematicalCallName):MathematicalRewritePattern=>
  ({kind:"operator",operator,args,...(name?{name}:{})});
const x=C("x"), zero=I("0"), one=I("1"), two=I("2");
const scalar:MathematicalRewriteGuard={kind:"scalar",capture:"x"};
const membership=(domain:MathematicalDomain):MathematicalRewriteGuard=>({kind:"domain",capture:"x",domain,role:"required-assumption"});
const compare=(relation:MathematicalRelation,value:string,role:"required-assumption"|"source-domain"):MathematicalRewriteGuard=>
  ({kind:"comparison",capture:"x",relation,value:makeExactInteger(value),role});
const rule=(id:string,description:string,pattern:MathematicalRewritePattern,replacement:MathematicalRewritePattern,
  guards:readonly MathematicalRewriteGuard[]):MathematicalRewriteRule=>({id,description,pattern,replacement,guards});
const square=O("power",[x,two]);
export const NATIVE_MATHEMATICAL_RULES=createMathematicalRuleRegistry([
  rule("add-zero-right","Remove exact additive identity.",O("add",[x,zero]),x,[scalar]),
  rule("add-zero-left","Remove exact additive identity.",O("add",[zero,x]),x,[scalar]),
  rule("multiply-one-right","Remove exact multiplicative identity.",O("multiply",[x,one]),x,[scalar]),
  rule("multiply-one-left","Remove exact multiplicative identity.",O("multiply",[one,x]),x,[scalar]),
  rule("divide-one","Divide by exact one.",O("divide",[x,one]),x,[scalar]),
  rule("power-one","Raise scalar to exact power one.",O("power",[x,one]),x,[scalar]),
  rule("double-negation","Remove two scalar negations.",O("negate",[O("negate",[x])]),x,[scalar]),
  rule("self-division","Cancel only a proven nonzero scalar symbol.",O("divide",[x,x]),one,[membership("complex"),compare("neq","0","source-domain")]),
  rule("zero-exponent","Use zero exponent only for a proven nonzero scalar symbol.",O("power",[x,zero]),one,[membership("complex"),compare("neq","0","source-domain")]),
  rule("real-square-root","Square root of a real square is absolute value.",O("call",[square],"sqrt"),O("call",[x],"abs"),[membership("real")]),
  rule("nonnegative-absolute","Absolute value of a proven nonnegative real symbol.",O("call",[x],"abs"),x,[membership("real"),compare("ge","0","required-assumption")]),
  ...[I("-1"),O("negate",[one])].flatMap((a,i)=>[I("-1"),O("negate",[one])].map((b,j)=>
    rule("difference-of-squares-"+i+j,"Cancel difference of squares only away from the original excluded point.",
      O("divide",[O("add",[square,a]),O("add",[x,b])]),O("add",[x,one]),[membership("complex"),compare("neq","1","source-domain")])))
]);

function children(n:MathematicalNode):readonly MathematicalNode[]{
  switch(n.kind){
    case "add":case "multiply":case "list":case "call":return n.args;
    case "negate":return [n.operand];case "divide":return [n.numerator,n.denominator];
    case "power":return [n.base,n.exponent];case "equation":return [n.left,n.right];default:return [];
  }
}
function construct(operator:Operator,args:readonly MathematicalNode[],name?:MathematicalCallName):MathematicalNode{
  switch(operator){
    case "add":case "multiply":case "list":return {kind:operator,args};
    case "negate":return {kind:operator,operand:args[0]};
    case "divide":return {kind:operator,numerator:args[0],denominator:args[1]};
    case "power":return {kind:operator,base:args[0],exponent:args[1]};
    case "equation":return {kind:operator,left:args[0],right:args[1]};
    case "call":return {kind:operator,name:name!,args:args.length===2?[args[0],args[1]]:[args[0]]};
  }
}
const replaceAt=(node:MathematicalNode,path:readonly number[],replacement:MathematicalNode,depth=0):MathematicalNode=>
  depth===path.length?replacement:construct(node.kind as Operator,children(node).map((child,i)=>i===path[depth]?replaceAt(child,path,replacement,depth+1):child),node.kind==="call"?node.name:undefined);
const at=(node:MathematicalNode,path:readonly number[]):MathematicalNode=>path.reduce((n,i)=>children(n)[i],node);
const key=(node:MathematicalNode)=>JSON.stringify(node);
/** Structural normal form retains every node, argument order and exactness; no algebraic rules. */
export function mathematicalStructuralNormalForm(input:unknown):string{return serializeMathematicalAst(input);}
class WorkLimit extends Error{}
type Match={rule:Pick<MathematicalRewriteRule,"id"|"description"|"guards">;path:readonly number[];before:MathematicalNode;replacement:MathematicalNode;conditions:readonly MathematicalRuleCondition[]};
function checkedBudget(input:Partial<MathematicalRewriteBudget>):MathematicalRewriteBudget{
  const data=record(input,[],["maxSteps","maxWork","maxStoredChars"]);
  const limit=(k:keyof MathematicalRewriteBudget):number=>{
    const value=Object.prototype.hasOwnProperty.call(data,k)?data[k]:DEFAULT_MATHEMATICAL_REWRITE_BUDGET[k];
    if(typeof value!=="number"||!Number.isSafeInteger(value)||value<1||value>MATHEMATICAL_REWRITE_LIMITS[k])
      return bad("Invalid rewrite budget: "+k);
    return value;
  };
  return Object.freeze({maxSteps:limit("maxSteps"),maxWork:limit("maxWork"),maxStoredChars:limit("maxStoredChars")});
}
/** Left-to-right postorder, first matching/proven rule wins, restart after every accepted step.
 * Every candidate is validated as a complete AST before publication; no unknown condition is treated as proven. */
export function rewriteMathematicalExpression(input:unknown,options:Readonly<{
  context?:MathematicalAssumptionContext;registry?:MathematicalRuleRegistry;budget?:Partial<MathematicalRewriteBudget>;exactRules?:boolean
}>={}):MathematicalRewriteOutcome{
  const source=validateMathematicalAst(input), context=options.context??createMathematicalAssumptions(source);
  assertMathematicalAssumptionScope(source,context);
  const registry=options.registry??NATIVE_MATHEMATICAL_RULES;
  if(!registries.has(registry))return bad("Use createMathematicalRuleRegistry.");
  const budget=checkedBudget(options.budget??{});
  const steps:MathematicalRewriteStep[]=[];
  let expression=source,work=0,storedChars=0;
  const seen=new Set<string>();
  const finish=(status:MathematicalRewriteOutcome["status"]):MathematicalRewriteOutcome=>
    Object.freeze({schemaVersion:1,status,source,expression,context,definedness:inspectDefinedness(source,context),steps:Object.freeze(steps),work,storedChars});
  const tick=(n=1)=>{if(work+n>budget.maxWork)throw new WorkLimit();work+=n;};
  const equal=(a:MathematicalNode,b:MathematicalNode)=>{const aKey=key(a),bKey=key(b);tick(1+Math.ceil((aKey.length+bKey.length)/64));return aKey===bKey;};
  function match(p:MathematicalRewritePattern,n:MathematicalNode,bindings:Map<string,MathematicalNode>):boolean{
    tick();
    if(p.kind==="capture"){
      const old=bindings.get(p.name);if(old)return equal(old,n);
      bindings.set(p.name,n);return true;
    }
    if(p.kind==="literal")return n.kind===p.node.kind&&equal(p.node,n);
    if(n.kind!==p.operator||(n.kind==="call"&&n.name!==p.name))return false;
    const cs=children(n);
    return cs.length===p.args.length&&p.args.every((arg,i)=>match(arg,cs[i],bindings));
  }
  function instantiate(p:MathematicalRewritePattern,b:Map<string,MathematicalNode>):MathematicalNode{
    tick();
    if(p.kind==="capture")return b.get(p.name)!;
    if(p.kind==="literal")return p.node;
    return construct(p.operator,p.args.map(arg=>instantiate(arg,b)),p.name);
  }
  function guardConditions(rule:MathematicalRewriteRule,b:Map<string,MathematicalNode>):readonly MathematicalRuleCondition[]|null{
    const conditions:MathematicalRuleCondition[]=[];
    const require=(predicate:MathematicalPredicate,role:MathematicalRuleCondition["role"]):boolean=>{
      tick();const truth=checkMathematicalPredicate(context,predicate);
      if(truth!=="true")return false;
      conditions.push({predicate,role,truth});return true;
    };
    // This checks scalar shape, not definedness. Neutral rules must preserve undefinedness.
    function scalarShape(n:MathematicalNode):boolean{
      tick();
      if(n.kind==="list"||n.kind==="equation")return false;
      if(n.kind==="symbol")return require({kind:"domain",symbolId:n.id,domain:"complex"},"required-assumption");
      return children(n).every(scalarShape);
    }
    for(const g of rule.guards){
      tick();const n=b.get(g.capture)!;
      if(g.kind==="scalar"){if(!scalarShape(n))return null;continue;}
      if(n.kind!=="symbol")return null;
      const p:MathematicalPredicate=g.kind==="domain"?{kind:"domain",symbolId:n.id,domain:g.domain}:
        {kind:"comparison",symbolId:n.id,relation:g.relation,value:g.value};
      if(!require(p,g.role))return null;
    }
    return Object.freeze(conditions.map(c=>Object.freeze({...c,predicate:Object.freeze(c.predicate)})));
  }
  function find(n:MathematicalNode,path:readonly number[]):Match|null{
    tick();
    const cs=children(n);
    for(let i=0;i<cs.length;i++){const found=find(cs[i],[...path,i]);if(found)return found;}
    for(const rule of registry.rules){
      tick();const b=new Map<string,MathematicalNode>();
      if(!match(rule.pattern,n,b))continue;
      const conditions=guardConditions(rule,b);if(!conditions)continue;
      const replacement=instantiate(rule.replacement,b);
      if(equal(n,replacement))continue;
      return {rule,path,before:n,replacement,conditions};
    }
    if(options.exactRules===true){
      const candidate=findExactRewrite(n,context,tick);
      if(candidate&&!equal(n,candidate.replacement))
        return {rule:{id:candidate.id,description:candidate.description,guards:Object.freeze([])},
          path,before:n,replacement:candidate.replacement,conditions:candidate.conditions};
    }
    return null;
  }
  const initial=mathematicalStructuralNormalForm(source);
  if(initial.length>budget.maxStoredChars)return finish("storage-limit");
  seen.add(initial);storedChars=initial.length;
  try{
    while(true){
      const chosen=find(expression.root,[]);
      if(!chosen)return finish("fixed-point");
      if(steps.length>=budget.maxSteps)return finish("step-limit");
      tick(1+chosen.path.length);
      let candidate:MathematicalAst;
      try{candidate=validateMathematicalAst({...expression,root:replaceAt(expression.root,chosen.path,chosen.replacement)});}
      catch{return finish("size-limit");}
      const canonical=mathematicalStructuralNormalForm(candidate);
      const step=Object.freeze({ruleId:chosen.rule.id,description:chosen.rule.description,path:Object.freeze([...chosen.path]),
        before:chosen.before,after:at(candidate.root,chosen.path),guards:chosen.rule.guards,conditions:chosen.conditions});
      const repeat=seen.has(canonical),cost=JSON.stringify(step).length+(repeat?0:canonical.length);
      if(storedChars+cost>budget.maxStoredChars)return finish("storage-limit");
      // Charge whole-state validation/encoding proportionally to bounded serialized length.
      tick(1+Math.ceil(canonical.length/64));
      expression=candidate;steps.push(step);storedChars+=cost;
      if(repeat)return finish("cycle");
      seen.add(canonical);
    }
  }catch(e){if(e instanceof WorkLimit)return finish("work-limit");throw e;}
}
