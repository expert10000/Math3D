import {factorMathematicalExpression,solveMathematicalEquation} from "./mathematicalAlgebra";
import {mathematicalPolynomialFromAst,mathematicalPolynomialToAst} from "./mathematicalPolynomial";
import {differentiateMathematicalExpression} from "./mathematicalDifferentiation";
import {createMathematicalAssumptions} from "./mathematicalAssumptions";
import type {MathematicalAst,MathematicalNode} from "./mathematicalAst";
import {parseMathematicalExpression} from "./mathematicalParser";
import {simplifyMathematicalExpression,substituteMathematicalExpression} from "./mathematicalSimplification";
import {constant,formula,heads,items,starts} from "./nativePlotSyntax";
import {commandRegistry,planCommand} from "./languageRegistry";

import {compileMathematicalNumericExpression} from "./mathematicalNumericEvaluator";
type Definition={parameter?:string;body:string[]};
type Scope=Map<string,Definition>;
export type SymbolicValue={kind:"Symbolic";text:string;ast?:MathematicalAst;solutions?:MathematicalAst[];conditions?:string[];control?:{name:string;min:number;max:number;step:number;initial:number}};
const result=(text:string,ast?:MathematicalAst):SymbolicValue=>({kind:"Symbolic",text,...(ast?{ast}:{})});
const reserved=new Set(["Pi","I","E","Reals","Complexes",...heads.keys(),...commandRegistry.map(x=>x.head)]);
function symbol(ts:string[]){
  if(ts.length!==1||!/^[a-zA-Z][a-zA-Z0-9]{0,31}$/.test(ts[0])||reserved.has(ts[0]))throw Error("Expected an unreserved symbol.");
  return ts[0];
}
function tokens(s:string):string[]{
  const ts=s.match(/:=|==|\/\.|->|[A-Za-z][A-Za-z0-9]*|\d+(?:\.\d+)?|\.\d+|[^\s]/g)??[];
  if(!ts.length||ts.length>256)throw Error("Use 1 to 256 tokens.");
  return ts;
}
function parts(ts:string[],op:string){
  const rows:string[][]=[[]],stack:string[]=[];
  for(const t of ts){
    if(["(","[","{"].includes(t))stack.push(t==="("?")":t==="["?"]":"}");
    if(stack.length>32)throw Error("Command nesting exceeds 32 levels.");
    if([")","]","}"].includes(t)&&stack.pop()!==t)throw Error("Mismatched command delimiters.");
    if(t===op&&!stack.length)rows.push([]);else rows[rows.length-1].push(t);
  }
  if(stack.length||rows.some(r=>!r.length))throw Error("Incomplete command.");
  return rows;
}
function expand(ts:string[],scope:Scope,held:string[]=[]){
  let work=0;
  function walk(row:string[],locals:Map<string,string[]>,path:string[]):string[]{
    const out:string[]=[];
    for(let i=0;i<row.length;i++){
      if(++work>4096||path.length>16||out.length>256)throw Error("Definition expansion limit.");
      const t=row[i],arg=locals.get(t),binding=held.includes(t)?undefined:scope.get(t);
      if(arg){out.push("(",...arg,")");continue;}
      if(!binding){out.push(t);continue;}
      if(path.includes(t))throw Error("Cyclic definition "+t+".");
      const next=new Map<string,string[]>();
      if(binding.parameter){
        if(row[i+1]!=="[")throw Error("Expected "+t+"[argument].");
        let depth=1,end=i+2;
        for(;end<row.length&&depth;end++){
          if(row[end]==="[")depth++;
          if(row[end]==="]")depth--;
        }
        const [input]=items(row.slice(i+1,end),"[",1);
        next.set(binding.parameter,walk(input,locals,path));i=end-1;
      }
      out.push("(",...walk(binding.body,next,[...path,t]),")");
    }
    if(out.length>256)throw Error("Expanded expression exceeds 256 tokens.");
    return out;
  }
  return walk(ts,new Map(),[]);
}
function expression(ts:string[],extra:string[]=[]){
  const names=[...new Set([...extra,...ts.filter(t=>starts.test(t)&&!heads.has(t)&&!["Pi","I","E"].includes(t))])];
  for(const n of names)symbol([n]);
  if(ts.some((t,i)=>t==="["&&!heads.has(ts[i-1])))throw Error("Unknown scalar function.");
  const source=formula(ts,names,names).replaceAll("log(","ln(");
  const parsed=parseMathematicalExpression(source,names.map(name=>({name,id:name})));
  if(!parsed.ok)throw Error(parsed.diagnostic.message);
  return parsed.ast;
}
export function evaluateCommandControl(value:SymbolicValue,at:number){
  const c=value.control;
  if(!c||!value.ast||!Number.isFinite(at)||at<c.min||at>c.max||
    Math.abs((at-c.min)/c.step-Math.round((at-c.min)/c.step))>1e-8)throw Error("Control value outside the slider grid.");
  const output=compileMathematicalNumericExpression(value.ast).evaluate({[c.name]:at}).value;
  if(typeof output!=="number"||!Number.isFinite(output))throw Error("No finite value at this setting.");
  return output;
}
function print(n:MathematicalNode,outer=0):string{
  const wrap=(s:string,p:number)=>outer>p?"("+s+")":s;
  switch(n.kind){
    case "constant":return n.name==="pi"?"Pi":n.name.toUpperCase();
    case "symbol":return n.id;
    case "decimal":case "integer":return n.value.startsWith("-")?wrap(n.value,3):n.value;
    case "rational":return wrap(n.numerator+"/"+n.denominator,2);
    case "negate":return wrap("-"+print(n.operand,4),3);
    case "add":return wrap(n.args.map(x=>print(x,1)).join("+").replaceAll("+-","-"),1);
    case "multiply":return wrap(n.args.map(x=>print(x,2)).join("*"),2);
    case "divide":return wrap(print(n.numerator,2)+"/"+print(n.denominator,3),2);
    case "power":return wrap(print(n.base,5)+"^"+print(n.exponent,4),4);
    case "equation":return print(n.left)+"=="+print(n.right);
    case "list":return "{"+n.args.map(x=>print(x)).join(",")+"}";
    case "call":return (n.name==="ln"?"Log":n.name[0].toUpperCase()+n.name.slice(1))+"["+n.args.map(x=>print(x)).join(",")+"]";
  }
}
function simplified(ast:MathematicalAst,context=createMathematicalAssumptions(ast)){
  const s=simplifyMathematicalExpression(ast,{context});
  if(s.status!=="fixed-point"||s.definedness.status==="undefined")throw Error("Expression "+s.definedness.status+" ("+s.status+").");
  const node=s.expression.root;
  if(node.kind==="call"&&node.args[0].kind==="integer"){
    if(node.name==="exp"&&node.args[0].value==="0")return simplified(expression(["1"]));
    if(node.name==="ln"&&node.args[0].value==="1")return simplified(expression(["0"]));
  }
  const value=result(print(node),s.expression);
  if(s.definedness.status==="conditional")
    value.conditions=s.definedness.obligations.filter(o=>o.truth==="unknown").map(o=>o.requirement+" at "+(o.symbolId??o.path.join(".")));
  return value;
}

function scalar(ts:string[],scope:Scope):SymbolicValue{
  const delayed=parts(ts,":=");
  if(delayed.length>1){
    const [lhs,body]=delayed;
    if(delayed.length!==2||lhs.length!==5||lhs[1]!=="["||lhs[3]!=="_"||lhs[4]!=="]")throw Error("Use f[x_] := expression.");
    const name=symbol([lhs[0]]),parameter=symbol([lhs[2]]);
    if(name===parameter||body.includes(name))throw Error("Recursive definitions are unavailable.");
    expression(expand(body,scope,[parameter]));
    scope.set(name,{parameter,body});return result("Null");
  }
  const assign=parts(ts,"=");
  if(assign.length>1){
    if(assign.length!==2)throw Error("Use one assignment at a time.");
    const name=symbol(assign[0]),value=scalar(assign[1],scope);
    if(!value.ast||value.conditions?.length)throw Error("Bind an unconditional scalar expression.");
    const body=tokens(value.text);
    if(body.includes(name))throw Error("Cyclic binding.");
    scope.set(name,{body});return value;
  }
  const replace=parts(ts,"/.");
  if(replace.length>1){
    if(replace.length!==2)throw Error("Use a single replacement rule.");
    const rule=parts(replace[1],"->");
    if(rule.length!==2)throw Error("Use x -> value.");
    const name=symbol(rule[0]),input=expression(expand(replace[0],scope),[name]);
    return simplified(substituteMathematicalExpression(input,[{symbolId:name,expression:expression(expand(rule[1],scope))}]).expression);
  }
  const rule=parts(ts,"->");
  if(rule.length===2)return result(symbol(rule[0])+" -> "+simplified(expression(expand(rule[1],scope))).text);
  const head=ts[0];
  if(ts[1]==="["&&["D","Simplify","Expand","Factor","Solve","Clear"].includes(head)){
    const args=items(ts.slice(1),"[");
    planCommand(head,args.length,ts.includes("->")?["option"]:[]);
    if(head==="Clear"){scope.delete(symbol(args[0]));return result("Null");}
    return operate(head,args,scope);
  }
  return simplified(expression(expand(ts,scope)));
}
function operate(head:string,args:string[][],scope:Scope):SymbolicValue{
  if(head==="D"){
    const [variable,n]=args[1][0]==="{"?items(args[1],"{",2):[args[1],["1"]];
    const name=symbol(variable);
    if(n.length!==1||! /^[1-4]$/.test(n[0]))throw Error("Derivative order must be 1–4.");
    const ast=expression(expand(args[0],scope,[name]),[name]);
    const context=createMathematicalAssumptions(ast,ast.symbols.map(s=>({kind:"domain",symbolId:s.id,domain:"real"})));
    const d=differentiateMathematicalExpression(ast,name,{context,order:Number(n[0]),simplify:true});
    if(!d.derivative)throw Error(d.diagnostics[0]?.message??d.status);
    const conditions=d.conditions.filter(c=>c.truth==="unknown").map(c=>print(c.expression)+" "+c.requirement);
    return {...result(print(d.derivative.root),d.derivative),conditions:[...new Set(conditions)]};
  }
  if(head==="Simplify"){
    const ast=expression(expand(args[0],scope));
    const a=args[1];
    if(a&&(a.length!==3||a[1]!==">"||a[2]!=="0"||!ast.symbols.some(s=>s.id===a[0])))
      throw Error("Supported assumption is a free symbol > 0.");
    const context=createMathematicalAssumptions(ast,a?[{kind:"comparison",symbolId:a[0],relation:"gt",value:{kind:"integer",value:"0"}}]:[]);
    const root=ast.root;
    // Keep possible poles in general arguments. Only a bare free symbol is admitted here.
    if(root.kind==="add"&&root.args.length===2){
      const squares=root.args.map(t=>t.kind==="power"&&t.exponent.kind==="integer"&&t.exponent.value==="2"&&
        t.base.kind==="call"&&t.base.args[0].kind==="symbol"?{name:t.base.name,id:t.base.args[0].id}:null);
      const [x,y]=squares;
      if(x&&y&&x.id===y.id&&[x.name,y.name].sort().join(",")==="cos,sin")return simplified(expression(["1"]));
    }
    const value=simplified(ast,context);
    if(a)value.conditions=[a[0]+" > 0",...(value.conditions??[])];
    return value;
  }
  if(head==="Solve"){
    const name=symbol(args[1]),sides=parts(args[0],"=="),domain=args[2]?.join("")??"Complexes";
    if(sides.length!==2||!["Complexes","Reals"].includes(domain))throw Error("Use Solve[lhs == rhs,x] or specify Reals.");
    const [left,right]=sides.map(row=>expression(expand(row,scope,[name]),[name]));
    if(left.symbols.length!==1||right.symbols.length!==1)throw Error("Use a univariate polynomial.");
    const solved=solveMathematicalEquation({...left,root:{kind:"equation",left:left.root,right:right.root}},name,
      {domain:domain==="Reals"?"real":"complex"});
    const answer=solved.result;
    if(!answer||!["complete","none","all"].includes(answer.status))throw Error("No complete exact solution ("+solved.status+").");
    if(answer.status==="all")return result("{{}}");
    return {...result("{"+answer.roots.map(r=>"{"+name+" -> "+print(r.value.root)+"}").join(", ")+"}"),
      solutions:answer.roots.map(r=>r.value)};
  }
  if(head==="Expand"||head==="Factor"){
    const ast=expression(expand(args[0],scope));
    if(ast.symbols.length===0)return simplified(ast);
    if(ast.symbols.length!==1)throw Error("Use a single polynomial variable.");
    const variable=ast.symbols[0].id;
    const poly=mathematicalPolynomialFromAst(ast,variable,"Q");
    if(!poly.polynomial)throw Error("Expected a rational polynomial ("+poly.status+").");
    const expanded=mathematicalPolynomialToAst(poly.polynomial);
    if(head==="Expand"||!poly.polynomial.terms.length)return result(print(expanded.root),expanded);
    const f=factorMathematicalExpression(ast,variable).result;
    if(!f||f.status!=="complete")throw Error("No complete factorization within the native budget.");
    const unit=print(f.unit);
    const terms=f.factors.map(({polynomial,multiplicity})=>"("+print(mathematicalPolynomialToAst(polynomial).root)+")"+
      (multiplicity>1?"^"+multiplicity:""));
    if(unit!=="1"||!terms.length)terms.unshift(unit);
    return result(terms.join("*"),expanded);
  }
  throw Error("Unavailable operation "+head);
}

/** One isolated session per workspace. Commit bindings only after every statement succeeds. */
export function createScalarSession(){
  let scope:Scope=new Map();
  function run<T>(source:string,primitive:(source:string)=>T):SymbolicValue|T{
    if(typeof source!=="string"||source.length>1024)throw Error("Use at most 1024 characters.");
    const raw=tokens(source);
    const statements=raw[0]==="CompoundExpression"?items(raw.slice(1),"["):parts(raw,";"),draft=new Map(scope);
    if(statements.length>32)throw Error("Use up to 32 statements.");
    let value:SymbolicValue|T=result("Null");
    for(const ts of statements){
      let depth=0,close=-1;
      for(let i=1;i<ts.length;i++){
        if(ts[i]==="[")depth++;
        if(ts[i]==="]"&&--depth===0){close=i;break;}
      }
      const head=ts[0],call=ts[1]==="["&&close===ts.length-1,isBinding=ts.some(t=>["=",":=","/."].includes(t));
      const entry=call?commandRegistry.find(d=>d.head===head):undefined;
      if(call&&!entry&&!draft.has(head)&&!heads.has(head)&&!isBinding)planCommand(head,0);
      if(entry&&!isBinding){
        const args=ts.length===3&&ts[2]==="]"?[]:items(ts.slice(1),"[");
        const plan=planCommand(head,args.length,head!=="ReplaceAll"&&ts.includes("->")?["option"]:[]);
        if(["Plus","Times","Power","Rational","Rule"].includes(head)){
          const op=head==="Plus"?"+":head==="Times"?"*":head==="Power"?"^":head==="Rational"?"/":"->";
          if(head==="Rational"&&!args.every(a=>/^-?\d+$/.test(a.join(""))))throw Error("Rational requires integer arguments.");
          value=scalar(head==="Rule"?[...args[0],op,...args[1]]:["(",...args[0],")",op,"(",...args[1],")"],draft);
          continue;
        }
        if(head==="List"){value=primitive("{"+expand(ts.slice(2,-1),draft).join(" ")+"}");continue;}
        if(["Set","SetDelayed","ReplaceAll"].includes(head)){
          const op=head==="Set"?"=":head==="SetDelayed"?":=":"/.";
          const rhs=args[1][0]==="Rule"&&op==="/."?items(args[1].slice(1),"[",2):null;
          value=scalar([...args[0],op,...(rhs?[...rhs[0],"->",...rhs[1]]:args[1])],draft);
          if(draft.size>64)throw Error("Session capacity exceeded.");
          continue;
        }
        if(plan.effect==="preview"){
          if(head==="Manipulate"&&args[1][1]==="{"){
            const [spec,lo,hi,by]=items(args[1],"{",4),[sym,start]=items(spec,"{",2);
            const name=symbol(sym),[initial,min,max,step]=[start,lo,hi,by].map(t=>constant(expand(t,draft)));
            if(!(max>min&&step>0)||(max-min)/step>10000)throw Error("Invalid control range or step.");
            const ast=expression(expand(args[0],draft,[name]),[name]);
            if(ast.symbols.length!==1)throw Error("Bind other parameters before running this control.");
            const preview:SymbolicValue={...result("",ast),control:{name,min,max,step,initial}};
            preview.text=String(evaluateCommandControl(preview,initial));value=preview;continue;
          }
          if(["Circle","Point","Line","Polygon"].includes(head)){
            const coordinates=args[0];
            const pair=head==="Circle"||items(coordinates[1]==="{"?items(coordinates,"{")[0]:coordinates,"{").length===2;
            if(pair){value=primitive("Graphics["+expand(ts,draft).join(" ")+"]");continue;}
          }
          const held:string[]=[];
          if(["Plot","ParametricPlot","Plot3D","ParametricPlot3D","Manipulate"].includes(head))
            for(const range of args.slice(1))held.push(items(range,"{",3)[0][0]);
          const expanded=expand(ts,draft,held);
          value=primitive(expanded.join(" "));continue;
        }
      }
      const freeScalar=ts.some(t=>starts.test(t)&&!reserved.has(t))&&!ts.includes("{")&&!ts.includes(".");
      const symbolic=isBinding||entry?.handler==="scalar"||draft.has(head)||
        (freeScalar&&(!entry||heads.has(head)));
      value=symbolic?scalar(ts,draft):primitive(expand(ts,draft).join(" "));
      if(draft.size>64)throw Error("Session capacity exceeded.");
    }
    scope=draft;
    return value;
  }
  return {run,clear:()=>scope.clear(),names:()=>[...scope.keys()]};
}
