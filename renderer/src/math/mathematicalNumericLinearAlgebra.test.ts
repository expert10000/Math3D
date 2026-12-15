import { describe, expect, it } from "vitest";
import {
  addNumericMatrices, scaleNumericMatrix, transposeNumericMatrix, multiplyNumericMatrices, multiplyNumericMatrixVector, dotNumericVectors,
  decomposeNumericLU, solveNumericLinearSystem, decomposeNumericQR, solveNumericLeastSquares, symmetricNumericEigenpairs,
  createExactMathematicalMatrix, createExactMathematicalVector, solveMathematicalLinearSystem, makeExactInteger, makeExactRational, compareNumericLinearSystemWithExact
} from "@math3d/core";
const close = (actual: readonly number[], expected: readonly number[], digits = 10) => {
  expect(actual).toHaveLength(expected.length); actual.forEach((v,i)=>expect(v).toBeCloseTo(expected[i],digits));
};
const closeMatrix = (actual: readonly (readonly number[])[], expected: readonly (readonly number[])[]) => {
  expect(actual).toHaveLength(expected.length); actual.forEach((r,i)=>close(r,expected[i]));
};
describe("MK-C04 dense numerical matrix operations",()=>{
  it("adds, transposes, scales, multiplies and dots without mutating inputs",()=>{
    const a=Object.freeze([Object.freeze([1,2]),Object.freeze([3,4])]),b=[[2,0],[1,2]];
    expect(addNumericMatrices(a,b)).toEqual([[3,2],[4,6]]);
    expect(scaleNumericMatrix(a,2)).toEqual([[2,4],[6,8]]);
    expect(transposeNumericMatrix(a)).toEqual([[1,3],[2,4]]);
    expect(multiplyNumericMatrices(a,b)).toEqual([[4,4],[10,8]]);
    expect(multiplyNumericMatrixVector(a,[1,2])).toEqual([5,11]);
    expect(dotNumericVectors([1,2],[3,4])).toBe(11);
    expect(a).toEqual([[1,2],[3,4]]);
  });
  it("rejects malformed, sparse, incompatible and nonfinite inputs",()=>{
    expect(()=>multiplyNumericMatrices([[1,2]],[[1]])).toThrow(/shape/);
    expect(()=>transposeNumericMatrix([[1],[1,2]])).toThrow(/ragged/);
    expect(()=>scaleNumericMatrix([[Infinity]],1)).toThrow(/non-finite/);
    expect(()=>transposeNumericMatrix([Array(2)])).toThrow(/dense/);
    expect(()=>multiplyNumericMatrices([[1e308]],[[1e308]])).toThrow(/non-finite/);
    expect(()=>dotNumericVectors([1,2],[1,2],{maxWork:1})).toThrow(/budget/);
  });
});
describe("MK-C04 partial-pivot LU",()=>{
  it("reconstructs the scaled permuted matrix and solves a pivot-required system",()=>{
    const a=[[0,2,1],[1,1,1],[2,1,0]],x=[1,2,3],b=multiplyNumericMatrixVector(a,x);
    const f=decomposeNumericLU(a);
    expect(f.status).toBe("value");expect(f.swaps).toBeGreaterThan(0);
    closeMatrix(multiplyNumericMatrices(f.lower!,f.upper!),f.permutation!.map(i=>a[i].map(v=>v/f.scale!)));
    expect(f.reconstructionResidual).toBeLessThan(1e-10);
    const r=solveNumericLinearSystem(a,b);
    expect(r.status).toBe("value");close(r.solution!,x);expect(r.residual!.relativeResidual).toBeLessThan(1e-10);
  });
  it.each([[[[3,1],[1,2]]],[[[0,2],[4,1]]],[[[4,1,2],[0,3,-1],[1,0,2]]]])("agrees with B06 exact rational solve for integer fixture %j",(a)=>{
    const x=a.map((_,i)=>i+1), b=multiplyNumericMatrixVector(a,x);
    const exact=solveMathematicalLinearSystem(createExactMathematicalMatrix(a.map(row=>row.map(v=>makeExactInteger(String(v))))),
      createExactMathematicalVector(b.map(v=>makeExactInteger(String(v)))));
    expect(exact.status).toBe("unique");
    const numeric=solveNumericLinearSystem(a,b);expect(numeric.status).toBe("value");
    const reference=exact.particular!.values.map(v=>v.kind==="integer"?Number(v.value):Number(v.numerator)/Number(v.denominator));
    close(numeric.solution!,reference);expect(numeric.residual!.relativeResidual).toBeLessThanOrEqual(1e-10);
  });
  it("solves a fractional B06 reference and identifies singular and near singular",()=>{
    const a=[[2,1],[1,3]], b=[1,1];
    close(solveNumericLinearSystem(a,b).solution!,[2/5,1/5]);
    expect(solveNumericLinearSystem([[1,2],[2,4]],[1,2])).toMatchObject({status:"singular",solution:null});
    const near=solveNumericLinearSystem([[1,0],[0,1e-14]],[1,1e-14]);
    expect(near.status).toBe("near-singular");expect(near.reciprocalConditionEstimate).toBeLessThan(1e-12);
    expect(decomposeNumericLU([[1,1],[1,1]]).status).toBe("singular");
  });
  it("exposes a bounded B06 comparison without promoting approximate inputs",()=>{
    const a=createExactMathematicalMatrix([[makeExactInteger("2"),makeExactInteger("1")],[makeExactInteger("1"),makeExactInteger("3")]]);
    const b=createExactMathematicalVector([makeExactInteger("1"),makeExactInteger("1")]);
    const r=compareNumericLinearSystemWithExact(a,b);
    expect(r.status).toBe("compared");expect(r.exactStatus).toBe("unique");
    expect(r.exactSolution?.values).toEqual([makeExactRational("2","5"),makeExactRational("1","5")]);
    expect(r.maximumAbsoluteDifference).toBeLessThan(1e-12);
    expect(compareNumericLinearSystemWithExact(a,b,{maxWork:1}).status).toBe("unavailable");
  });
  it("supports uniform scaling, zero RHS, and subnormal systems",()=>{
    for(const scale of [1e-200,1e200,Number.MIN_VALUE]){
      const r=solveNumericLinearSystem([[scale,0],[0,scale]],[scale,scale]);
      expect(r.status).toBe("value");close(r.solution!,[1,1]);
    }
    const zero=solveNumericLinearSystem([[2,0],[0,3]],[0,0]);expect(zero.status).toBe("value");expect(zero.solution).toEqual([0,0]);expect(zero.residual!.backwardError).toBe(0);
  });
  it("enforces work, cancellation, deadline, and dimension limits",()=>{
    expect(solveNumericLinearSystem([[2,1],[1,2]],[1,1],{maxWork:1}).status).toBe("limit");
    expect(solveNumericLinearSystem([[1]],[1],{shouldCancel:()=>true}).status).toBe("cancelled");
    expect(decomposeNumericLU([[1]],{deadlineMs:0}).status).toBe("limit");
    expect(solveNumericLinearSystem([[1,2]],[1]).status).toBe("invalid");
    expect(decomposeNumericLU(Array.from({length:65},()=>[1])).status).toBe("limit");
  });
});
describe("MK-C04 column-pivoted Householder QR",()=>{
  it("reconstructs rectangular matrices and verifies thin orthogonality",()=>{
    const a=[[1,3],[1,2],[1,4],[1,5]],f=decomposeNumericQR(a);
    expect(f.status).toBe("value");expect(f.permutation).toEqual([1,0]);
    closeMatrix(multiplyNumericMatrices(f.q!,f.r!),a.map(row=>f.permutation!.map(j=>row[j]/f.scale!)));
    closeMatrix(multiplyNumericMatrices(transposeNumericMatrix(f.q!),f.q!),[[1,0],[0,1]]);
    expect(f.reconstructionResidual).toBeLessThan(1e-10);expect(f.orthogonalityResidual).toBeLessThan(1e-10);
  });
  it("fits noisy overdetermined data and reports nonzero data residual but small normal residual",()=>{
    const r=solveNumericLeastSquares([[1,0],[1,1],[1,2]],[1,2,2]);
    expect(r.status).toBe("value");close(r.solution!,[7/6,1/2]);
    expect(r.residual!.residualNorm).toBeCloseTo(Math.sqrt(1/6),10);
    expect(r.residual!.normalResidual).toBeLessThan(1e-10);
  });
  it("does not produce a unique answer for rank-deficient or underdetermined input",()=>{
    expect(solveNumericLeastSquares([[1,2],[2,4],[3,6]],[1,2,3])).toMatchObject({status:"rank-deficient",solution:null,rank:1});
    expect(solveNumericLeastSquares([[1,2]],[1])).toMatchObject({status:"unsupported",solution:null});
    expect(solveNumericLeastSquares([[1,0],[0,1e-14]],[1,1])).toMatchObject({status:"rank-deficient",solution:null});
  });
  it("handles zero matrices and budget exhaustion",()=>{
    expect(decomposeNumericQR([[0,0],[0,0],[0,0]])).toMatchObject({status:"rank-deficient",rank:0});
    expect(solveNumericLeastSquares([[1,2],[3,4]],[1,1],{maxWork:2}).status).toBe("limit");
  });
});
describe("MK-C04 symmetric Jacobi eigenpairs",()=>{
  it("returns sorted eigenvalues, verified eigenvectors and orthogonality",()=>{
    const a=[[2,1,0],[1,2,0],[0,0,5]],r=symmetricNumericEigenpairs(a);
    expect(r.status).toBe("value");close(r.eigenpairs!.map(p=>p.eigenvalue),[1,3,5]);
    for(const p of r.eigenpairs!){close(multiplyNumericMatrixVector(a,p.eigenvector),p.eigenvector.map(x=>x*p.eigenvalue));expect(p.relativeResidual).toBeLessThanOrEqual(1e-10);}
    expect(r.orthogonalityResidual).toBeLessThanOrEqual(1e-10);
  });
  it("handles dense, repeated, zero and scaled spectra",()=>{
    for(const a of [[[3,-1,2],[-1,4,0],[2,0,1]],[[2,0],[0,2]],[[0,0],[0,0]],[[1e200,2e199],[2e199,1e200]]]){
      const r=symmetricNumericEigenpairs(a);expect(r.status).toBe("value");
      expect(r.eigenpairs!.every(p=>p.relativeResidual<=1e-10)).toBe(true);
      expect(r.orthogonalityResidual).toBeLessThanOrEqual(1e-10);
    }
  });
  it("reports unresolved sweeps, nonsymmetric inputs and cancellation",()=>{
    expect(symmetricNumericEigenpairs([[3,-1,2],[-1,4,0],[2,0,1]],{maxSweeps:1,tolerance:1e-14}).status).toBe("unconverged");
    expect(symmetricNumericEigenpairs([[1,2],[1,1]]).status).toBe("unsupported");
    expect(symmetricNumericEigenpairs([[1]],{shouldCancel:()=>true}).status).toBe("cancelled");
  });
});
