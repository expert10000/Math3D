/** Shared small dense real binary64 operations. Not a replacement for sparse or arbitrary precision solvers. */
export const MATHEMATICAL_NUMERIC_LINEAR_LIMITS = Object.freeze({ maxDimension: 64, maxCells: 4096, maxWork: 4000000, maxSweeps: 100 });
export type NumericMatrix = readonly (readonly number[])[];
export type NumericLinearOptions = Readonly<{ tolerance?: number; conditioningTolerance?: number; maxWork?: number; deadlineMs?: number; signal?: AbortSignal; shouldCancel?: () => boolean }>;
export type NumericLinearStatus = "value" | "singular" | "near-singular" | "rank-deficient" | "unconverged" | "invalid" | "unsupported" | "limit" | "cancelled";
export type NumericLinearEvidence = Readonly<{ schemaVersion: 1; precision: "binary64"; exact: false; status: NumericLinearStatus; reason: string; work: number }>;
export class NumericLinearError extends Error {
  readonly status: NumericLinearStatus;
  constructor(status: NumericLinearStatus, message: string) { super(message); this.status = status; }
}
const fail = (status: NumericLinearStatus, message: string): never => { throw new NumericLinearError(status, message); };
const finite = (x: unknown): x is number => typeof x === "number" && Number.isFinite(x);
const checked = (x: number) => finite(x) ? x : fail("unconverged", "non-finite-arithmetic");
const zeros = (m: number, n: number) => Array.from({ length: m }, () => Array<number>(n).fill(0));
const identity = (n: number) => zeros(n, n).map((r, i) => { r[i] = 1; return r; });
const maxAbs = (a: readonly number[]) => Math.max(0, ...a.map(Math.abs));
const normInf = (a: NumericMatrix) => Math.max(...a.map(r => checked(r.reduce((s, v) => s + Math.abs(v), 0))));
const norm2 = (v: readonly number[]) => checked(Math.hypot(...v));
const magnitude = (a: NumericMatrix) => Math.max(...a.map(maxAbs));
function array(input: unknown, max: number): unknown[] {
  if (!Array.isArray(input) || Object.getPrototypeOf(input) !== Array.prototype || !input.length) fail("invalid", "expected-nonempty-dense-array");
  const a = input as unknown[];
  if (a.length > max) fail("limit", "dimension-limit");
  if (Reflect.ownKeys(a).length !== a.length + 1) fail("invalid", "expected-dense-array");
  return Array.from({ length: a.length }, (_, i) => {
    const d = Object.getOwnPropertyDescriptor(a, String(i));
    if (!d || !("value" in d) || !d.enumerable) return fail("invalid", "expected-data-element");
    return d.value;
  });
}
function vector(input: unknown): number[] {
  return array(input, MATHEMATICAL_NUMERIC_LINEAR_LIMITS.maxDimension).map(x => finite(x) ? x : fail("invalid", "non-finite-entry"));
}
function matrix(input: unknown): number[][] {
  const a = array(input, MATHEMATICAL_NUMERIC_LINEAR_LIMITS.maxDimension).map(vector);
  if (a.some(r => r.length !== a[0].length)) fail("invalid", "ragged-matrix");
  if (a.length * a[0].length > MATHEMATICAL_NUMERIC_LINEAR_LIMITS.maxCells) fail("limit", "cell-limit");
  return a;
}
function square(a: NumericMatrix) { if (a.length !== a[0].length) fail("invalid", "square-matrix-required"); }
function tolerance(x: number | undefined, fallback: number) {
  const t = x ?? fallback;
  if (!finite(t) || t <= 0 || t >= 1) return fail("invalid", "invalid-tolerance");
  return t;
}
function budget(options: NumericLinearOptions) {
  const max = options.maxWork ?? MATHEMATICAL_NUMERIC_LINEAR_LIMITS.maxWork;
  if (!Number.isSafeInteger(max) || max <= 0 || max > MATHEMATICAL_NUMERIC_LINEAR_LIMITS.maxWork ||
    (options.deadlineMs !== undefined && !finite(options.deadlineMs))) fail("invalid", "invalid-budget");
  let work = 0;
  return { tick(n = 1) {
    if (options.signal?.aborted || options.shouldCancel?.()) fail("cancelled", "cancelled");
    if (options.deadlineMs !== undefined && Date.now() >= options.deadlineMs) fail("limit", "deadline");
    if (work + n > max) fail("limit", "work-budget");
    work += n;
  }, usage: () => work };
}
type Budget = ReturnType<typeof budget>;
const evidence = (status: NumericLinearStatus, reason: string, b?: Budget): NumericLinearEvidence =>
  ({ schemaVersion: 1, precision: "binary64", exact: false, status, reason, work: b?.usage() ?? 0 });
const errorEvidence = (e: unknown, b?: Budget) => e instanceof NumericLinearError ? evidence(e.status, e.message, b) : evidence("invalid", "invalid-request", b);
function dot(a: readonly number[], b: readonly number[], work?: Budget) {
  work?.tick(a.length);
  let s = 0, c = 0;
  for (let i = 0; i < a.length; i++) { const y = checked(a[i] * b[i]) - c, t = checked(s + y); c = (t - s) - y; s = t; }
  return s;
}
export function transposeNumericMatrix(input: NumericMatrix): number[][] {
  const a = matrix(input); return a[0].map((_, j) => a.map(r => r[j]));
}
export function addNumericMatrices(left: NumericMatrix, right: NumericMatrix): number[][] {
  const a = matrix(left), b = matrix(right);
  if (a.length !== b.length || a[0].length !== b[0].length) fail("invalid", "shape-mismatch");
  return a.map((r, i) => r.map((v, j) => checked(v + b[i][j])));
}
export function scaleNumericMatrix(input: NumericMatrix, factor: number): number[][] {
  const a = matrix(input); if (!finite(factor)) fail("invalid", "invalid-factor");
  return a.map(r => r.map(v => checked(v * factor)));
}
export function multiplyNumericMatrices(left: NumericMatrix, right: NumericMatrix, options: NumericLinearOptions = {}): number[][] {
  const a = matrix(left), b = transposeNumericMatrix(right), w = budget(options);
  if (a[0].length !== b[0].length) fail("invalid", "shape-mismatch");
  return a.map(r => b.map(c => dot(r, c, w)));
}
export function multiplyNumericMatrixVector(input: NumericMatrix, rhs: readonly number[], options: NumericLinearOptions = {}): number[] {
  const a = matrix(input), x = vector(rhs), w = budget(options);
  if (a[0].length !== x.length) fail("invalid", "shape-mismatch");
  return a.map(r => dot(r, x, w));
}
export function dotNumericVectors(left: readonly number[], right: readonly number[], options: NumericLinearOptions = {}): number {
  const a = vector(left), b = vector(right);
  if (a.length !== b.length) fail("invalid", "shape-mismatch");
  return dot(a, b, budget(options));
}

// Factor a globally scaled matrix to reduce overflow/underflow; P A / scale = L U.
function lu(a: number[][], w: Budget) {
  square(a); const n = a.length, scale = magnitude(a) || 1, u = a.map(r => r.map(x => x / scale)), l = identity(n);
  const permutation = Array.from({ length: n }, (_, i) => i);
  let rank = 0, swaps = 0;
  for (let k = 0; k < n; k++) {
    w.tick(n - k);
    let pivot = k;
    for (let i = k + 1; i < n; i++) if (Math.abs(u[i][k]) > Math.abs(u[pivot][k])) pivot = i;
    if (u[pivot][k] === 0) break;
    if (pivot !== k) {
      [u[pivot], u[k]] = [u[k], u[pivot]];
      [permutation[pivot], permutation[k]] = [permutation[k], permutation[pivot]];
      for (let j = 0; j < k; j++) [l[pivot][j], l[k][j]] = [l[k][j], l[pivot][j]];
      swaps++;
    }
    rank++;
    for (let i = k + 1; i < n; i++) {
      w.tick(n - k); const f = l[i][k] = u[i][k] / u[k][k]; u[i][k] = 0;
      for (let j = k + 1; j < n; j++) u[i][j] = checked(u[i][j] - f * u[k][j]);
    }
  }
  return { l, u, permutation, scale, completedPivots: rank, swaps };
}
function backsolve(r: number[][], b: readonly number[], w: Budget) {
  const n = r.length, x = Array<number>(n).fill(0);
  for (let i = n - 1; i >= 0; i--) {
    w.tick(n - i); let s = b[i]; for (let j = i + 1; j < n; j++) s = checked(s - r[i][j] * x[j]);
    x[i] = checked(s / r[i][i]);
  }
  return x;
}
function solveLU(f: ReturnType<typeof lu>, b: readonly number[], w: Budget) {
  const n = f.l.length, y = f.permutation.map(i => b[i]);
  for (let i = 0; i < n; i++) { w.tick(i + 1); for (let j = 0; j < i; j++) y[i] = checked(y[i] - f.l[i][j] * y[j]); }
  return backsolve(f.u, y, w);
}
function reciprocalCondition(n: number, norm: number, solve: (b: number[]) => number[], w: Budget) {
  // Compute inverse infinity norm from solves against the identity, not from pivot sizes alone.
  const sums = Array<number>(n).fill(0);
  try {
    for (let j = 0; j < n; j++) {
      const col = solve(Array.from({ length: n }, (_, i) => i === j ? 1 : 0));
      w.tick(n); col.forEach((v, i) => { sums[i] = checked(sums[i] + Math.abs(v)); });
    }
    return Math.min(1, (1 / Math.max(...sums)) / norm);
  } catch (e) { if (e instanceof NumericLinearError && e.status === "unconverged") return 0; throw e; }
}
function reconstructionLU(a: number[][], f: ReturnType<typeof lu>, w: Budget) {
  const n = a.length;
  const cols = transposeNumericMatrix(f.u);
  let error = 0;
  for (let i = 0; i < n; i++) {
    let row = 0; for (let j = 0; j < n; j++) row += Math.abs(dot(f.l[i], cols[j], w) - a[f.permutation[i]][j] / f.scale);
    error = Math.max(error, row);
  }
  return error / (normInf(a.map(r => r.map(v => v / f.scale))) || 1);
}
export type NumericLUResult = NumericLinearEvidence & Readonly<{
  lower: NumericMatrix | null; upper: NumericMatrix | null; permutation: readonly number[] | null; scale: number | null;
  completedPivots: number | null; swaps: number | null; reciprocalConditionEstimate: number | null; reconstructionResidual: number | null;
}>;
export function decomposeNumericLU(input: NumericMatrix, options: NumericLinearOptions = {}): NumericLUResult {
  let w: Budget | undefined;
  const empty = { lower: null, upper: null, permutation: null, scale: null, completedPivots: null, swaps: null, reciprocalConditionEstimate: null, reconstructionResidual: null };
  try {
    w = budget(options); w.tick(); const a = matrix(input), threshold = tolerance(options.conditioningTolerance, 1e-12), tol = tolerance(options.tolerance, 1e-10);
    const f = lu(a, w);
    if (f.completedPivots !== a.length) return { ...empty, ...evidence("singular", "zero-computed-pivot", w), completedPivots: f.completedPivots };
    const rcond = reciprocalCondition(a.length, normInf(a.map(r => r.map(v => v / f.scale))), b => solveLU(f, b, w!), w);
    const residual = reconstructionLU(a, f, w);
    const status = residual > tol ? "unconverged" : rcond <= threshold ? "near-singular" : "value";
    return { ...evidence(status, status === "value" ? "factor-reconstruction" : status === "near-singular" ? "small-reciprocal-condition" : "factor-residual", w),
      lower: f.l, upper: f.u, permutation: f.permutation, scale: f.scale, completedPivots: f.completedPivots, swaps: f.swaps,
      reciprocalConditionEstimate: rcond, reconstructionResidual: residual };
  } catch (e) { return { ...empty, ...errorEvidence(e, w) }; }
}
function rescaleSolution(v: number, rhsScale: number, matrixScale: number) {
  if (!v || !rhsScale) return 0;
  // Split into binary exponents so no intermediate product or quotient underflows.
  const split = (x: number) => {
    const exponent = Math.min(1023, Math.floor(Math.log2(Math.abs(x))));
    return { mantissa: x / 2 ** exponent, exponent };
  };
  const a = split(v), b = split(rhsScale), c = split(matrixScale);
  let mantissa = a.mantissa * b.mantissa / c.mantissa, exponent = a.exponent + b.exponent - c.exponent;
  if (Math.abs(mantissa) >= 2) { mantissa /= 2; exponent++; }
  if (Math.abs(mantissa) < 1) { mantissa *= 2; exponent--; }
  const value = exponent === -1075 ? (mantissa / 2) * 2 ** -1074 : mantissa * 2 ** exponent;
  if (!finite(value)) return fail("unconverged", "solution-overflow");
  return value !== 0 ? value : fail("unconverged", "solution-underflow");
}
type Residual = Readonly<{ residualNorm: number | null; relativeResidual: number | null; backwardError: number; normalResidual: number | null }>;
function residuals(a: number[][], b: number[], x: number[], w: Budget): Residual {
  // Normalize both Ax and b by a common scale using representable ratios.
  const as = magnitude(a) || 1, xs = maxAbs(x) || 1, bs = maxAbs(b);
  const m = a.map(r => r.map(v => v / as)), z = x.map(v => v / xs);
  const product = as * xs;
  let axWeight: number, bWeight: number, scale: number;
  if (!finite(product)) { axWeight = 1; bWeight = bs / as / xs; scale = Infinity; }
  else { scale = Math.max(product, bs) || 1; axWeight = product / scale; bWeight = bs / scale; }
  const normalizedB = b.map(v => bs ? v / bs * bWeight : 0);
  const r = m.map((row, i) => checked(axWeight * dot(row, z, w) - normalizedB[i]));
  const rn = norm2(r), bn = norm2(normalizedB);
  const den = norm2(m.map(norm2)) * norm2(z) * axWeight + bn;
  const gradient = transposeNumericMatrix(m).map(c => dot(c, r, w));
  const normalDen = norm2(m.map(norm2)) * (den || 1);
  const abs = rn === 0 ? 0 : rn * scale, relative = bn ? rn / bn : null;
  return { residualNorm: finite(abs) ? abs : null, relativeResidual: relative !== null && finite(relative) ? relative : null,
    backwardError: den ? rn / den : 0, normalResidual: normalDen ? norm2(gradient) / normalDen : 0 };
}
export type NumericSystemResult = NumericLinearEvidence & Readonly<{
  method: "lu" | "column-pivoted-householder-qr"; solution: readonly number[] | null; rank: number | null;
  reciprocalConditionEstimate: number | null; conditionBasis: "A-infinity" | "R-infinity"; residual: Residual | null;
}>;
export function solveNumericLinearSystem(input: NumericMatrix, rhs: readonly number[], options: NumericLinearOptions = {}): NumericSystemResult {
  let w: Budget | undefined;
  const empty = { method: "lu" as const, conditionBasis: "A-infinity" as const, solution: null, rank: null, reciprocalConditionEstimate: null, residual: null };
  try {
    w = budget(options); w.tick(); const a = matrix(input), b = vector(rhs), tol = tolerance(options.tolerance, 1e-10), threshold = tolerance(options.conditioningTolerance, 1e-12);
    square(a); if (a.length !== b.length) fail("invalid", "shape-mismatch");
    const f = lu(a, w);
    if (f.completedPivots !== a.length) return { ...empty, ...evidence("singular", "zero-computed-pivot", w) };
    const rcond = reciprocalCondition(a.length, normInf(a.map(r => r.map(v => v / f.scale))), v => solveLU(f, v, w!), w);
    const bs = maxAbs(b) || 1;
    const x = solveLU(f, b.map(v => v / bs), w).map(v => rescaleSolution(v, bs, f.scale));
    const residual = residuals(a, b, x, w);
    const status = residual.backwardError > tol ? "unconverged" : rcond <= threshold ? "near-singular" : "value";
    return { ...empty, ...evidence(status, status === "value" ? "backward-residual" : status === "near-singular" ? "small-reciprocal-condition" : "residual-tolerance", w),
      solution: x, rank: a.length, reciprocalConditionEstimate: rcond, residual };
  } catch (e) { return { ...empty, ...errorEvidence(e, w) }; }
}

// Column-pivoted thin Householder QR: A[:, permutation] / scale = Q R.
function qr(a: number[][], w: Budget, threshold: number) {
  const m = a.length, n = a[0].length; if (m < n) fail("unsupported", "underdetermined-qr");
  const scale = magnitude(a) || 1, r = a.map(row => row.map(x => x / scale)), permutation = Array.from({ length: n }, (_, i) => i);
  const reflectors: { k: number; v: number[] }[] = [];
  let rank = 0, maxDiag = 0;
  for (let k = 0; k < n; k++) {
    let pivot = k, best = -1;
    for (let j = k; j < n; j++) { w.tick(m-k); const col = norm2(r.slice(k).map(row => row[j])); if (col > best) { best = col; pivot = j; } }
    if (pivot !== k) { r.forEach(row => { [row[k], row[pivot]] = [row[pivot], row[k]]; }); [permutation[k], permutation[pivot]] = [permutation[pivot], permutation[k]]; }
    if (best === 0) break;
    const v = r.slice(k).map(row => row[k]), alpha = v[0] >= 0 ? -best : best;
    v[0] -= alpha; const vn = norm2(v); if (!vn) break; for (let i = 0; i < v.length; i++) v[i] /= vn;
    for (let j = k; j < n; j++) {
      const d = 2 * dot(v, r.slice(k).map(row => row[j]), w); w.tick(v.length);
      v.forEach((x, i) => { r[k+i][j] = checked(r[k+i][j] - d*x); });
    }
    r[k][k] = alpha; for (let i = k+1; i < m; i++) r[i][k] = 0;
    reflectors.push({ k, v }); maxDiag = Math.max(maxDiag, best);
    if (best > threshold * maxDiag) rank++;
  }
  const q = zeros(m, n); for (let i = 0; i < n; i++) q[i][i] = 1;
  for (const { k, v } of [...reflectors].reverse()) for (let j=0; j<n; j++) {
    const d = 2 * dot(v, q.slice(k).map(row => row[j]), w); w.tick(v.length);
    v.forEach((x,i) => { q[k+i][j] = checked(q[k+i][j] - d*x); });
  }
  return { q, r: r.slice(0,n), permutation, scale, rank, nonzeroPivots: reflectors.length };
}
function qrDiagnostics(a: number[][], f: ReturnType<typeof qr>, w: Budget) {
  const cols = transposeNumericMatrix(f.r), qcols = transposeNumericMatrix(f.q);
  let reconstruction = 0, orthogonality = 0;
  for (let i=0;i<a.length;i++) {
    let row=0; for (let j=0;j<cols.length;j++) row += Math.abs(dot(f.q[i],cols[j],w)-a[i][f.permutation[j]]/f.scale);
    reconstruction = Math.max(reconstruction,row);
  }
  for (let i=0;i<qcols.length;i++) for (let j=0;j<qcols.length;j++) orthogonality = Math.max(orthogonality,Math.abs(dot(qcols[i],qcols[j],w)-(i===j?1:0)));
  return { reconstructionResidual: reconstruction/(normInf(a.map(row=>row.map(v=>v/f.scale)))||1), orthogonalityResidual: orthogonality };
}
export type NumericQRResult = NumericLinearEvidence & Readonly<{ q: NumericMatrix | null; r: NumericMatrix | null; permutation: readonly number[] | null; scale: number | null;
  rank: number | null; reciprocalConditionEstimate: number | null; reconstructionResidual: number | null; orthogonalityResidual: number | null }>;
export function decomposeNumericQR(input: NumericMatrix, options: NumericLinearOptions = {}): NumericQRResult {
  let w: Budget | undefined;
  const empty = { q:null,r:null,permutation:null,scale:null,rank:null,reciprocalConditionEstimate:null,reconstructionResidual:null,orthogonalityResidual:null };
  try {
    w=budget(options); w.tick(); const a=matrix(input), threshold=tolerance(options.conditioningTolerance,1e-12), tol=tolerance(options.tolerance,1e-10);
    const f=qr(a,w,threshold), diagnostics=qrDiagnostics(a,f,w);
    const rcond=f.nonzeroPivots===f.r.length?reciprocalCondition(f.r.length,normInf(f.r),b=>backsolve(f.r,b,w!),w):0;
    const status=diagnostics.reconstructionResidual>tol||diagnostics.orthogonalityResidual>tol?"unconverged":f.nonzeroPivots<f.r.length?"rank-deficient":f.rank<f.r.length||rcond<=threshold?"near-singular":"value";
    return {...evidence(status,status==="value"?"factor-and-orthogonality-residual":status,w),q:f.q,r:f.r,permutation:f.permutation,scale:f.scale,rank:f.rank,reciprocalConditionEstimate:rcond,...diagnostics};
  } catch(e){return {...empty,...errorEvidence(e,w)};}
}
export function solveNumericLeastSquares(input: NumericMatrix, rhs: readonly number[], options: NumericLinearOptions = {}): NumericSystemResult {
  let w: Budget | undefined;
  const empty={method:"column-pivoted-householder-qr" as const,conditionBasis:"R-infinity" as const,solution:null,rank:null,reciprocalConditionEstimate:null,residual:null};
  try {
    w=budget(options); w.tick(); const a=matrix(input), b=vector(rhs), threshold=tolerance(options.conditioningTolerance,1e-12), tol=tolerance(options.tolerance,1e-10);
    if(a.length!==b.length) fail("invalid","shape-mismatch");
    const f=qr(a,w,threshold), n=f.r.length;
    if(f.rank<n) return {...empty,...evidence("rank-deficient","numerical-rank-deficient",w),rank:f.rank};
    const rcond=reciprocalCondition(n,normInf(f.r),v=>backsolve(f.r,v,w!),w);
    const bs=maxAbs(b)||1, normalized=b.map(v=>v/bs), y=transposeNumericMatrix(f.q).map(c=>dot(c,normalized,w));
    const z=backsolve(f.r,y,w).map(v=>rescaleSolution(v,bs,f.scale)), x=Array<number>(n).fill(0);
    f.permutation.forEach((p,i)=>{x[p]=z[i];});
    const residual=residuals(a,b,x,w);
    const status=residual.normalResidual!>tol?"unconverged":rcond<=threshold?"near-singular":"value";
    return {...empty,...evidence(status,status==="value"?"normal-equation-residual":status,w),solution:x,rank:f.rank,reciprocalConditionEstimate:rcond,residual};
  }catch(e){return {...empty,...errorEvidence(e,w)};}
}

export type NumericEigenpair = Readonly<{ eigenvalue: number; eigenvector: readonly number[]; relativeResidual: number }>;
export type NumericSymmetricEigenResult = NumericLinearEvidence & Readonly<{
  eigenpairs: readonly NumericEigenpair[] | null; sweeps: number; offDiagonalResidual: number | null; orthogonalityResidual: number | null;
}>;
/** Cyclic Jacobi rotations for real symmetric matrices; verify against the original scaled matrix. */
export function symmetricNumericEigenpairs(input: NumericMatrix, options: NumericLinearOptions & { maxSweeps?: number } = {}): NumericSymmetricEigenResult {
  let w: Budget | undefined, sweeps = 0;
  const empty = { eigenpairs: null, offDiagonalResidual: null, orthogonalityResidual: null };
  try {
    w=budget(options); w.tick(); const a=matrix(input); square(a);
    const n=a.length, tol=tolerance(options.tolerance,1e-10), maxSweeps=options.maxSweeps??50;
    if(!Number.isSafeInteger(maxSweeps)||maxSweeps<1||maxSweeps>MATHEMATICAL_NUMERIC_LINEAR_LIMITS.maxSweeps) fail("invalid","invalid-sweep-limit");
    // No implicit symmetrization: a near-symmetric input is a different mathematical problem.
    if(a.some((row,i)=>row.some((v,j)=>v!==a[j][i]))) fail("unsupported","symmetric-matrix-required");
    const scale=magnitude(a)||1, original=a.map(row=>row.map(v=>v/scale)), d=original.map(row=>[...row]), v=identity(n), norm=norm2(original.map(norm2))||1;
    const off=()=>{w!.tick(n*n);return norm2(d.map((row,i)=>norm2(row.map((x,j)=>i===j?0:x))))/norm;};
    let offdiag=off();
    while(offdiag>tol && sweeps<maxSweeps){
      for(let p=0;p<n-1;p++)for(let q=p+1;q<n;q++){
        w.tick(); const apq=d[p][q];
        if(apq===0)continue;
        // Stable tan(theta): avoid squaring huge ratios for nearly diagonal entries.
        const delta=(d[q][q]-d[p][p])/2;
        const t=delta===0?1:Math.sign(delta)*Math.sign(apq)*(Math.abs(apq)/(Math.abs(delta)+Math.hypot(delta,apq)));
        const c=1/Math.hypot(1,t), s=t*c;
        d[p][p]=checked(d[p][p]-t*apq); d[q][q]=checked(d[q][q]+t*apq); d[p][q]=d[q][p]=0;
        w.tick(n*2);
        for(let k=0;k<n;k++){
          if(k!==p&&k!==q){
            const x=d[k][p],y=d[k][q]; d[k][p]=d[p][k]=checked(c*x-s*y);d[k][q]=d[q][k]=checked(s*x+c*y);
          }
          const x=v[k][p],y=v[k][q];v[k][p]=checked(c*x-s*y);v[k][q]=checked(s*x+c*y);
        }
      }
      sweeps++;offdiag=off();
    }
    const pairs=d.map((row,i)=>{
      const x=v.map(r=>r[i]); const pivot=x.reduce((j,z,k)=>Math.abs(z)>Math.abs(x[j])?k:j,0);
      if(x[pivot]<0)x.forEach((z,k)=>{x[k]=-z;});
      const eigenvalue=checked(row[i]*scale), lambda=eigenvalue/scale;
      const residual=norm2(original.map((r,j)=>dot(r,x,w)-lambda*x[j]))/norm;
      return {eigenvalue,eigenvector:x,relativeResidual:residual};
    }).sort((a,b)=>a.eigenvalue-b.eigenvalue);
    let ortho=0;
    for(let i=0;i<n;i++)for(let j=0;j<n;j++)ortho=Math.max(ortho,Math.abs(dot(pairs[i].eigenvector,pairs[j].eigenvector,w)-(i===j?1:0)));
    const converged=offdiag<=tol&&ortho<=tol&&pairs.every(p=>p.relativeResidual<=tol);
    return {...evidence(converged?"value":"unconverged",converged?"eigenpair-and-orthogonality-residual":"eigenpair-residual-or-sweep-limit",w),
      eigenpairs:pairs,sweeps,offDiagonalResidual:offdiag,orthogonalityResidual:ortho};
  }catch(e){return {...empty,...errorEvidence(e,w),sweeps};}
}

/** Truncated thin SVD. The positive spectrum of the symmetric dilation gives
 * singular triplets without squaring the condition number in AᵀA. */
export function numericSvd(input: NumericMatrix, options: NumericLinearOptions & { rankTolerance?: number } = {}) {
  let w: Budget | undefined;
  try {
    w = budget(options);
    const a = matrix(input), m = a.length, n = a[0].length;
    if (m + n > 32) fail("limit", "svd-dilation-limit");
    const rankTolerance = tolerance(options.rankTolerance, 1e-10);
    if (rankTolerance < 1e-13) fail("unsupported", "rank-threshold-below-jacobi-resolution");
    const scale = magnitude(a) || 1, block = zeros(m+n, m+n);
    a.forEach((row,i) => row.forEach((v,j) => { block[i][m+j] = block[m+j][i] = v/scale; }));
    const e = symmetricNumericEigenpairs(block, { ...options, tolerance: 1e-14 });
    w.tick(e.work);
    if (e.status !== "value" || !e.eigenpairs) return { ...evidence(e.status,e.reason,w), decomposition: null };
    const spectrum = [...e.eigenpairs].reverse().slice(0, Math.min(m,n));
    const cutoff = rankTolerance * spectrum[0].eigenvalue;
    const unit = (v: number[]) => { const length = norm2(v); return v.map(x => checked(x/length)); };
    const kept = spectrum.filter(p => p.eigenvalue > cutoff);
    const left = kept.map(p => unit(p.eigenvector.slice(0,m)));
    const right = kept.map(p => unit(p.eigenvector.slice(m)));
    const orthogonality = (q: number[][]) => Math.max(0,...q.flatMap((v,i) =>
      q.map((u,j) => Math.abs(dot(v,u,w) - Number(i===j)))));
    const errors = a.flatMap((row,i) => row.map((v,j) => v/scale -
      dot(kept.map((p,k) => p.eigenvalue * left[k][i]),right.map(r => r[j]),w)));
    const reconstructionResidual = norm2(errors)/(norm2(a.flat().map(x => x/scale)) || 1);
    const orthogonalityResidual = Math.max(orthogonality(left),orthogonality(right));
    const singularValues = kept.map(p => checked(p.eigenvalue*scale));
    if (singularValues.some(v => v===0) || orthogonalityResidual > tolerance(options.tolerance,1e-8) ||
        reconstructionResidual > Math.sqrt(spectrum.length)*rankTolerance + 1e-12)
      return { ...evidence("unconverged","svd-residual-or-resolution",w), decomposition: null };
    return { ...evidence("value","truncated-jacobi-svd",w), decomposition: {
      left, right, singularValues, numericalRank: kept.length, rankTolerance,
      absoluteThreshold: checked(cutoff*scale), reconstructionResidual, orthogonalityResidual,
      conditionEstimate: kept.length===spectrum.length ? kept[0].eigenvalue/kept[kept.length-1].eigenvalue : null
    }};
  } catch (e) { return { ...errorEvidence(e,w), decomposition: null }; }
}
