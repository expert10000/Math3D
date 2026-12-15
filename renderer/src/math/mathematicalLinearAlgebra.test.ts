import {describe,it,expect} from "vitest";
import {createExactMathematicalMatrix as matrix,createExactMathematicalVector as vector,
  validateExactMathematicalMatrix as validateMatrix,validateExactMathematicalVector as validateVector,
  addMathematicalMatrices as add,subtractMathematicalMatrices as subtract,multiplyMathematicalMatrices as multiply,
  transposeMathematicalMatrix as transpose,scaleMathematicalMatrix as scale,identityMathematicalMatrix as identity,
  addMathematicalVectors as vadd,subtractMathematicalVectors as vsubtract,scaleMathematicalVector as vscale,
  dotMathematicalVectors as dot,multiplyMathematicalMatrixVector as mv,rowReduceMathematicalMatrix as reduce,
  replayMathematicalRowOperations as replay,rankMathematicalMatrix as rank,determinantMathematicalMatrix as det,
  invertMathematicalMatrix as inverse,nullspaceMathematicalMatrix as nullspace,solveMathematicalLinearSystem as solve,
  MathematicalLinearAlgebraError,type MathematicalRowOperation} from "../../../packages/core/src/mathematicalLinearAlgebra";
import {makeExactInteger as I,makeExactRational as Q,addExact,multiplyExact} from "../../../packages/core/src/mathematicalExactArithmetic";
import {validateMathematicalType} from "../../../packages/core/src/mathematicalTypes";
const M=(entries:number[][])=>matrix(entries.map(row=>row.map(v=>I(String(v)))));
const V=(entries:number[])=>vector(entries.map(v=>I(String(v))));
function error(f:()=>unknown,code:MathematicalLinearAlgebraError["code"]){
  try{f();throw Error("Expected an exact linear algebra error");}catch(e){expect(e).toBeInstanceOf(MathematicalLinearAlgebraError);expect(e).toHaveProperty("code",code);}
}
describe("MK-B06 exact typed matrix and vector construction",()=>{
  it("uses A03 rational-exact shape types, canonical entries and immutable values",()=>{
    const m=matrix([[I("1"),Q("4","2")],[Q("1","3"),I("0")]]);
    expect(m.type).toEqual({kind:"matrix",rows:2,columns:2,element:{kind:"scalar",domain:"rational",exactness:"exact"}});
    expect(validateMathematicalType(m.type)).toEqual(m.type);
    expect(m.values[0][1]).toEqual(I("2"));expect(validateMatrix(JSON.parse(JSON.stringify(m)))).toEqual(m);
    expect(Object.isFrozen(m)).toBe(true);expect(Object.isFrozen(m.type.element)).toBe(true);expect(Object.isFrozen(m.values[0])).toBe(true);
    const v=V([1,2,3]);expect(validateMathematicalType(v.type)).toEqual(v.type);expect(validateVector(v)).toEqual(v);
  });
  it("detaches inputs and rejects ragged, empty, missing and accessor-backed values",()=>{
    const values=[[I("1")]];const m=matrix(values);values[0][0]=I("2");expect(m).toEqual(M([[1]]));
    error(()=>matrix([[I("1")],[I("1"),I("2")]]),"shape");error(()=>matrix([]),"shape");error(()=>matrix([[]]),"shape");
    error(()=>vector([]),"shape");error(()=>vector(Array(2)),"invalid");
    error(()=>matrix([Object.defineProperty([I("1")],"0",{get(){throw Error("getter executed");},enumerable:true})]),"invalid");
    error(()=>matrix([[{kind:"integer",value:"01"}]]),"invalid");
  });
  it("rejects approximate, symbolic and complex entries explicitly",()=>{
    for(const node of [{kind:"decimal",value:"1.2"},{kind:"symbol",id:"x"},{kind:"complex",real:I("1"),imaginary:I("2")}]){
      error(()=>matrix([[node]]),"unsupported");error(()=>vector([node]),"unsupported");
    }
    error(()=>vector([2]),"unsupported");
  });
  it("validates type, dimensions and wire structure instead of trusting declarations",()=>{
    const m=M([[1,2]]),v=V([1,2]);
    error(()=>validateMatrix({...m,type:{...m.type,columns:1}}),"shape");
    error(()=>validateVector({...v,type:{...v.type,length:1}}),"shape");
    error(()=>validateMatrix({...m,type:{...m.type,element:{kind:"scalar",domain:"integer",exactness:"exact"}}}),"invalid");
    error(()=>validateMatrix({...m,extra:true}),"invalid");
    error(()=>validateVector({...v,schemaVersion:2}),"invalid");
  });
  it("enforces dimension and aggregate cell limits",()=>{
    error(()=>matrix(Array.from({length:65},()=>[I("1")])),"limit");
    error(()=>matrix(Array.from({length:64},()=>Array(64).fill(I("1")))),"limit");
    error(()=>identity(46),"limit");
  });
});
describe("MK-B06 matrix and vector arithmetic",()=>{
  it("adds, subtracts and scales matrices exactly",()=>{
    const a=matrix([[Q("1","2"),I("2")],[I("0"),I("3")]]),b=M([[1,3],[2,-1]]);
    expect(add(a,b)).toEqual(matrix([[Q("3","2"),I("5")],[I("2"),I("2")]]));
    expect(subtract(add(a,b),b)).toEqual(a);
    expect(scale(a,I("2"))).toEqual(M([[1,4],[0,6]]));
  });
  it("multiplies rectangular matrices and transposes without implicit reordering",()=>{
    const a=M([[1,2,3],[4,5,6]]),b=M([[1,2],[3,4],[5,6]]);
    expect(multiply(a,b)).toEqual(M([[22,28],[49,64]]));expect(transpose(a)).toEqual(M([[1,4],[2,5],[3,6]]));
    expect(transpose(multiply(a,b))).toEqual(multiply(transpose(b),transpose(a)));
  });
  it("computes exact dot, vector sum/difference, scaling and matrix-vector product",()=>{
    const a=vector([Q("1","2"),I("2")]),b=V([2,3]);
    expect(dot(a,b)).toEqual(I("7"));expect(vadd(a,b)).toEqual(vector([Q("5","2"),I("5")]));
    expect(vsubtract(vadd(a,b),b)).toEqual(a);expect(vscale(a,I("2"))).toEqual(V([1,4]));
    expect(mv(M([[2,1],[0,3]]),a)).toEqual(V([3,6]));
  });
  it("preserves integers beyond IEEE-754 precision",()=>{
    const a=matrix([[I("9007199254740993")]]),b=M([[2]]);
    expect(multiply(a,b).values[0][0]).toEqual(I("18014398509481986"));
  });
  it("rejects incompatible shapes across arithmetic and system APIs",()=>{
    error(()=>add(M([[1,2]]),M([[1],[2]])),"shape");
    error(()=>multiply(M([[1,2]]),M([[1,2]])),"shape");
    error(()=>dot(V([1]),V([1,2])),"shape");error(()=>mv(M([[1,2]]),V([1])),"shape");
    error(()=>det(M([[1,2]])),"shape");error(()=>inverse(M([[1,2]])),"shape");
    error(()=>solve(M([[1],[2]]),V([1])),"shape");
  });
  it("returns typed limit errors instead of rounded arithmetic",()=>{
    error(()=>multiply(M([[1,2]]),M([[1],[2]]),{maxWork:1}),"limit");
    error(()=>multiply(matrix([[I("9".repeat(256))]]),M([[2]])),"limit");
    error(()=>identity(2,{maxWork:0}),"invalid");
  });
});
describe("MK-B06 deterministic row elimination and replay",()=>{
  it("computes echelon form using swaps and additions without scaling",()=>{
    const a=M([[0,2],[3,4]]),r=reduce(a,{form:"echelon"});
    expect(r.status).toBe("value");expect(r.matrix).toEqual(M([[3,4],[0,2]]));expect(r.rank).toBe(2);
    expect(r.operations).toEqual([{kind:"swap",first:0,second:1}]);expect(replay(a,r.operations)).toEqual(r.matrix);
  });
  it("computes RREF, pivot columns and deterministic elementary row history",()=>{
    const a=M([[0,2,4],[2,4,6],[1,2,3]]),r=reduce(a);
    expect(r.status).toBe("value");expect(r.matrix).toEqual(M([[1,0,-1],[0,1,2],[0,0,0]]));
    expect(r.rank).toBe(2);expect(r.pivotColumns).toEqual([0,1]);
    expect(r.operations.map(o=>o.kind)).toContain("swap");expect(r.operations.map(o=>o.kind)).toContain("scale");
    expect(r.operations.map(o=>o.kind)).toContain("add");
    expect(replay(r.source,JSON.parse(JSON.stringify(r.operations)))).toEqual(r.matrix);
    expect(reduce(a)).toEqual(r);expect(Object.isFrozen(r.operations[0])).toBe(true);
    expect(reduce(r.matrix).operations).toEqual([]);
  });
  it("handles skipped pivot columns and non-square rank",()=>{
    const a=M([[0,1,2,3],[0,2,4,6],[0,0,0,1]]);
    const r=reduce(a);expect(r.pivotColumns).toEqual([1,3]);expect(r.rank).toBe(2);
    expect(r.matrix).toEqual(M([[0,1,2,0],[0,0,0,1],[0,0,0,0]]));
    expect(rank(a).rank).toBe(2);expect(rank(M([[0,0],[0,0]])).rank).toBe(0);
  });
  it("rejects malformed or non-elementary row trace entries on replay",()=>{
    const a=identity(2);
    for(const op of [{kind:"swap",first:0,second:0},{kind:"swap",first:0,second:2},{kind:"scale",row:0,factor:I("0")},
      {kind:"add",target:0,source:0,factor:I("1")},{kind:"swap",first:0,second:1,extra:1}]){
      error(()=>replay(a,[op]),"invalid");
    }
    error(()=>replay(a,[{kind:"scale",row:0,factor:{kind:"decimal",value:"1.2"}}]),"unsupported");
  });
  it("returns only an atomic replayable prefix under work, operation and trace caps",()=>{
    const a=M([[1,2,3],[4,5,7],[1,0,2]]),complete=reduce(a);
    for(const options of [{maxWork:1},{maxOperations:1},{maxTraceChars:1},{maxWork:8},{maxWork:20}]){
      const r=reduce(a,options);expect(r.status).toBe("limit");expect(r.matrix).toBeNull();expect(r.rank).toBeNull();
      expect(r.operations).toEqual(complete.operations.slice(0,r.operations.length));
      expect(replay(a,r.operations)).toEqual(replay(a,complete.operations.slice(0,r.operations.length)));
    }
  });
  it("stops atomically on exact coefficient overflow during a row operation",()=>{
    const large=I("9".repeat(256)),a=matrix([[I("1"),large],[large,I("0")]]);
    const r=reduce(a);
    expect(r.status).toBe("limit");expect(r.rank).toBeNull();expect(r.operations).toEqual([]);
    expect(replay(a,r.operations)).toEqual(a);
  });
  it("verifies every operation prefix against independent row arithmetic",()=>{
    const a=M([[2,1,3],[3,2,1],[1,1,2]]),r=reduce(a);
    let rows=a.values.map(row=>[...row]);
    function independent(op:MathematicalRowOperation){
      if(op.kind==="swap"){[rows[op.first],rows[op.second]]=[rows[op.second],rows[op.first]];}
      else if(op.kind==="scale")rows[op.row]=rows[op.row].map(v=>multiplyExact(v,op.factor));
      else rows[op.target]=rows[op.target].map((v,i)=>addExact(v,multiplyExact(op.factor,rows[op.source][i])));
    }
    r.operations.forEach((op,i)=>{independent(op);expect(replay(a,r.operations.slice(0,i+1))).toEqual(matrix(rows));});
    expect(matrix(rows)).toEqual(r.matrix);
  });
});
describe("MK-B06 determinants and inverses",()=>{
  it("verifies the roadmap matrix determinant and exact inverse on both sides",()=>{
    const a=M([[1,2],[3,4]]),d=det(a),r=inverse(a);
    expect(d.status).toBe("value");expect(d.value).toEqual(I("-2"));
    expect(r.status).toBe("value");expect(r.verified).toBe(true);
    expect(r.inverse).toEqual(matrix([[I("-2"),I("1")],[Q("3","2"),Q("-1","2")]]));
    expect(multiply(a,r.inverse)).toEqual(identity(2));expect(multiply(r.inverse,a)).toEqual(identity(2));
    expect(replay(r.reduction!.source,r.reduction!.operations)).toEqual(r.reduction!.matrix);
  });
  it("handles determinant sign changes, triangular, rational and singular matrices",()=>{
    expect(det(M([[0,1],[1,0]])).value).toEqual(I("-1"));
    expect(det(M([[2,3,7],[0,-3,4],[0,0,5]])).value).toEqual(I("-30"));
    expect(det(matrix([[Q("1","2"),I("1")],[I("0"),Q("2","3")]])).value).toEqual(Q("1","3"));
    expect(det(M([[1,2],[2,4]])).value).toEqual(I("0"));
    expect(inverse(M([[1,2],[2,4]]))).toMatchObject({status:"singular",inverse:null,verified:false});
  });
  it("handles one-dimensional inverses and limits before or after row reduction",()=>{
    expect(inverse(M([[4]])).inverse).toEqual(matrix([[Q("1","4")]]));
    expect(inverse(M([[0]])).status).toBe("singular");
    expect(det(M([[2]]),{maxWork:1})).toMatchObject({status:"limit",value:null});
    expect(inverse(M([[1,2],[3,4]]),{maxWork:1})).toMatchObject({status:"limit",inverse:null,verified:false});
    expect(inverse(identity(40))).toMatchObject({status:"limit",inverse:null});
  });
  it("matches an independent exact 2x2 determinant across a generated corpus",()=>{
    for(let i=-2;i<=2;i++)for(let j=-2;j<=2;j++){
      const a=M([[i,2],[3,j]]),expected=I(String(i*j-6)),result=det(a);
      expect(result.value).toEqual(expected);
      if(expected.value!=="0"){const r=inverse(a);expect(r.status).toBe("value");expect(multiply(a,r.inverse)).toEqual(identity(2));}
    }
  });
  it("verifies determinant multiplicativity and independent 3x3 expansion",()=>{
    const a=M([[1,2,3],[0,4,5],[1,0,6]]),b=M([[2,0,1],[1,3,0],[0,1,1]]);
    expect(det(a).value).toEqual(I("22"));expect(det(b).value).toEqual(I("7"));
    expect(det(multiply(a,b)).value).toEqual(I("154"));
  });
});
describe("MK-B06 exact linear systems and nullspace",()=>{
  it("solves a full rank square system and computes exact zero residual",()=>{
    const a=M([[1,2],[3,4]]),r=solve(a,V([5,11]));
    expect(r.status).toBe("unique");expect(r.particular).toEqual(V([1,2]));expect(r.rank).toBe(2);expect(r.augmentedRank).toBe(2);
    expect(r.residual).toEqual(V([0,0]));expect(r.nullspace).toEqual([]);expect(r.freeColumns).toEqual([]);
  });
  it("returns a rational particular solution in an overdetermined consistent system",()=>{
    const a=M([[2,0],[0,3],[2,3]]),r=solve(a,V([1,1,2]));
    expect(r.status).toBe("unique");expect(r.particular).toEqual(vector([Q("1","2"),Q("1","3")]));
    expect(r.residual).toEqual(V([0,0,0]));
  });
  it("classifies underdetermined systems with a particular solution and a complete nullspace basis",()=>{
    const a=M([[1,2,3],[2,4,6]]),rhs=V([4,8]),r=solve(a,rhs);
    expect(r.status).toBe("underdetermined");expect(r.rank).toBe(1);expect(r.augmentedRank).toBe(1);
    expect(r.particular).toEqual(V([4,0,0]));expect(r.nullspace).toEqual([V([-2,1,0]),V([-3,0,1])]);expect(r.freeColumns).toEqual([1,2]);
    expect(r.residual).toEqual(V([0,0]));expect(r.nullspaceResiduals).toEqual([V([0,0]),V([0,0])]);
    const sample=vadd(r.particular,vadd(vscale(r.nullspace![0],I("3")),vscale(r.nullspace![1],I("-7"))));
    expect(mv(a,sample)).toEqual(rhs);
  });
  it("reports inconsistency without a spurious particular solution",()=>{
    const a=M([[1,2],[2,4]]),r=solve(a,V([1,3]));
    expect(r).toMatchObject({status:"inconsistent",particular:null,residual:null,rank:1,augmentedRank:2});
    expect(r.nullspace).toEqual([V([-2,1])]);expect(r.nullspaceResiduals).toEqual([V([0,0])]);
  });
  it("handles zero coefficient matrices and zero/nonzero right sides",()=>{
    const a=M([[0,0,0],[0,0,0]]),r=solve(a,V([0,0]));
    expect(r.status).toBe("underdetermined");expect(r.particular).toEqual(V([0,0,0]));
    expect(r.nullspace).toEqual([V([1,0,0]),V([0,1,0]),V([0,0,1])]);
    expect(solve(a,V([0,1])).status).toBe("inconsistent");
  });
  it("verifies rank-nullity and exact kernel residuals for rectangular matrices",()=>{
    const matrices=[M([[1,2,3],[2,4,6]]),M([[0,1,3],[1,0,2],[1,1,5]]),identity(3),M([[0,0]])];
    for(const a of matrices){
      const r=nullspace(a);expect(r.status).toBe("value");expect(r.rank!+r.basis!.length).toBe(a.type.columns);
      for(const v of r.basis!)expect(mv(a,v)).toEqual(V(Array(a.type.rows).fill(0)));
      expect(r.reduction.rank).toBe(r.rank);
    }
  });
  it("checks nullspace basis independence by rank and preserves the exact affine solution family",()=>{
    const a=M([[0,2,4,1],[0,4,8,2]]),r=solve(a,V([5,10]));
    expect(r.status).toBe("underdetermined");expect(r.freeColumns).toEqual([0,2,3]);
    const basis=transpose(matrix(r.nullspace!.map(v=>v.values)));
    expect(rank(basis).rank).toBe(r.nullspace!.length);
    expect(mv(a,r.particular)).toEqual(V([5,10]));
  });
  it("does not publish unverified outputs if work runs out after completed elimination",()=>{
    const a=M([[1,2],[3,4]]),rhs=V([5,11]),goodInverse=inverse(a),goodSolve=solve(a,rhs);
    const limitedInverse=inverse(a,{maxWork:goodInverse.reduction!.usage.work});
    expect(limitedInverse.reduction?.status).toBe("value");
    expect(limitedInverse).toMatchObject({status:"limit",inverse:null,verified:false});
    const limitedSolve=solve(a,rhs,{maxWork:goodSolve.reduction!.usage.work});
    expect(limitedSolve.reduction?.status).toBe("value");
    expect(limitedSolve).toMatchObject({status:"limit",particular:null,residual:null});
  });
  it("does not claim a solution or basis before reduction and residual verification complete",()=>{
    expect(solve(M([[1,2],[3,4]]),V([5,11]),{maxWork:1})).toMatchObject({status:"limit",particular:null,rank:null,residual:null});
    expect(nullspace(M([[1,2,3]]),{maxWork:1})).toMatchObject({status:"limit",basis:null,rank:null});
    expect(solve(matrix([Array(64).fill(I("1"))]),V([1]))).toMatchObject({status:"limit",particular:null});
  });
  it("verifies sampled consistent generated systems against exact residuals",()=>{
    for(let i=-2;i<=2;i++)for(let j=-2;j<=2;j++){
      const a=M([[i,2,1],[j,1,2],[i+j,3,3]]),rhs=mv(a,V([1,-2,3])),r=solve(a,rhs);
      expect(r.status).toBe("underdetermined");expect(r.residual).toEqual(V([0,0,0]));
      expect(r.rank!+r.nullspace!.length).toBe(3);for(const v of r.nullspace!)expect(mv(a,v)).toEqual(V([0,0,0]));
    }
  });
});
