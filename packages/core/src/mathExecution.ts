import type { Method, Provider, Request } from "./mathExecutionTypes";
export type { Method, Provider, Request } from "./mathExecutionTypes";

// Q[x] in ascending powers, or rectangular matrices over Q. No source text crosses IPC.
const common = ["differentiate", "simplify", "factor", "rank", "determinant"] as const;
type WolframProfile={method:Method;input:string;domain:"real or positive"|"Q"|"real";
  output:string;cost:"polynomial"|"matrix"|"symbolic";example:string;exact:true};
const poly=(method:Method,output:string,example:string,input="Q[x], degree ≤12"):WolframProfile=>
  ({method,input,domain:"real or positive",output,example,cost:"polynomial",exact:true});
const matrix=(method:Method,output:string,square=true):WolframProfile=>
  ({method,input:(square?"Square ":"")+"rational matrix ≤8×8",domain:"Q",output,example:"2 1;1 2",cost:"matrix",exact:true});
export const wolframProfiles:readonly WolframProfile[]=[
  poly("differentiate","coefficients or chain rule","sin(x^2)","Polynomial or sin, cos, exp of a polynomial"),
  poly("simplify","reduced expression","sqrt(x^2)","Polynomial or square root of its square"),
  poly("fullSimplify","conditional branch","sqrt(x^2)","Polynomial or square root of its square"),
  poly("expand","coefficients","(x+1)^3"),
  poly("factor","factors over Q","x^2-1"),
  poly("integrate","primitive with zero constant","x^3-3*x"),
  poly("limit","right limit at zero","1+x"),
  poly("rationalRoots","distinct rational roots","x^2-1"),
  poly("derivativeGcd","monic gcd with derivative","(x-1)^2"),
  {...poly("solve","isolated real solution set with multiplicities","x^2-2"),cost:"symbolic"},
  {...poly("integral01","definite integral on [0,1]","x^2"),domain:"real"},
  {...poly("linearCases","conditions, ranks and solution sets","a*x=b","Fixed family a*x=b"),domain:"real",cost:"symbolic"},
  matrix("rowReduce","reduced row echelon form",false),
  matrix("rank","integer rank",false),matrix("determinant","rational determinant"),matrix("inverse","checked inverse")
];
export const capabilities = {
  native: [...common, "inverse", "rationalRoots", "derivativeGcd", "quadrature", "integrate", "expand", "limit"],
  sage: [...common, "inverse", "rationalRoots", "derivativeGcd", "integrate", "limit", "expand"],
  python: [...common, "inverse", "rationalRoots", "derivativeGcd", "evaluate", "eigenvalues", "integrate", "expand", "limit", "evaluate50", "singularValues", "quadrature", "root", "minimum", "interpolate", "ode"],
  wolfram: wolframProfiles.map(profile=>profile.method),
} as const satisfies Record<Provider, readonly Method[]>;
export type Runtime = { available: boolean; version: string; reason?: string; checkedAt?: number; elapsedMs?: number };
export type MathBridge = {
  probe(provider: Provider, policy?:unknown): Promise<Runtime>;
  run(provider: Provider, id: string, request: Request, policy?:unknown): Promise<unknown>;
  cancel(id: string): Promise<void>;
};
export function supported(provider: Provider, method: Method) {
  return Object.prototype.hasOwnProperty.call(capabilities, provider) && (capabilities[provider] as readonly string[]).includes(method);
}
export function matrixMethod(method: Method) {
  return ["rank", "determinant", "inverse", "rowReduce", "eigenvalues", "singularValues"].includes(method);
}
export function rational(x: unknown, digits = 12): x is string {
  return typeof x === "string" && x.length <= digits * 2 + 2 &&
    /^-?(0|[1-9]\d*)(\/[1-9]\d*)?$/.test(x) && x.split("/").every(s => s.replace("-", "").length <= digits);
}
export function validRequest(provider: Provider, r: Request) {
  if (!r || typeof r.method !== "string" || !supported(provider, r.method) ||
      !["positive","real"].includes(r.domain) || Object.keys(r).some(k => !["method","domain","rows","outer","digits","point"].includes(k)) ||
      !Array.isArray(r.rows)) return false;
  if(r.method==="linearCases")return r.domain==="real"&&r.rows.length===0&&Object.keys(r.rows).length===0&&Object.keys(r).length===3;
  if(!Array.isArray(r.rows[0])||(r.method==="integral01"&&r.domain!=="real"))return false;
  if (r.method === "evaluate") {
    const digits = r.digits ?? 50, point = r.point ?? "1/2";
    if (!Number.isInteger(digits) || digits < 16 || digits > 150 || !rational(point) ||
        (r.domain === "positive" && BigInt(point.split("/")[0]) <= 0n)) return false;
  } else if (r.digits !== undefined || r.point !== undefined) return false;
  if (r.outer !== undefined && !(r.method === "differentiate" && ["sin","cos","exp"].includes(r.outer)) &&
      !(["simplify","fullSimplify"].includes(r.method) && r.outer === "sqrtSquare")) return false;
  const n = r.rows[0].length;
  if (!n || n > 13 || r.rows.length > 8 || Object.keys(r.rows).length !== r.rows.length || r.rows.some(row => !Array.isArray(row) ||
      row.length !== n || Object.keys(row).length !== n || !row.every(x => rational(x)))) return false;
  if (r.method === "eigenvalues") return n === r.rows.length &&
    r.rows.every((row,i) => row.every((c,j) => c === r.rows[j][i]));
  if (matrixMethod(r.method)) return n <= 8 && (!["determinant","inverse"].includes(r.method) || n === r.rows.length);
  if (n > 1 && /^-?0(\/|$)/.test(r.rows[0][n-1])) return false;
  if (r.outer && n === 1 && r.outer !== "sqrtSquare") return false;
  return r.rows.length === 1 && n <= 13 && !(["factor", "solve", "rationalRoots", "derivativeGcd"].includes(r.method) && n === 1);
}
