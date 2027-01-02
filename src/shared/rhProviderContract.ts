export type RHPrecisionDigits = 24 | 50 | 80 | 120;
export type RHRectangleBounds = readonly [string, string, string, string];

export type RHProviderRequest =
  | { kind: "point"; sigma: string; t: string; digits: RHPrecisionDigits }
  | { kind: "grid"; bounds: RHRectangleBounds; digits: RHPrecisionDigits; size: number }
  | { kind: "rectangle"; bounds: RHRectangleBounds; bits: number; refinements: number };

export type RHProviderReply =
  | { status: "returned"; receipt: unknown }
  | { status: "unavailable" | "cancelled" | "failure"; reason: string };

export type RHProviderBridge = {
  run(request: RHProviderRequest): Promise<RHProviderReply>;
  cancel(): Promise<void>;
};

const exact = (value: unknown): value is string => typeof value === "string" && value.length <= 96 &&
  /^[+-]?(?:\d+\s*\/\s*[+-]?\d+|(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d{1,3})?)$/.test(value);
const decimal = (value: unknown): value is string => typeof value === "string" && value.length <= 40 &&
  /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(value);
const bounds = (value: unknown, literal: (item: unknown) => boolean): value is RHRectangleBounds =>
  Array.isArray(value) && value.length === 4 && value.every(literal);

export function rhProviderCommand(request: RHProviderRequest): { file: string; args: string[] } | null {
  if (!request || typeof request !== "object") return null;
  if (request.kind === "rectangle") {
    if (!bounds(request.bounds, decimal) || ![96, 128, 192, 256].includes(request.bits) ||
        !Number.isInteger(request.refinements) || request.refinements < 0 || request.refinements > 6) return null;
    return { file: "rh-rectangle-evidence.py", args: [
      "--bits", String(request.bits), "--refine", String(request.refinements), "--bounds", ...request.bounds,
    ] };
  }
  if (![24, 50, 80, 120].includes(request.digits)) return null;
  const args = ["--digits", String(request.digits)];
  if (request.kind === "point" && exact(request.sigma) && exact(request.t))
    return { file: "rh-precision-probe.py", args: [...args, "--", request.sigma, request.t] };
  if (request.kind === "grid" && bounds(request.bounds, exact) && Number.isInteger(request.size) && request.size >= 2 && request.size <= 17)
    return { file: "rh-precision-probe.py", args: [...args, "--size", String(request.size), "--grid-bounds=" + JSON.stringify(request.bounds)] };
  return null;
}
