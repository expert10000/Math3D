import { validateMathematicalType, type MathematicalType } from "./mathematicalTypes";
import { addExact, subtractExact, multiplyExact, divideExact, negateExact, makeExactInteger, validateExactMathematicalValue,
  MathematicalArithmeticError, type MathematicalExactValue } from "./mathematicalExactArithmetic";

/** Native exact rational matrix/vector values, using the A03 typed shape contract. */
type MatrixType=Extract<MathematicalType,{kind:"matrix"}>;
type VectorType=Extract<MathematicalType,{kind:"vector"}>;
export type MathematicalExactMatrix=Readonly<{schemaVersion:1;type:MatrixType;values:readonly (readonly MathematicalExactValue[])[]}>;
export type MathematicalExactVector=Readonly<{schemaVersion:1;type:VectorType;values:readonly MathematicalExactValue[]}>;
export const MATHEMATICAL_LINEAR_ALGEBRA_LIMITS=Object.freeze({
  maxDimension:64,maxCells:2048,maxWork:250000,maxOperations:8192,maxTraceChars:2097152});
export const DEFAULT_MATHEMATICAL_LINEAR_ALGEBRA_BUDGET=Object.freeze({maxWork:100000,maxOperations:4096,maxTraceChars:1048576});
export type MathematicalLinearAlgebraOptions=Readonly<{maxWork?:number;maxOperations?:number;maxTraceChars?:number}>;
export type MathematicalLinearAlgebraErrorCode="invalid"|"unsupported"|"shape"|"limit";
export class MathematicalLinearAlgebraError extends Error{
  readonly code:MathematicalLinearAlgebraErrorCode;
  constructor(code:MathematicalLinearAlgebraErrorCode,message:string){super(message);this.name="MathematicalLinearAlgebraError";this.code=code;}
}
const fail=(code:MathematicalLinearAlgebraErrorCode,message:string):never=>{throw new MathematicalLinearAlgebraError(code,message);};
const I=makeExactInteger,zero=I("0"),one=I("1");
const isZero=(v:MathematicalExactValue)=>v.kind==="integer"?v.value==="0":v.numerator==="0";
const canonical=(v:MathematicalExactValue)=>v.kind==="rational"&&v.denominator==="1"?I(v.numerator):v;
const rationalType=Object.freeze({kind:"scalar",domain:"rational",exactness:"exact"} as const);
function dimension(n:number){
  if(!Number.isSafeInteger(n)||n<1)return fail("shape","Matrix/vector dimensions must be positive integers.");
  if(n>MATHEMATICAL_LINEAR_ALGEBRA_LIMITS.maxDimension)return fail("limit","Matrix/vector dimension limit exceeded.");
  return n;
}
function shape(rows:number,columns:number){
  dimension(rows);dimension(columns);
  if(rows*columns>MATHEMATICAL_LINEAR_ALGEBRA_LIMITS.maxCells)fail("limit","Matrix cell limit exceeded.");
}
function record(input:unknown,keys:readonly string[]):Record<string,unknown>{
  if(input===null||typeof input!=="object"||Array.isArray(input)||
    (Object.getPrototypeOf(input)!==Object.prototype&&Object.getPrototypeOf(input)!==null)||
    Reflect.ownKeys(input).length!==keys.length)return fail("invalid","Expected plain linear algebra record.");
  const result:Record<string,unknown>=Object.create(null);
  for(const key of keys){
    const d=Object.getOwnPropertyDescriptor(input,key);
    if(!d||!d.enumerable||!("value" in d))return fail("invalid","Expected enumerable data field: "+key);
    result[key]=d.value;
  }
  return result;
}
function items(input:unknown,max:number=MATHEMATICAL_LINEAR_ALGEBRA_LIMITS.maxDimension):unknown[]{
  if(!Array.isArray(input)||Object.getPrototypeOf(input)!==Array.prototype)return fail("invalid","Expected dense array.");
  if(input.length>max)return fail("limit","Linear algebra array limit exceeded.");
  if(Reflect.ownKeys(input).length!==input.length+1)return fail("invalid","Expected dense array without extra fields.");
  return Array.from({length:input.length},(_,i)=>{
    const d=Object.getOwnPropertyDescriptor(input,String(i));
    if(!d||!d.enumerable||!("value" in d))return fail("invalid","Expected data array element.");
    return d.value;
  });
}
function exactValue(input:unknown):MathematicalExactValue{
  if(input===null||typeof input!=="object")return fail("unsupported","Only exact integer/rational literals are supported.");
  const d=Object.getOwnPropertyDescriptor(input,"kind");
  if(!d||!("value" in d))return fail("invalid","Expected exact literal data.");
  if(d.value!=="integer"&&d.value!=="rational")return fail("unsupported","Symbolic, approximate and complex entries are unsupported.");
  try{return canonical(validateExactMathematicalValue(input));}
  catch(e){if(e instanceof MathematicalArithmeticError&&e.code==="resource-limit")return fail("limit",e.message);
    return fail("invalid","Invalid exact rational matrix/vector entry.");}
}
function bounded(n:number,max:number,label:string){
  if(!Number.isSafeInteger(n)||n<1||n>max)return fail("invalid","Invalid linear algebra "+label);
  return n;
}
function budget(options:MathematicalLinearAlgebraOptions={}){
  const maxWork=bounded(options.maxWork??DEFAULT_MATHEMATICAL_LINEAR_ALGEBRA_BUDGET.maxWork,MATHEMATICAL_LINEAR_ALGEBRA_LIMITS.maxWork,"work limit");
  const maxOps=bounded(options.maxOperations??DEFAULT_MATHEMATICAL_LINEAR_ALGEBRA_BUDGET.maxOperations,MATHEMATICAL_LINEAR_ALGEBRA_LIMITS.maxOperations,"operation limit");
  const maxChars=bounded(options.maxTraceChars??DEFAULT_MATHEMATICAL_LINEAR_ALGEBRA_BUDGET.maxTraceChars,MATHEMATICAL_LINEAR_ALGEBRA_LIMITS.maxTraceChars,"trace limit");
  let work=0,storedChars=0,operations=0;
  return {tick(n=1){if(work+n>maxWork)fail("limit","Linear algebra work limit reached.");work+=n;},
    store(op:MathematicalRowOperation){const chars=JSON.stringify(op).length;
      if(operations>=maxOps||storedChars+chars>maxChars)fail("limit","Row operation trace limit reached.");
      operations++;storedChars+=chars;},
    usage:()=>Object.freeze({work,operations,storedChars})};
}
type Budget=ReturnType<typeof budget>;
export type MathematicalLinearAlgebraUsage=Readonly<{work:number;operations:number;storedChars:number}>;
function ex(b:Budget,f:()=>MathematicalExactValue):MathematicalExactValue{
  b.tick();
  try{return canonical(f());}
  catch(e){if(e instanceof MathematicalArithmeticError&&e.code==="resource-limit")return fail("limit",e.message);throw e;}
}
function isLimit(e:unknown):e is MathematicalLinearAlgebraError{return e instanceof MathematicalLinearAlgebraError&&e.code==="limit";}
function matrix(values:readonly (readonly MathematicalExactValue[])[]):MathematicalExactMatrix{
  const rows=values.length,columns=values[0]?.length??0;shape(rows,columns);
  return Object.freeze({schemaVersion:1,type:Object.freeze({kind:"matrix",rows,columns,element:rationalType}),
    values:Object.freeze(values.map(row=>Object.freeze([...row])))});
}
function vector(values:readonly MathematicalExactValue[]):MathematicalExactVector{
  dimension(values.length);
  return Object.freeze({schemaVersion:1,type:Object.freeze({kind:"vector",length:values.length,element:rationalType}),values:Object.freeze([...values])});
}
/** Constructors validate plain exact literal arrays; no implicit floating-point or symbolic evaluation. */
export function createExactMathematicalMatrix(input:unknown):MathematicalExactMatrix{
  const rows=items(input).map(row=>items(row));
  const n=rows[0]?.length??0;shape(rows.length,n);
  if(rows.some(row=>row.length!==n))return fail("shape","Matrix is not rectangular.");
  return matrix(rows.map(row=>row.map(exactValue)));
}
export function createExactMathematicalVector(input:unknown):MathematicalExactVector{
  return vector(items(input).map(exactValue));
}
function typed(input:unknown):MathematicalType{
  try{return validateMathematicalType(input);}catch{return fail("invalid","Invalid mathematical shape descriptor.");}
}
export function validateExactMathematicalMatrix(input:unknown):MathematicalExactMatrix{
  const r=record(input,["schemaVersion","type","values"]),t=typed(r.type);
  if(r.schemaVersion!==1||t.kind!=="matrix"||t.element.domain!=="rational"||t.element.exactness!=="exact")
    return fail("invalid","Expected v1 exact rational matrix.");
  const m=createExactMathematicalMatrix(r.values);
  if(m.type.rows!==t.rows||m.type.columns!==t.columns)return fail("shape","Matrix shape descriptor does not match entries.");
  return m;
}
export function validateExactMathematicalVector(input:unknown):MathematicalExactVector{
  const r=record(input,["schemaVersion","type","values"]),t=typed(r.type);
  if(r.schemaVersion!==1||t.kind!=="vector"||t.element.domain!=="rational"||t.element.exactness!=="exact")
    return fail("invalid","Expected v1 exact rational vector.");
  const v=createExactMathematicalVector(r.values);
  if(v.type.length!==t.length)return fail("shape","Vector shape descriptor does not match entries.");
  return v;
}
function build(rows:number,columns:number,f:(i:number,j:number)=>MathematicalExactValue,b:Budget){
  shape(rows,columns);b.tick(rows*columns);
  return matrix(Array.from({length:rows},(_,i)=>Array.from({length:columns},(_,j)=>f(i,j))));
}
function identity(n:number,b:Budget){return build(n,n,(i,j)=>i===j?one:zero,b);}
export function identityMathematicalMatrix(n:number,options:MathematicalLinearAlgebraOptions={}):MathematicalExactMatrix{
  return identity(n,budget(options));
}
function square(a:MathematicalExactMatrix){
  if(a.type.rows!==a.type.columns)return fail("shape","Square matrix required.");
  return a.type.rows;
}
function matrixPair(a:unknown,c:unknown){return [validateExactMathematicalMatrix(a),validateExactMathematicalMatrix(c)] as const;}
function vectorPair(a:unknown,c:unknown){
  const x=validateExactMathematicalVector(a),y=validateExactMathematicalVector(c);
  if(x.type.length!==y.type.length)return fail("shape","Vector lengths differ.");
  return [x,y] as const;
}
function elementwise(a:unknown,c:unknown,subtract:boolean,options:MathematicalLinearAlgebraOptions){
  const [x,y]=matrixPair(a,c),b=budget(options);
  if(x.type.rows!==y.type.rows||x.type.columns!==y.type.columns)return fail("shape","Matrix shapes differ.");
  return build(x.type.rows,x.type.columns,(i,j)=>ex(b,()=>subtract?subtractExact(x.values[i][j],y.values[i][j]):addExact(x.values[i][j],y.values[i][j])),b);
}
export const addMathematicalMatrices=(a:unknown,c:unknown,options:MathematicalLinearAlgebraOptions={})=>elementwise(a,c,false,options);
export const subtractMathematicalMatrices=(a:unknown,c:unknown,options:MathematicalLinearAlgebraOptions={})=>elementwise(a,c,true,options);
export function scaleMathematicalMatrix(a:unknown,scalar:unknown,options:MathematicalLinearAlgebraOptions={}){
  const m=validateExactMathematicalMatrix(a),s=exactValue(scalar),b=budget(options);
  return build(m.type.rows,m.type.columns,(i,j)=>ex(b,()=>multiplyExact(m.values[i][j],s)),b);
}
export function transposeMathematicalMatrix(a:unknown,options:MathematicalLinearAlgebraOptions={}){
  const m=validateExactMathematicalMatrix(a);return build(m.type.columns,m.type.rows,(i,j)=>m.values[j][i],budget(options));
}
function dot(a:readonly MathematicalExactValue[],c:readonly MathematicalExactValue[],b:Budget){
  let s:MathematicalExactValue=zero;
  for(let k=0;k<a.length;k++){
    b.tick();if(!isZero(a[k])&&!isZero(c[k]))s=ex(b,()=>addExact(s,multiplyExact(a[k],c[k])));
  }
  return s;
}
function product(a:MathematicalExactMatrix,c:MathematicalExactMatrix,b:Budget){
  if(a.type.columns!==c.type.rows)return fail("shape","Matrix product has incompatible shapes.");
  return build(a.type.rows,c.type.columns,(i,j)=>dot(a.values[i],c.values.map(r=>r[j]),b),b);
}
export function multiplyMathematicalMatrices(a:unknown,c:unknown,options:MathematicalLinearAlgebraOptions={}){
  const [x,y]=matrixPair(a,c);return product(x,y,budget(options));
}
function matrixVector(a:MathematicalExactMatrix,v:MathematicalExactVector,b:Budget){
  if(a.type.columns!==v.type.length)return fail("shape","Matrix and vector shapes differ.");
  return vector(a.values.map(row=>dot(row,v.values,b)));
}
export function multiplyMathematicalMatrixVector(a:unknown,v:unknown,options:MathematicalLinearAlgebraOptions={}){
  return matrixVector(validateExactMathematicalMatrix(a),validateExactMathematicalVector(v),budget(options));
}
function vectorBinary(a:unknown,c:unknown,subtract:boolean,options:MathematicalLinearAlgebraOptions){
  const [x,y]=vectorPair(a,c),b=budget(options);
  return vector(x.values.map((v,i)=>ex(b,()=>subtract?subtractExact(v,y.values[i]):addExact(v,y.values[i]))));
}
export const addMathematicalVectors=(a:unknown,c:unknown,options:MathematicalLinearAlgebraOptions={})=>vectorBinary(a,c,false,options);
export const subtractMathematicalVectors=(a:unknown,c:unknown,options:MathematicalLinearAlgebraOptions={})=>vectorBinary(a,c,true,options);
export function scaleMathematicalVector(a:unknown,scalar:unknown,options:MathematicalLinearAlgebraOptions={}){
  const v=validateExactMathematicalVector(a),s=exactValue(scalar),b=budget(options);
  return vector(v.values.map(x=>ex(b,()=>multiplyExact(x,s))));
}
export function dotMathematicalVectors(a:unknown,c:unknown,options:MathematicalLinearAlgebraOptions={}){
  const [x,y]=vectorPair(a,c);return dot(x.values,y.values,budget(options));
}

export type MathematicalRowOperation=
  |Readonly<{kind:"swap";first:number;second:number}>
  |Readonly<{kind:"scale";row:number;factor:MathematicalExactValue}>
  |Readonly<{kind:"add";target:number;source:number;factor:MathematicalExactValue}>;
export type MathematicalRowReduction=Readonly<{
  status:"value"|"limit";form:"echelon"|"rref";source:MathematicalExactMatrix;pivotColumnLimit:number;
  matrix:MathematicalExactMatrix|null;rank:number|null;pivotColumns:readonly number[];
  operations:readonly MathematicalRowOperation[];usage:MathematicalLinearAlgebraUsage;message?:string;
}>;
type MutableRows=MathematicalExactValue[][];
function apply(rows:MutableRows,op:MathematicalRowOperation,b:Budget){
  // Compute a complete changed row before committing trace or mutating state.
  if(op.kind==="swap"){b.tick(rows[0].length);b.store(op);[rows[op.first],rows[op.second]]=[rows[op.second],rows[op.first]];}
  else if(op.kind==="scale"){
    const row=rows[op.row].map(v=>ex(b,()=>multiplyExact(v,op.factor)));
    b.store(op);rows[op.row]=row;
  }else{
    const row=rows[op.target].map((v,j)=>ex(b,()=>addExact(v,multiplyExact(op.factor,rows[op.source][j]))));
    b.store(op);rows[op.target]=row;
  }
}
function reduce(source:MathematicalExactMatrix,form:"echelon"|"rref",columnLimit:number,b:Budget):MathematicalRowReduction{
  const rows=source.values.map(r=>[...r]),ops:MathematicalRowOperation[]=[],pivots:number[]=[];
  const commit=(op:MathematicalRowOperation)=>{apply(rows,op,b);ops.push(Object.freeze(op));};
  const finish=(status:"value"|"limit",message?:string):MathematicalRowReduction=>Object.freeze({
    status,form,source,pivotColumnLimit:columnLimit,matrix:status==="value"?matrix(rows):null,rank:status==="value"?pivots.length:null,
    pivotColumns:Object.freeze(pivots),operations:Object.freeze(ops),usage:b.usage(),...(message?{message}:{})});
  try{
    let r=0;
    for(let c=0;c<columnLimit&&r<source.type.rows;c++){
      let i=r;while(i<rows.length){b.tick();if(!isZero(rows[i][c]))break;i++;}
      if(i===rows.length)continue;
      if(i!==r)commit({kind:"swap",first:r,second:i});
      const pivot=rows[r][c];
      if(form==="rref"&&!(pivot.kind==="integer"&&pivot.value==="1"))
        commit({kind:"scale",row:r,factor:ex(b,()=>divideExact(one,pivot))});
      for(let j=form==="rref"?0:r+1;j<rows.length;j++){
        b.tick();if(j===r||isZero(rows[j][c]))continue;
        const factor=ex(b,()=>negateExact(divideExact(rows[j][c],rows[r][c])));
        commit({kind:"add",target:j,source:r,factor});
      }
      pivots.push(c);r++;
    }
    return finish("value");
  }catch(e){if(!isLimit(e))throw e;return finish("limit",e.message);}
}
export function rowReduceMathematicalMatrix(a:unknown,options:MathematicalLinearAlgebraOptions&Readonly<{form?:"echelon"|"rref"}>={}){
  const m=validateExactMathematicalMatrix(a),form=options.form??"rref";
  if(form!=="rref"&&form!=="echelon")return fail("invalid","Invalid row reduction form.");
  return reduce(m,form,m.type.columns,budget(options));
}
export function rankMathematicalMatrix(a:unknown,options:MathematicalLinearAlgebraOptions={}){
  return rowReduceMathematicalMatrix(a,{...options,form:"echelon"});
}
function rowIndex(n:unknown,rows:number):number{
  if(typeof n!=="number"||!Number.isSafeInteger(n)||n<0||n>=rows)return fail("invalid","Invalid row index.");
  return n;
}
function checkedOp(input:unknown,rows:number):MathematicalRowOperation{
  const kind=input!==null&&typeof input==="object"?Object.getOwnPropertyDescriptor(input,"kind")?.value:undefined;
  if(kind==="swap"){
    const r=record(input,["kind","first","second"]),first=rowIndex(r.first,rows),second=rowIndex(r.second,rows);
    if(first===second)return fail("invalid","Swap must use distinct rows.");
    return {kind,first,second};
  }
  if(kind==="scale"){
    const r=record(input,["kind","row","factor"]),factor=exactValue(r.factor);
    if(isZero(factor))return fail("invalid","Elementary row scale must be nonzero.");
    return {kind,row:rowIndex(r.row,rows),factor};
  }
  if(kind==="add"){
    const r=record(input,["kind","target","source","factor"]),target=rowIndex(r.target,rows),source=rowIndex(r.source,rows);
    if(target===source)return fail("invalid","Row addition must use distinct rows.");
    return {kind,target,source,factor:exactValue(r.factor)};
  }
  return fail("invalid","Unknown row operation.");
}
/** Replay an exact operation prefix, including prefixes from limited reductions. */
export function replayMathematicalRowOperations(a:unknown,operations:unknown,options:MathematicalLinearAlgebraOptions={}){
  const m=validateExactMathematicalMatrix(a),rows=m.values.map(r=>[...r]),b=budget(options);
  for(const raw of items(operations,MATHEMATICAL_LINEAR_ALGEBRA_LIMITS.maxOperations))apply(rows,checkedOp(raw,rows.length),b);
  return matrix(rows);
}
export type MathematicalDeterminant=Readonly<{status:"value"|"limit";value:MathematicalExactValue|null;
  reduction:MathematicalRowReduction;usage:MathematicalLinearAlgebraUsage;message?:string}>;
export function determinantMathematicalMatrix(a:unknown,options:MathematicalLinearAlgebraOptions={}):MathematicalDeterminant{
  const m=validateExactMathematicalMatrix(a),n=square(m),b=budget(options),r=reduce(m,"echelon",n,b);
  const finish=(status:"value"|"limit",value:MathematicalExactValue|null,message?:string):MathematicalDeterminant=>Object.freeze({
    status,value,reduction:r,usage:b.usage(),...(message?{message}:{})});
  if(!r.matrix)return finish("limit",null,r.message);
  if(r.rank!==n)return finish("value",zero);
  try{
    let value:MathematicalExactValue=r.operations.filter(op=>op.kind==="swap").length%2?I("-1"):one;
    for(let i=0;i<n;i++)value=ex(b,()=>multiplyExact(value,r.matrix!.values[i][i]));
    return finish("value",value);
  }catch(e){if(!isLimit(e))throw e;return finish("limit",null,e.message);}
}
function augment(a:MathematicalExactMatrix,c:MathematicalExactMatrix,b:Budget){
  if(a.type.rows!==c.type.rows)return fail("shape","Augmented matrices require equal row counts.");
  shape(a.type.rows,a.type.columns+c.type.columns);b.tick(a.type.rows*(a.type.columns+c.type.columns));
  return matrix(a.values.map((r,i)=>[...r,...c.values[i]]));
}
function isIdentity(a:MathematicalExactMatrix,b:Budget){
  for(let i=0;i<a.type.rows;i++)for(let j=0;j<a.type.columns;j++){
    b.tick();const v=a.values[i][j];if(v.kind!=="integer"||v.value!==(i===j?"1":"0"))return false;
  }
  return true;
}
export type MathematicalMatrixInverse=Readonly<{status:"value"|"singular"|"limit";inverse:MathematicalExactMatrix|null;
  source:MathematicalExactMatrix;reduction:MathematicalRowReduction|null;verified:boolean;usage:MathematicalLinearAlgebraUsage;message?:string}>;
export function invertMathematicalMatrix(a:unknown,options:MathematicalLinearAlgebraOptions={}):MathematicalMatrixInverse{
  const m=validateExactMathematicalMatrix(a),n=square(m),b=budget(options);
  let reduction:MathematicalRowReduction|null=null;
  const finish=(status:MathematicalMatrixInverse["status"],inverse:MathematicalExactMatrix|null,message?:string):MathematicalMatrixInverse=>Object.freeze({
    status,inverse,source:m,reduction,verified:status==="value",usage:b.usage(),...(message?{message}:{})});
  try{
    reduction=reduce(augment(m,identity(n,b),b),"rref",n,b);
    if(!reduction.matrix)return finish("limit",null,reduction.message);
    if(reduction.rank!==n)return finish("singular",null,"Matrix rank is smaller than its dimension.");
    const inverse=matrix(reduction.matrix.values.map(row=>row.slice(n)));
    if(!isIdentity(product(m,inverse,b),b)||!isIdentity(product(inverse,m,b),b))throw Error("Exact inverse identity verification failed.");
    return finish("value",inverse);
  }catch(e){if(!isLimit(e))throw e;return finish("limit",null,e.message);}
}
function nullBasis(r:MathematicalRowReduction,n:number,b:Budget){
  const pivotSet=new Set(r.pivotColumns),free:number[]=[],basis:MathematicalExactVector[]=[];
  for(let c=0;c<n;c++){b.tick();if(!pivotSet.has(c))free.push(c);}
  for(const c of free){
    b.tick(n);const values:MathematicalExactValue[]=Array(n).fill(zero);values[c]=one;
    r.pivotColumns.forEach((pivot,i)=>values[pivot]=ex(b,()=>negateExact(r.matrix!.values[i][c])));
    basis.push(vector(values));
  }
  return {free:Object.freeze(free),basis:Object.freeze(basis)};
}
function verifyBasis(a:MathematicalExactMatrix,basis:readonly MathematicalExactVector[],b:Budget){
  const residuals=basis.map(v=>matrixVector(a,v,b));
  if(residuals.some(v=>!v.values.every(isZero)))throw Error("Exact nullspace residual verification failed.");
  return Object.freeze(residuals);
}
export type MathematicalNullspace=Readonly<{status:"value"|"limit";source:MathematicalExactMatrix;
  basis:readonly MathematicalExactVector[]|null;freeColumns:readonly number[]|null;residuals:readonly MathematicalExactVector[]|null;
  rank:number|null;reduction:MathematicalRowReduction;usage:MathematicalLinearAlgebraUsage;message?:string}>;
export function nullspaceMathematicalMatrix(a:unknown,options:MathematicalLinearAlgebraOptions={}):MathematicalNullspace{
  const m=validateExactMathematicalMatrix(a),b=budget(options),r=reduce(m,"rref",m.type.columns,b);
  const limit=(message?:string):MathematicalNullspace=>Object.freeze({status:"limit",source:m,basis:null,freeColumns:null,
    residuals:null,rank:null,reduction:r,usage:b.usage(),message});
  if(!r.matrix)return limit(r.message);
  try{
    const {basis,free}=nullBasis(r,m.type.columns,b),residuals=verifyBasis(m,basis,b);
    return Object.freeze({status:"value",source:m,basis,freeColumns:free,residuals,rank:r.rank,reduction:r,usage:b.usage()});
  }catch(e){if(!isLimit(e))throw e;return limit(e.message);}
}
export type MathematicalLinearSystemSolution=Readonly<{status:"unique"|"underdetermined"|"inconsistent"|"limit";
  source:MathematicalExactMatrix;rightHandSide:MathematicalExactVector;particular:MathematicalExactVector|null;
  nullspace:readonly MathematicalExactVector[]|null;freeColumns:readonly number[]|null;rank:number|null;
  augmentedRank:number|null;residual:MathematicalExactVector|null;nullspaceResiduals:readonly MathematicalExactVector[]|null;
  reduction:MathematicalRowReduction|null;message?:string;usage:MathematicalLinearAlgebraUsage}>;
export function solveMathematicalLinearSystem(a:unknown,right:unknown,options:MathematicalLinearAlgebraOptions={}):MathematicalLinearSystemSolution{
  const m=validateExactMathematicalMatrix(a),rhs=validateExactMathematicalVector(right),b=budget(options),n=m.type.columns;
  if(rhs.type.length!==m.type.rows)return fail("shape","Right-hand side length must equal matrix row count.");
  let reduction:MathematicalRowReduction|null=null;
  const limit=(message?:string):MathematicalLinearSystemSolution=>Object.freeze({status:"limit",source:m,rightHandSide:rhs,particular:null,
    nullspace:null,freeColumns:null,rank:null,augmentedRank:null,residual:null,nullspaceResiduals:null,reduction,message,usage:b.usage()});
  try{
    reduction=reduce(augment(m,matrix(rhs.values.map(v=>[v])),b),"rref",n,b);
    if(!reduction.matrix)return limit(reduction.message);
    const rank=reduction.rank!,rows=reduction.matrix.values;
    let inconsistent=false;
    for(let i=rank;i<rows.length;i++){b.tick();if(!isZero(rows[i][n]))inconsistent=true;}
    const {basis,free}=nullBasis(reduction,n,b),nullspaceResiduals=verifyBasis(m,basis,b);
    let particular:MathematicalExactVector|null=null,residual:MathematicalExactVector|null=null;
    if(!inconsistent){
      b.tick(n);const values:MathematicalExactValue[]=Array(n).fill(zero);
      reduction.pivotColumns.forEach((p,i)=>values[p]=rows[i][n]);
      particular=vector(values);
      residual=vector(matrixVector(m,particular,b).values.map((v,i)=>ex(b,()=>subtractExact(v,rhs.values[i]))));
      if(!residual.values.every(isZero))throw Error("Exact linear system residual verification failed.");
    }
    return Object.freeze({status:inconsistent?"inconsistent":rank===n?"unique":"underdetermined",source:m,rightHandSide:rhs,
      particular,nullspace:basis,freeColumns:free,rank,augmentedRank:rank+(inconsistent?1:0),residual,nullspaceResiduals,reduction,usage:b.usage()});
  }catch(e){if(!isLimit(e))throw e;return limit(e.message);}
}
