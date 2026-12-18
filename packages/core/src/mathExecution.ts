import type { Method, Provider, Request } from "./mathExecutionTypes";
export type { Method, Provider, Request } from "./mathExecutionTypes";

// Q[x] in ascending powers, or rectangular matrices over Q. No source text crosses IPC.
const common = ["differentiate", "simplify", "factor", "rank", "determinant"] as const;
export const capabilities = {
  native: [...common, "inverse", "rationalRoots", "derivativeGcd", "quadrature", "integrate", "expand", "limit"],
  sage: [...common, "inverse", "rationalRoots", "derivativeGcd", "integrate", "limit", "expand"],
  python: [...common, "inverse", "rationalRoots", "derivativeGcd", "evaluate", "eigenvalues", "integrate", "expand", "limit", "evaluate50", "singularValues", "quadrature", "root", "minimum", "interpolate", "ode"],
  wolfram: [...common, "inverse", "rationalRoots", "derivativeGcd", "fullSimplify", "expand", "integrate", "limit", "solve"],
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
  return ["rank", "determinant", "inverse", "eigenvalues", "singularValues"].includes(method);
}
export function rational(x: unknown, digits = 12): x is string {
  return typeof x === "string" && x.length <= digits * 2 + 2 &&
    /^-?(0|[1-9]\d*)(\/[1-9]\d*)?$/.test(x) && x.split("/").every(s => s.replace("-", "").length <= digits);
}
export function validRequest(provider: Provider, r: Request) {
  if (!r || typeof r.method !== "string" || !supported(provider, r.method) ||
      !["positive","real"].includes(r.domain) || Object.keys(r).some(k => !["method","domain","rows","outer","digits","point"].includes(k)) ||
      !Array.isArray(r.rows) || !Array.isArray(r.rows[0])) return false;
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
