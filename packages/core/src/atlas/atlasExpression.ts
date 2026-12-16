import {isNativeBinarySpecialFunction} from "../nativeSpecialFunctionsBinary";
import { evaluateGraph2DExpression, parseGraph2DExpression, type Graph2DExpressionNode } from "../graph2dExpression";
import { prepareMathExpressionWithPortableAst } from "../mathematicalLegacyBridge";
export type AtlasExpressionProfile = "graph" | "surface";
const id = /^[A-Za-z][A-Za-z0-9_]{0,30}$/;
const token = /\s+|(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?|[A-Za-z][A-Za-z0-9_]*|\*\*|[+\-*/(),]/gy;
const numberText = (n: number): string => {
  if (!Number.isFinite(n)) throw new TypeError("Nonfinite atlas parameter.");
  // The legacy Real parser does not accept exponent notation.
  if (!String(n).includes("e")) return String(n);
  const [mantissa,exponent]=String(n).split("e");
  return `(${mantissa}*10^(${Number(exponent)}))`;
};
/** Restricted infix -> existing native AST. No general evaluation or code generation from names.
 * Parameter binding follows parsed symbols, avoiding e/uppercase-name collisions and negative-power precedence.
 */
export function bindAtlasExpression(input:string,parameters:Readonly<Record<string,number>>,variables:readonly string[],
  profile:AtlasExpressionProfile="graph",rename:Readonly<Record<string,string>>={}):string {
  if(typeof input!=="string"||input.length>2048||!input.trim()) throw new TypeError("Invalid atlas expression length.");
  const keys=Object.keys(parameters);
  if(keys.length+variables.length>17||keys.some(k=>!id.test(k)||!Number.isFinite(parameters[k])))throw new TypeError("Invalid atlas parameters.");
  const mapped=Object.fromEntries(keys.map((k,i)=>[k,`atlas_p_${i}`]));
  const bound=Object.fromEntries(keys.map(k=>[mapped[k]!,parameters[k]!]));
  // The only multi-argument operation in the base catalogue is Mod(n,2), rewritten
  // as a symbolic integer remainder before parsing. No arbitrary function is accepted.
  const source=input.replace(/\bMod\(n,\s*2\)/g,"(n-2*floor(n/2))");
  let offset=0,normalized="";
  while(offset<source.length){
    token.lastIndex=offset;const match=token.exec(source);
    if(!match)throw new TypeError("Unsupported atlas expression token.");
    const word=match[0];offset=token.lastIndex;
    if(/^\s+$/.test(word))continue;
    normalized+=" "+(word==="**"?"^":word==="log"?"ln":Object.hasOwn(mapped,word)?mapped[word]:word);
  }
  const parsed=parseGraph2DExpression(normalized,[...variables,...Object.values(mapped)]);
  if(!parsed.ok)throw new TypeError(parsed.diagnostics[0]?.message??"Atlas AST parse failed.");
  const serialize=(n:Graph2DExpressionNode):string=>{
    switch(n.kind){
      case "number":return `(${numberText(n.value)})`;
      case "symbol":
        if(Object.hasOwn(bound,n.name))return `(${numberText(bound[n.name]!)})`;
        return Object.hasOwn(rename,n.name)?rename[n.name]!:n.name;
      case "unary":return `(${n.operator}${serialize(n.operand)})`;
      case "binary":return `(${serialize(n.left)}${n.operator}${serialize(n.right)})`;
      case "call":return `${profile==="surface"&&n.functionName==="ln"?"log":n.functionName}(${serialize(n.argument)}${n.secondArgument?","+serialize(n.secondArgument):""})`;
    }
  };
  const formatted=serialize(parsed.ast.root),scope=variables.map(k=>rename[k]??k);
  // Both actual host dialects are checked; a portable inspection alone does not grant runtime support.
  if(profile==="graph"){
    if(!parseGraph2DExpression(formatted,scope).ok)throw new TypeError("Bound Graph expression could not be parsed.");
  }else{
    const bridge=prepareMathExpressionWithPortableAst(formatted,"real",scope,true);
    // Only explicitly registered native binary calls may use the real legacy
    // evaluator; portable AST v1 remains unary-only.
    const containsBinary=(n:Graph2DExpressionNode):boolean=>n.kind==="call"?isNativeBinarySpecialFunction(n.functionName)||containsBinary(n.argument):n.kind==="unary"?containsBinary(n.operand):n.kind==="binary"?containsBinary(n.left)||containsBinary(n.right):false;
    if(!bridge.legacy.ast||(!bridge.portable&&!containsBinary(parsed.ast.root)))throw new TypeError(bridge.reason??"Surface expression is unsupported by the native editor.");
  }
  return formatted;
}
export function atlasNumber(input:string,params:Readonly<Record<string,number>>):number{
  const result=parseGraph2DExpression(bindAtlasExpression(input,params,[]),[]);
  if(!result.ok)throw new TypeError("Invalid atlas numeric expression.");
  const value=evaluateGraph2DExpression(result.ast,{});
  if(!value.ok||!Number.isFinite(value.value)||Math.abs(value.value)>1e8)throw new TypeError("Atlas display domain is nonfinite or outside limits.");
  return value.value;
}
