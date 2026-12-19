import {createScalarSession} from "./nativeSymbolic";
import {runSolidCommand} from "./nativeSolidCommands";
import {runGraphCommand} from "./nativeGraphCommands";
import {runSurfaceCommand} from "./nativeSurfaceCommands";
import {chsh,measurePair,optimalCHSH,pairEntanglement,type BellSettings} from "./bellCorrelations";
import {pairMoments} from "./pairTomography";
import {inspectDensity} from "./quantumDensity";
import {hermitianSpectrum,type SpectralScalar as Z} from "./spectralDynamics";
import {type Matrix,conj,mul,pauli,sum,identity} from "./qubitTools";

import {decomposeNumericLU,solveNumericLinearSystem} from "./mathematicalNumericLinearAlgebra";
import {qubitGateMatrix,qubitFidelity,teleportQubit,teleportationBenchmark} from "./quantumTeleportation";

/** The catalogue examples exercise numerical values only, without symbolic evaluation. */
export const nativeMatrixExamples=[
  "N[Pi]","Dot[{1,2},{3,4}]","Det[{{1,2},{3,4}}]","Transpose[{{1,2},{3,4}}]",
  "LinearSolve[{{2,0},{0,3}},{4,9}]","Inverse[{{2,0},{0,4}}]","IdentityMatrix[2]",
  "MatrixPower[HadamardMatrix[2], 2]","M3DCNOT[] . KroneckerProduct[HadamardMatrix[2],IdentityMatrix[2]] . UnitVector[4,1]"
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
function realMatrix(value:Value){
  return matrix(value).map(row=>row.map(([x,y])=>{
    if(y!==0)throw Error("This operation requires a real matrix.");
    return x;
  }));
}
function solve(a:number[][],b:number[]){
  const result=solveNumericLinearSystem(a,b);
  if(result.status!=="value"||!result.solution)throw Error("LinearSolve failed ("+result.status+").");
  return Array.from(result.solution);
}
function inverse(x:Value):Value{
  const a=realMatrix(x),columns=a.map((_,j)=>solve(a,a.map((_,i)=>Number(i===j))));
  return grid(a.length,(i,j)=>[columns[j][i],0]);
}
function determinant(x:Value){
  const lu=decomposeNumericLU(realMatrix(x));
  if(lu.status==="singular")return 0;
  if(lu.status!=="value"||!lu.upper||lu.scale===null||lu.swaps===null)
    throw Error("Det failed ("+lu.status+").");
  const sign=lu.swaps%2?-1:1,scale=lu.scale;
  const det=lu.upper.reduce((v,row,i)=>v*(row[i]*scale),sign);
  if(det===0)throw Error("Determinant underflow.");
  return real(det);
}
function order(x:Value){
  const n=real(x);
  if(!Number.isInteger(n)||n<1||n>16)throw Error("Use an order from 1 to 16.");
  return n;
}
function power(x:Value,n:number){
  const size=matrix(x).length;
  if(!Number.isInteger(n)||Math.abs(n)>64)throw Error("Use an integer exponent between -64 and 64.");
  let result=grid(size,(i,j)=>[Number(i===j),0]),base=n<0?inverse(x):x;
  for(let k=Math.abs(n);k>0;k>>=1){
    if(k&1)result=dot(result,base);
    if(k>1)base=dot(base,base);
  }
  return result;
}
function call(name:string,args:Value[]):Value{
  const [x,y]=args;
  if(name==="M3DCNOT"&&!args.length)return {matrix:qubitGateMatrix(2,{gate:"CNOT",control:0,target:1})};
  if(args.length===2)switch(name){
    case "LinearSolve":return {vector:solve(realMatrix(x),vector(y))};
    case "UnitVector":{
      const n=order(x),j=order(y);
      if(j>n)throw Error("UnitVector index exceeds dimension.");
      return {vector:Array.from({length:n},(_,i)=>Number(i===j-1))};
    }
    case "MatrixPower":return power(x,real(y));
    case "M3DQubitFidelity":return qubitFidelity(matrix(x),matrix(y));
    case "M3DTeleport":return {matrix:teleportQubit(matrix(x),matrix(y)).output};
  }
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
    case "M3DTeleportationAverage":return teleportationBenchmark(matrix(x)).average;
    case "N":return x;
    case "Det":return determinant(x);
    case "Inverse":return inverse(x);
    case "DiagonalMatrix":{
      const v=vector(x);
      return grid(v.length,(i,j)=>[i===j?v[i]:0,0]);
    }
    case "Diagonal":return {vector:realMatrix(x).map((row,i)=>row[i])};
    case "HadamardMatrix":{
      if(real(x)!==2)throw Error("Only HadamardMatrix[2] is supported.");
      return {matrix:qubitGateMatrix(1,{gate:"H",target:0})};
    }
    case "Conjugate":{
      if(typeof x==="number"||"vector" in x)return x;
      if("complex" in x)return scalar(conj(x.complex));
      return grid(x.matrix.length,(i,j)=>conj(x.matrix[i][j]));
    }
    case "Norm":return real(Math.hypot(...vector(x)));
    case "Normalize":{
      const v=vector(x),norm=real(Math.hypot(...v));
      return {vector:v.map(z=>norm===0?0:z/norm)};
    }
    case "IdentityMatrix":{
      const n=order(x);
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
export type NativeCommandContext={pair:unknown;settings:BellSettings}|{message:unknown;resource:unknown};
function primitiveCommand(source:string,context?:NativeCommandContext){
  if(!context&&typeof source==="string"&&(
    /^\s*(Graphics3D|Sphere|Cuboid|Cylinder|Cone|Point|Line|Polygon|Tube|Translate|Rotate|Scale)\s*\[/.test(source)||
    /^\s*(Show|Manipulate)\s*\[/.test(source)&&/\b(Graphics3D|Sphere|Cuboid|Cylinder|Cone|Tube)\s*\[/.test(source)))return runSolidCommand(source);
  if(!context&&typeof source==="string"&&/^\s*(Plot|ParametricPlot|Graphics|ListPlot|ListLinePlot|Show|Manipulate)\s*\[/.test(source))return runGraphCommand(source);
  if(!context&&typeof source==="string"&&/^\s*(ParametricPlot3D|Plot3D|M3DSurfacePoint|M3DCurvature|M3DMeanCurvature)\s*\[/.test(source))return runSurfaceCommand(source);
  if(typeof source!=="string"||source.length>1024)throw Error("Use at most 1024 characters.");
  const bindings=new Map<string,Value>([["Pi",Math.PI]]);
  if(context&&"pair" in context){
    const rho=inspectDensity(context.pair).matrix,t=pairMoments(rho).tensor;
    bindings.set("rho",{matrix:rho});
    bindings.set("t",grid(3,(i,j)=>[t[i][j],0]));
    ["a","ap","b","bp"].forEach((key,i)=>bindings.set(key,{vector:Array.from(context.settings[i],real)}));
  }else if(context){
    const message=inspectDensity(context.message).matrix,resource=inspectDensity(context.resource).matrix;
    if(message.length!==2||resource.length!==4)throw Error("Use a message qubit and one two-qubit resource.");
    bindings.set("message",{matrix:message});
    bindings.set("resource",{matrix:resource});
  }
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

export function createNativeCommandSession(){
  const state=createScalarSession();
  return {run:(text:string)=>state.run(text,primitiveCommand),clear:state.clear,names:state.names};
}
export type NativeCommandSession=ReturnType<typeof createNativeCommandSession>;
export function runNativeCommand(source:string,context?:NativeCommandContext){
  if(!context&&typeof source==="string"&&(/^\s*(D|Simplify|Solve|Expand|Factor|Clear|Exp|Log|Abs|Set|SetDelayed|Rational|Rule|ReplaceAll|CompoundExpression|Power|Plus|Times|List|Point|Line|Polygon|Circle)\s*\[/.test(source)||
    /^\s*[A-Za-z][A-Za-z0-9]*\s*(?:=|\[\s*[a-zA-Z]\s*_\s*\]\s*:=)/.test(source)||source.includes("/.")||/^\s*Manipulate\s*\[.*?,\s*\{\s*\{/s.test(source)))
    return createNativeCommandSession().run(source);
  return primitiveCommand(source,context);
}
