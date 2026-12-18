import { MATHEMATICAL_AST_LIMITS, validateMathematicalAst, serializeMathematicalAst,
  type MathematicalAst, type MathematicalNode, type MathematicalSymbol } from "./mathematicalAst";
import { inspectDefinedness, type MathematicalDefinedness } from "./mathematicalDefinedness";
import { createMathematicalAssumptions, rewriteMathematicalWithAssumptions, type MathematicalAssumptionContext, type MathematicalRewriteResult } from "./mathematicalAssumptions";
import { rewriteMathematicalExpression, type MathematicalRewriteOutcome, type MathematicalRewriteBudget } from "./mathematicalRewriting";

/** Local core capabilities, not broker/adapter registration or backend dispatch. */
export const NATIVE_MATHEMATICAL_SYMBOLIC_CAPABILITIES=Object.freeze({
  simplify:"bounded-exact-v1",substitute:"simultaneous-free-symbol-v1",differentiate:"bounded-real-derivative-v1",polynomial:"bounded-univariate-ZQ-v1",factor:"bounded-rational-factor-v1",solve:"bounded-polynomial-equation-v1",integrate:"bounded-polynomial-antiderivative-v1",linearAlgebra:"bounded-exact-rational-linear-algebra-v1",derivation:"bounded-native-replay-v1",
} as const);
export type MathematicalSimplificationOutcome=MathematicalRewriteOutcome & Readonly<{
  /** A05 root-only preview, never an executed result. Unknown conditions stay unresolved. */
  conditionalCandidate?:MathematicalRewriteResult & Readonly<{status:"conditional"}>;
}>;
export function simplifyMathematicalExpression(input:unknown,options:Readonly<{
  context?:MathematicalAssumptionContext;budget?:Partial<MathematicalRewriteBudget>
}>={}):MathematicalSimplificationOutcome{
  const result=rewriteMathematicalExpression(input,{context:options.context,budget:options.budget,exactRules:true});
  // The actual result retains the original context and every proved restriction in its history.
  // An unknown source-domain requirement may be displayed as a separate A05 candidate only.
  if(result.status==="fixed-point"){
    const candidate=rewriteMathematicalWithAssumptions(result.expression,result.context);
    if(candidate.status==="conditional")return Object.freeze({...result,conditionalCandidate:Object.freeze({...candidate,status:"conditional" as const})});
  }
  return result;
}

export type MathematicalSubstitutionBinding=Readonly<{symbolId:string;expression:MathematicalAst}>;
export type MathematicalSubstitutionResult=Readonly<{
  schemaVersion:1;source:MathematicalAst;expression:MathematicalAst;
  bindings:readonly MathematicalSubstitutionBinding[];
  replacedOccurrences:number; definedness:MathematicalDefinedness;
}>;
const bad=(message:string):never=>{throw new TypeError(message);};
function record(value:unknown):Record<string,unknown>{
  if(!value||typeof value!=="object"||Array.isArray(value)||
      ![Object.prototype,null].includes(Object.getPrototypeOf(value)))return bad("Expected substitution binding.");
  const keys=Reflect.ownKeys(value);
  if(keys.length!==2||!keys.includes("symbolId")||!keys.includes("expression"))return bad("Invalid substitution binding fields.");
  const out:Record<string,unknown>=Object.create(null);
  for(const k of ["symbolId","expression"]){
    const d=Object.getOwnPropertyDescriptor(value,k);
    if(!d||!d.enumerable||!("value" in d))return bad("Expected substitution data field.");
    out[k]=d.value;
  }
  return out;
}
/** V1 AST has only free symbols, no binders. Simultaneous one-pass substitution by stable ID.
 * Conflicting declarations are rejected rather than silently treating equal names as equal IDs.
 * Accepts source ASTs, not simplification results: never discard prior rewrite conditions by substituting
 * only the replacement AST. Re-simplify the original source after substitution under a fresh context. */
export function substituteMathematicalExpression(input:unknown,bindingsInput:unknown):MathematicalSubstitutionResult{
  const source=validateMathematicalAst(input);
  if(!Array.isArray(bindingsInput)||Object.getPrototypeOf(bindingsInput)!==Array.prototype||
      bindingsInput.length>MATHEMATICAL_AST_LIMITS.maxSymbols||Reflect.ownKeys(bindingsInput).length!==bindingsInput.length+1)
    return bad("Invalid substitution bindings array.");
  const sourceIds=new Set(source.symbols.map(s=>s.id)),byId=new Map<string,MathematicalSymbol>(),
    byName=new Map<string,MathematicalSymbol>(),values=new Map<string,MathematicalAst>();
  function declare(s:MathematicalSymbol){
    const old=byId.get(s.id),named=byName.get(s.name);
    if((old&&old.name!==s.name)||(named&&named.id!==s.id))return bad("Conflicting free symbol declaration: "+s.name);
    byId.set(s.id,s);byName.set(s.name,s);
    if(byId.size>MATHEMATICAL_AST_LIMITS.maxSymbols)return bad("Substitution symbol budget exceeded.");
  }
  source.symbols.forEach(declare);
  let inputChars=0;
  const bindings:MathematicalSubstitutionBinding[]=[];
  for(let i=0;i<bindingsInput.length;i++){
    const d=Object.getOwnPropertyDescriptor(bindingsInput,String(i));
    if(!d||!d.enumerable||!("value" in d))return bad("Expected substitution array data element.");
    const b=record(d.value);
    const id=b.symbolId;
    if(typeof id!=="string"||!sourceIds.has(id)||values.has(id))return bad("Unknown or duplicate substitution symbol.");
    const expression=validateMathematicalAst(b.expression);
    inputChars+=serializeMathematicalAst(expression).length;
    if(inputChars>MATHEMATICAL_AST_LIMITS.maxJsonLength)return bad("Substitution input budget exceeded.");
    expression.symbols.forEach(declare);
    values.set(id,expression);bindings.push(Object.freeze({symbolId:id,expression}));
  }
  // Sorting makes provenance independent of binding-list order; replacements themselves are not visited again.
  bindings.sort((a,b)=>a.symbolId<b.symbolId?-1:a.symbolId>b.symbolId?1:0);
  let replacedOccurrences=0;
  function replace(n:MathematicalNode):MathematicalNode{
    switch(n.kind){
      case "symbol":{const value=values.get(n.id);if(!value)return n;replacedOccurrences++;return value.root;}
      case "add":case "multiply":case "list":return {...n,args:n.args.map(replace)};
      case "negate":return {...n,operand:replace(n.operand)};
      case "divide":return {...n,numerator:replace(n.numerator),denominator:replace(n.denominator)};
      case "power":return {...n,base:replace(n.base),exponent:replace(n.exponent)};
      case "equation":return {...n,left:replace(n.left),right:replace(n.right)};
      case "call":return {...n,args:n.args.length===2?[replace(n.args[0]),replace(n.args[1])]:[replace(n.args[0])]};
      default:return n;
    }
  }
  // Full validation expands shared occurrences under A02's node/depth/JSON caps; no partially
  // substituted value escapes if the resulting tree is too large.
  const expression=validateMathematicalAst({schemaVersion:1,symbols:[...byId.values()],root:replace(source.root)});
  return Object.freeze({schemaVersion:1,source,expression,bindings:Object.freeze(bindings),replacedOccurrences,
    definedness:inspectDefinedness(expression,createMathematicalAssumptions(expression))});
}

/** Convenience composition; context, if supplied, must match the substituted symbol table. */
export function substituteAndSimplifyMathematicalExpression(input:unknown,bindings:unknown,options:Readonly<{
  context?:MathematicalAssumptionContext;budget?:Partial<MathematicalRewriteBudget>
}>={}):Readonly<{substitution:MathematicalSubstitutionResult;simplification:MathematicalSimplificationOutcome}>{
  const substitution=substituteMathematicalExpression(input,bindings);
  return Object.freeze({substitution,simplification:simplifyMathematicalExpression(substitution.expression,options)});
}

/** Re-evaluate the original restrictions, even when the displayed AST is a constant.
 * No old assumption about a replaced symbol is inherited by a new expression. */
export function substituteMathematicalSimplification(previous: MathematicalSimplificationOutcome, bindings: unknown,
    options: Parameters<typeof substituteAndSimplifyMathematicalExpression>[2] = {}) {
  const result = substituteAndSimplifyMathematicalExpression(previous.source,bindings,options);
  const {simplification} = result;
  return Object.freeze({...result, value: simplification.status === "fixed-point" &&
    simplification.definedness.status === "defined" ? simplification.expression : null});
}
