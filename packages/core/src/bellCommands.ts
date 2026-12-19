import {chsh,measurePair,optimalCHSH,pairEntanglement,type BellSettings} from "./bellCorrelations";
import {pairMoments} from "./pairTomography";
import {inspectDensity} from "./quantumDensity";
import {hermitianSpectrum,type SpectralScalar as Z} from "./spectralDynamics";
import {type Matrix,conj,mul,pauli,sum,identity} from "./qubitTools";

export const bellExamples=[
  "2*Sqrt[Total[Eigenvalues[Transpose[t] . t, 2]]]",
  "Tr[rho . KroneckerProduct[PauliMatrix[1], PauliMatrix[2]]]",
  "a . t . b + a . t . bp + ap . t . b - ap . t . bp",
  "M3DCorrelationTensor[rho]",
  "M3DCorrelation[rho, {1, 0, 0}, {Cos[Pi/4], 0, Sin[Pi/4]}]",
  "M3DCHSH[rho, a, ap, b, bp]",
  "M3DCHSHMaximum[rho]",
  "M3DConcurrence[rho]",
  "Tr[rho . KroneckerProduct[(PauliMatrix[1] + PauliMatrix[3])/Sqrt[2], PauliMatrix[2]]]"
] as const;

type Value=number|{vector:number[]}|{matrix:Matrix}|{complex:Z};
function real(x:Value){
  if(typeof x!=="number"||!Number.isFinite(x))throw Error("Expected a finite real number.");
  return x;
}
function vector(x:Value){
  if(typeof x!=="object"||!("vector" in x))throw Error("Expected a real vector.");
  return x.vector;
}
function matrix(x:Value){
  if(typeof x!=="object"||!("matrix" in x))throw Error("Expected a square matrix.");
  return x.matrix;
}
const scalar=([x,y]:Z):Value=>y===0?real(x):{complex:[real(x),real(y)]};
function grid(n:number,entry:(i:number,j:number)=>Z):Value{
  if(n>16)throw Error("Matrix limit is 16 × 16.");
  return {matrix:Array.from({length:n},(_,i)=>Array.from({length:n},(_,j)=>{
    const [x,y]=entry(i,j);
    return [real(x),real(y)] as Z;
  }))};
}
function dot(x:Value,y:Value):Value{
  if(typeof x!=="object"||typeof y!=="object"||"complex" in x||"complex" in y)
    throw Error("Dot requires matrices or real vectors.");
  const n=("vector" in x?x.vector:x.matrix).length;
  if(n!==("vector" in y?y.vector:y.matrix).length)throw Error("Dot dimensions differ.");
  if("matrix" in x&&"matrix" in y)
    return grid(n,(i,j)=>sum(n,k=>mul(x.matrix[i][k],y.matrix[k][j])));
  if("vector" in x&&"vector" in y)return real(x.vector.reduce((s,v,i)=>s+v*y.vector[i],0));
  const m="matrix" in x?x.matrix:matrix(y),v="vector" in x?x.vector:vector(y);
  return {vector:m.map((_,i)=>real(scalar(sum(n,k=>mul([v[k],0],"matrix" in x?m[i][k]:m[k][i])))))};
}
function arithmetic(op:string,x:Value,y:Value):Value{
  if(typeof x==="number"&&typeof y==="number"){
    if(op==="^"&&x===0&&y===0)throw Error("Indeterminate power.");
    return real(op==="+"?x+y:op==="-"?x-y:op==="*"?x*y:op==="/"?x/y:x**y);
  }
  if(op==="*"&&typeof x==="number")return arithmetic(op,y,x);
  if((op==="*"||op==="/")&&typeof x==="object"&&typeof y==="number"){
    const factor=real(op==="*"?y:1/y);
    if("vector" in x)return {vector:x.vector.map(a=>real(a*factor))};
    if("complex" in x)return scalar(mul(x.complex,[factor,0]));
    return grid(x.matrix.length,(i,j)=>mul(x.matrix[i][j],[factor,0]));
  }
  if((op==="+"||op==="-")&&typeof x==="object"&&typeof y==="object"){
    const sign=op==="+"?1:-1;
    if("vector" in x&&"vector" in y&&x.vector.length===y.vector.length)
      return {vector:x.vector.map((a,i)=>real(a+sign*y.vector[i]))};
    if("matrix" in x&&"matrix" in y&&x.matrix.length===y.matrix.length)
      return grid(x.matrix.length,(i,j)=>{
        const [a,b]=x.matrix[i][j],[u,v]=y.matrix[i][j];
        return [a+sign*u,b+sign*v];
      });
  }
  throw Error("Unsupported operand types or dimensions for "+op+".");
}
function call(name:string,args:Value[]):Value{
  const [x,y]=args;
  if(name==="Dot"&&args.length>=2)return args.reduce(dot);
  if(name==="Eigenvalues"&&(args.length===1||args.length===2)){
    const values=hermitianSpectrum(matrix(x)).values.sort((a,b)=>Math.abs(b)-Math.abs(a));
    const k=args.length===2?real(y):values.length;
    if(!Number.isInteger(k)||k<1||k>values.length)throw Error("Invalid eigenvalue count.");
    return {vector:values.slice(0,k)};
  }
  if(name==="KroneckerProduct"&&args.length===2){
    const a=matrix(x),b=matrix(y),n=b.length;
    return grid(a.length*n,(i,j)=>mul(a[Math.floor(i/n)][Math.floor(j/n)],b[i%n][j%n]));
  }
  if(name==="M3DCorrelation"&&args.length===3)return measurePair(matrix(x),vector(y),vector(args[2])).correlation;
  if(name==="M3DCHSH"&&args.length===5)
    return chsh(matrix(x),[vector(y),vector(args[2]),vector(args[3]),vector(args[4])]).value;
  if(args.length===1)switch(name){
    case "Norm":return real(Math.hypot(...vector(x)));
    case "Normalize":{
      const v=vector(x),norm=real(Math.hypot(...v));
      return {vector:v.map(z=>norm===0?0:z/norm)};
    }
    case "IdentityMatrix":{
      const n=real(x);
      if(!Number.isInteger(n)||n<1||n>16)throw Error("Use an order from 1 to 16.");
      return grid(n,(i,j)=>[Number(i===j),0]);
    }
    case "PauliMatrix":{
      const k=real(x);
      if(!Number.isInteger(k)||k<0||k>4)throw Error("Use a Pauli index from 0 to 4.");
      return {matrix:[identity,pauli.X,pauli.Y,pauli.Z,identity][k]};
    }
    case "Tr":{const a=matrix(x);return scalar(sum(a.length,i=>a[i][i]));}
    case "Transpose":case "ConjugateTranspose":{
      const a=matrix(x);
      return grid(a.length,(i,j)=>name==="Transpose"?a[j][i]:conj(a[j][i]));
    }
    case "Total":return real(vector(x).reduce((a,b)=>a+b,0));
    case "Sqrt":return real(Math.sqrt(real(x)));
    case "Sin":return Math.sin(real(x));
    case "Cos":return Math.cos(real(x));
    case "M3DCorrelationTensor":{
      const t=pairMoments(matrix(x)).tensor;
      return grid(3,(i,j)=>[t[i][j],0]);
    }
    case "M3DCHSHMaximum":return optimalCHSH(matrix(x)).maximum;
    case "M3DConcurrence":return pairEntanglement(matrix(x)).concurrence;
  }
  throw Error("Unsupported command or argument count for "+name+".");
}

/** A read-only numerical cell. No JS evaluation, assignments, file access or fallback to another interpreter. */
export function runBellCommand(source:string,input:unknown,settings:BellSettings){
  if(typeof source!=="string"||source.length>1024)throw Error("Use at most 1024 characters.");
  const rho=inspectDensity(input).matrix,t=pairMoments(rho).tensor;
  const bindings=new Map<string,Value>([["rho",{matrix:rho}],["t",grid(3,(i,j)=>[t[i][j],0])],["Pi",Math.PI]]);
  ["a","ap","b","bp"].forEach((key,i)=>bindings.set(key,{vector:Array.from(settings[i],real)}));
  const tokens=source.match(/[A-Za-z][A-Za-z0-9]*|\d+(?:\.\d+)?|\.\d+|[^\s]/g)??[];
  if(tokens.length>256)throw Error("Command exceeds 256 tokens.");
  let pos=0;
  function expect(t:string){
    if(tokens[pos++]!==t)throw Error("Expected "+t+" at token "+pos+".");
  }
  function list(end:string,depth:number){
    const args:Value[]=[];
    if(tokens[pos]!==end){
      args.push(expression(0,depth+1));
      while(tokens[pos]===","){pos++;args.push(expression(0,depth+1));}
    }
    expect(end);
    return args;
  }
  function atom(depth:number):Value{
    const token=tokens[pos++];
    if(!token)throw Error("Missing expression.");
    if(token==="-"||token==="+")return arithmetic("*",token==="-"?-1:1,expression(4,depth+1));
    if(token==="("){const x=expression(0,depth+1);expect(")");return x;}
    if(token==="{"){
      const items=list("}",depth);
      if(!items.length||items.length>16)throw Error("Lists require 1 to 16 entries.");
      if(typeof items[0]==="number")return {vector:items.map(real)};
      const rows=items.map(vector);
      if(rows.some(row=>row.length!==rows.length))throw Error("Expected a square matrix.");
      return grid(rows.length,(i,j)=>[rows[i][j],0]);
    }
    if(/^\d|^\.\d/.test(token))return real(Number(token));
    if(/^[A-Za-z]/.test(token)&&tokens[pos]==="["){pos++;return call(token,list("]",depth));}
    const bound=bindings.get(token);
    if(bound===undefined)throw Error("Unknown symbol or token "+token+".");
    return bound;
  }
  function expression(min:number,depth:number):Value{
    if(depth>32)throw Error("Command nesting exceeds 32 levels.");
    let x=atom(depth);
    while(pos<tokens.length){
      const implicit=/^[A-Za-z({]/.test(tokens[pos]);
      const op=implicit?"*":tokens[pos];
      const level=op==="+"||op==="-"?1:op==="*"||op==="/"?2:op==="."?3:op==="^"?4:-1;
      if(level<min)break;
      if(!implicit)pos++;
      const y=expression(op==="^"?level:level+1,depth+1);
      x=op==="."?dot(x,y):arithmetic(op,x,y);
    }
    return x;
  }
  const value=expression(0,0);
  if(pos!==tokens.length)throw Error("Unexpected token "+tokens[pos]+".");
  if(typeof value==="number")return value;
  if("vector" in value)return value.vector;
  if("complex" in value)return value;
  return value.matrix.map(row=>row.map(scalar));
}
