import {parseMathematicalExpression} from "./mathematicalParser";
import {compileMathematicalNumericExpression} from "./mathematicalNumericEvaluator";
const heads=new Map(["Sin","Cos","Tan","Sinh","Cosh","Tanh","Sqrt","Exp","Log","Abs"].map(s=>[s,s==="Log"?"log":s.toLowerCase()]));
const starts=/^[A-Za-z]/;
const numeric=/^(?:\d|\.\d)/;

/** Parse held coordinate expressions only after identifying local iterators.
 * Emit explicit products and parentheses for workspace editors. */
function formula(tokens:string[],names:string[],bindings:string[]=['u','v']){
  let pos=0;
  function expect(t:string){
    if(tokens[pos++]!==t)throw Error("Expected "+t+" in plot expression.");
  }
  function parse(min:number,depth:number):string{
    if(depth>24)throw Error("Plot expression nesting exceeds 24 levels.");
    const t=tokens[pos++];
    if(!t)throw Error("Incomplete plot expression.");
    let x:string;
    if(numeric.test(t)){
      if(!Number.isFinite(Number(t)))throw Error("Nonfinite plot literal.");
      x=t.startsWith(".")?"0"+t:t;
    }else if(t==="+"||t==="-"){
      const operand=parse(3,depth+1);
      x=t==="-"?"(-"+operand+")":operand;
    }else if(t==="("){x=parse(0,depth+1);expect(")");}
    else if(heads.has(t)){
      expect("[");x=heads.get(t)+"("+parse(0,depth+1)+")";expect("]");
    }else if(t==="Pi")x="pi";
    else if(names.includes(t))x=bindings[names.indexOf(t)];
    else throw Error("Unsupported or unbound plot symbol "+t+".");
    while(pos<tokens.length){
      const implicit=starts.test(tokens[pos])||tokens[pos]==="(";
      const op=implicit?"*":tokens[pos];
      const rank=op==="+"||op==="-"?1:op==="*"||op==="/"?2:op==="^"?3:-1;
      if(rank<min)break;
      if(!implicit)pos++;
      const y=parse(rank+(op==="^"?0:1),depth+1);
      x="("+x+op+y+")";
    }
    return x;
  }
  const result=parse(0,0);
  if(pos!==tokens.length)throw Error("Unexpected token in plot expression.");
  return result;
}
function constant(tokens:string[]){return boundConstant(tokens,[],[]);}
export function boundConstant(tokens:string[],names:string[],bindings:string[]){
  const parsed=parseMathematicalExpression(formula(tokens,names,bindings).replaceAll("log(","ln("));
  if(!parsed.ok)throw Error("Expected a constant bound or probe coordinate.");
  const value=compileMathematicalNumericExpression(parsed.ast).evaluate().value;
  if(typeof value!=="number"||!Number.isFinite(value))throw Error("Use finite real bounds and probe coordinates.");
  return value;
}

/** Split a call or list at the current bracket depth, rejecting trailing syntax. */
function items(tokens:string[],open:string,count?:number){
  const closing:Record<string,string>={"[":"]","{":"}","(":")"};
  if(tokens[0]!==open||tokens[tokens.length-1]!==closing[open])throw Error("Expected a complete "+open+" expression.");
  const stack:string[]=[],result:string[][]=[[]];
  for(const t of tokens.slice(1,-1)){
    if(Object.hasOwn(closing,t))stack.push(closing[t]);
    if(stack.length>32)throw Error("Plot command nesting exceeds 32 levels.");
    if(["}","]",")"].includes(t)&&stack.pop()!==t)throw Error("Mismatched plot delimiters.");
    if(t===","&&!stack.length)result.push([]);
    else result[result.length-1].push(t);
  }
  if(stack.length||(count!==undefined&&result.length!==count)||result.some(r=>!r.length))throw Error("Expected "+(count??"nonempty")+" plot arguments.");
  return result;
}

export {heads,starts,constant,formula,items};
