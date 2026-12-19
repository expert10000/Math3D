import {checkWolframResult} from "./wolframSolutions";
import { subtractExact, addExact, multiplyExact, compareExact, makeExactRational, structuralHash,
  type MathematicalExactValue as Q } from "@math3d/core";
import { rational, type Request } from "@math3d/core/mathExecution";
import type { normalizeOutput } from "./mathProviders";

export type Verdict = "proven" | "certified" | "numerical-agreement" | "discrepant" | "inconclusive" | "unchecked" | "unavailable";
export type Check = { schemaVersion: 1; status: Verdict; rule: string; detail: string; residual?: number; tolerance?: number };
export function check(status: Verdict, rule: string, detail: string): Check {
  return { schemaVersion: 1, status, rule, detail };
}
const exact = (ok: boolean, rule: string, detail: string) => check(ok ? "proven" : "discrepant", rule, detail);
function q(value: string) {
  if (!rational(value, 256)) throw Error("Expected an exact rational");
  const [a,b="1"] = value.split("/");
  return makeExactRational(a,b);
}
const zero = q("0"), one = q("1");
const equal = (a: Q,b: Q) => {
  return compareExact(a,b) === 0;
};
function row(v: unknown): Q[] {
  if (!Array.isArray(v) || !v.length || v.length > 64) throw Error("Invalid vector");
  return v.map(q);
}
function same(a: Q[], b: Q[]) {
  return Array.from({length: Math.max(a.length,b.length)}, (_,i) => equal(a[i] ?? zero,b[i] ?? zero)).every(Boolean);
}
function product(a: Q[], b: Q[]) {
  const c = Array<Q>(a.length+b.length-1).fill(zero);
  a.forEach((v,i) => b.forEach((w,j) => { c[i+j] = addExact(c[i+j],multiplyExact(v,w)); }));
  return c;
}
export function matrixCheck(a: string[][], b: string[][], target: "identity" | "zero"): Check {
  const rule = target === "identity" ? "A · B = I" : "∂k · ∂(k+1) = 0";
  try {
    if (!a.length || !b.length || a.length > 64 || b.length > 64 ||
        a.some(r=>r.length!==b.length) || b.some(r=>r.length!==b[0].length) ||
        (target==="identity" && (a.length!==b.length || b[0].length!==a.length))) throw Error();
    const left=a.map(row), right=b.map(row);
    for(let i=0;i<left.length;i++) for(let j=0;j<right[0].length;j++) {
      const entry=left[i].reduce<Q>((sum,v,k)=>addExact(sum,multiplyExact(v,right[k][j])),zero);
      if(!equal(entry,target==="identity" && i===j ? one : zero)) return exact(false,rule,"Failed at row "+(i+1)+", column "+(j+1));
    }
    return exact(true,rule,"Every entry checked over Q.");
  } catch { return check("inconclusive",rule,"Incompatible shapes, invalid entries or arithmetic limit."); }
}
export function numericCheck(actual: number, expected: number, tolerance: number, rule: string): Check {
  const residual = Math.abs(actual-expected);
  if (![actual,expected,tolerance,residual].every(Number.isFinite) || tolerance < 0)
    return check("inconclusive",rule,"Invalid numerical comparison.");
  return {...check(residual <= tolerance ? "numerical-agreement" : "discrepant",rule,
    "Absolute residual compared with the stated tolerance."), residual, tolerance};
}
export function eigenCheck(a:number[][], v:number[], lambda:number, tolerance=1e-9): Check {
  const rule="‖Av − λv‖∞ / ‖v‖∞";
  if (!v.length || v.length>256 || a.length!==v.length || a.some(r=>r.length!==v.length) ||
      !v.every(Number.isFinite) || v.every(x=>x===0)) return check("inconclusive",rule,"Expected a nonzero vector and square matrix.");
  const residual=Math.max(...a.map((r,i)=>Math.abs(r.reduce((s,x,j)=>s+x*v[j],0)-lambda*v[i])));
  return numericCheck(residual/Math.max(...v.map(Math.abs)),0,tolerance,rule);
}
// Angle defect on the six triangles around a vertex of a regular periodic torus grid.
export function torusCheck(n=64): Check {
  if (!Number.isInteger(n) || n<12 || n>512) return check("inconclusive","Torus","Select 12–512 subdivisions.");
  const h=2*Math.PI/n;
  function estimate(step:number) {
    const ring=[[1,0],[1,1],[0,1],[-1,0],[-1,-1],[0,-1]].map(([i,j])=>{
      const r=3+Math.cos(j*step);
      return [r*Math.cos(i*step)-4,r*Math.sin(i*step),Math.sin(j*step)];
    });
    let area=0, angle=0;
    ring.forEach((a,i)=>{
      const b=ring[(i+1)%6], cross=Math.hypot(a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]);
      area+=cross/6;
      angle+=Math.atan2(cross,a.reduce((s,x,j)=>s+x*b[j],0));
    });
    return (2*Math.PI-angle)/area;
  }
  const coarse=estimate(h), fine=estimate(h/2);
  const result=numericCheck(fine,1/4,Math.max(1e-10,Math.abs(fine-coarse)/2),"Torus Gaussian curvature");
  return {...result,detail:"R=3, r=1, outer equator. K=¼. Angle defect / barycentric area at "+n+" and "+2*n+
    " subdivisions gives "+coarse+" and "+fine+". Tolerance is half the refinement change with a 10⁻¹⁰ floor, an empirical estimate."};
}

// Q matrices in the broker profile have at most eight rows and columns.
// Expand minors by their first row and memoize subdeterminants, independent
// of the provider's row reduction or pivot ordering.
function verifyMatrixScalar(matrix:string[][], value:string, method:"rank"|"determinant") {
  const m=matrix.length,n=matrix[0].length;
  if(!m||m>8||!n||n>8||matrix.some(r=>r.length!==n)||(method==="determinant"&&m!==n))throw Error();
  const a=matrix.map(row);
  const memo=new Map<number,Q>();
  function det(rows:number,cols:number):Q {
    if(!rows)return one;
    const key=(rows<<8)|cols;
    const saved=memo.get(key);
    if(saved)return saved;
    const i=31-Math.clz32(rows&-rows);
    let sum:Q=zero,negative=false;
    for(let j=0;j<n;j++)if(cols&(1<<j)){
      if(!equal(a[i][j],zero)){
        const term=multiplyExact(a[i][j],det(rows^(1<<i),cols^(1<<j)));
        sum=negative?subtractExact(sum,term):addExact(sum,term);
      }
      negative=!negative;
    }
    memo.set(key,sum);
    return sum;
  }
  if(method==="determinant")return exact(equal(det((1<<m)-1,(1<<n)-1),q(value)),"Determinant","Exact cofactor expansion over Q.");
  const masks=Array.from({length:1<<Math.max(m,n)},(_,i)=>i);
  const size=masks.map(x=>x.toString(2).replaceAll("0","").length);
  for(let k=Math.min(m,n);k>0;k--) {
    const cols=masks.filter(c=>c<(1<<n)&&size[c]===k);
    for(const r of masks)if(r<(1<<m)&&size[r]===k)
      for(const c of cols)if(!equal(det(r,c),zero))return exact(String(k)===value,"Rank","Largest nonzero minor has order "+k+".");
  }
  return exact(value==="0","Rank","All entries vanish.");
}

type Output = ReturnType<typeof normalizeOutput>;
export function verifyMath(r: Request, output: Output): Check {
  const rule=r.method+" · "+r.domain;
  try {
    const v=output.value;
    if(r.method==="linearCases"||r.method==="rowReduce"||r.method==="integral01"||
       (r.method==="solve"&&output.kind==="solution-set")){
      const verified=checkWolframResult(r,v);
      return exact(verified.kind===output.kind,rule,verified.detail);
    }
    if (r.method==="determinant" || r.method==="rank") return verifyMatrixScalar(r.rows,v as string,r.method);
    if (r.method==="inverse") return matrixCheck(r.rows,v as string[][],"identity");
    const a=row(r.rows[0]);
    if (r.method==="factor") {
      if (!Array.isArray(v) || v.length<2 || v.length>13) throw Error();
      const factors=(v as string[][]).map(row);
      return exact(factors[0].length===1 && factors.slice(1).every(f=>f.length>1) &&
        same(factors.reduce(product),a),rule,"Product reconstruction in Q[x]. Irreducibility is not tested.");
    }
    if (r.method==="differentiate") {
      const expr=v as {factor:string; multiplier:string[]; argument:string[]};
      const sign=r.outer==="cos"?-1:1;
      const derivative=a.slice(1).map((c,i)=>multiplyExact(c,q(String(sign*(i+1)))));
      const outerOk=!r.outer || (same(row(expr.argument),a) && expr.factor===(r.outer==="sin"?"cos":r.outer==="cos"?"sin":"exp"));
      return exact(outerOk && same(derivative,row(r.outer?expr.multiplier:v)),rule,"Coefficient identity bᵢ = (i+1)aᵢ₊₁ with the outer chain rule.");
    }
    if (r.method==="integrate") {
      const primitive=row(v);
      return exact(equal(primitive[0],zero) && same(primitive.slice(1).map((c,i)=>multiplyExact(c,q(String(i+1)))),a),rule,"Differentiate the primitive and check its zero constant.");
    }
    if (r.outer==="sqrtSquare") {
      const expr=v as {operator:string;argument:string[]};
      if (!same(row(expr.argument),a)) return exact(false,rule,"Argument changed.");
      if (expr.operator==="abs") return exact(true,rule,"√(p²) = |p| on the real domain.");
      const sign=expr.operator==="identity"?1:expr.operator==="negate"?-1:0;
      if (sign && r.rows[0].every((c,i)=>equal(a[i],zero) ||
          ((r.domain==="positive" || i%2===0) && (c.startsWith("-")?-1:1)===sign)))
        return exact(true,rule,"Every nonzero term has the required sign on the selected domain.");
      return check("inconclusive",rule,"A sign proof is required before removing the absolute value.");
    }
    if (["expand","simplify","fullSimplify"].includes(r.method)) return exact(same(a,row(v)),rule,"Canonical coefficients compared over Q.");
    if (r.method==="limit") return exact(equal(a[0],q(v as string)),rule,"Continuity at zero from the right.");
    if (r.method==="solve" || r.method==="rationalRoots") {
      const roots=(v as string[]).map(q);
      const valid=roots.every(x=>(r.domain!=="positive" || BigInt(x.numerator)>0n) &&
        equal(a.reduceRight<Q>((s,c)=>addExact(multiplyExact(s,x),c),zero),zero));
      if (!valid) return exact(false,rule,"Substitution or domain failed.");
      if (new Set(roots.map(x=>x.numerator+"/"+x.denominator)).size===a.length-1 && roots.length===a.length-1)
        return exact(true,rule,"Distinct valid roots attain the degree bound.");
      return check("inconclusive",rule,"All supplied roots pass substitution. Completeness is unresolved.");
    }
    if (r.method==="quadrature" || r.method==="root") {
      const coeff=r.rows[0].map(c=>Number(q(c).numerator)/Number(q(c).denominator));
      if (r.method==="root") return numericCheck(coeff.reduceRight((s,c)=>s*Number(v)+c,0),0,1e-9,rule);
      const integral=coeff.reduce((s,c,i)=>s+c/(i+1),0);
      return numericCheck((v as number[])[0],integral,1e-9*Math.max(1,Math.abs(integral)),rule);
    }
    return check("unchecked",rule,"No independent checker registered for this operation.");
  } catch { return check("inconclusive",rule,"Malformed data or arithmetic limit."); }
}
export function verificationRecord(request: Request, output: Output, jobId: string) {
  return {jobId,inputHash:structuralHash(request),outputHash:structuralHash(output),check:verifyMath(request,output)};
}

// Keep checks separate from primary output history so removing a run does not erase a discrepancy.
type Evidence = ReturnType<typeof verificationRecord> & { backendId:string; backendVersion:string };
const evidenceKey="math3d.verification.v1";
export function retainChecks(store:Storage, entries:Evidence[]) {
  const raw=store.getItem(evidenceKey) ?? "[]";
  if(raw.length>250000) throw Error("Verification history exceeds its size limit.");
  const old=JSON.parse(raw);
  if(!Array.isArray(old)) throw Error("Unreadable verification history.");
  const ids=new Set(entries.map(e=>e.jobId));
  const next=JSON.stringify([...entries,...old.filter(e=>!ids.has(e.jobId))].slice(0,100));
  if(next.length>250000) throw Error("Verification history full.");
  store.setItem(evidenceKey,next);
}
