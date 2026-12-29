import { parseSessionProgram, type SyntaxNode } from "./languageParser";
import { constant } from "./nativePlotSyntax";
import type { ScientificValue } from "./languageValues";
import { C } from "./complexArithmetic";
import { RH_BINARY_BITS, rhComplexPower, rhRealPower, type RHSample } from "./rhPowers";
import { rhDirichletTerm, rhPartialSums } from "./rhDirichlet";
import { rhEta, rhZeta } from "./rhZeta";
import { rhHardy, rhScanHardy } from "./rhHardy";
import { rhEulerProduct, rhPrimeFunctions } from "./rhPrimes";
import { rhSymmetry } from "./rhSymmetry";

export const rhStudyCommands = new Map<string, [string, string, number]>([
  ["M3DRealPower", ["a,b", "2,3", 2]],
  ["M3DComplexPower", ["{a,b},{x,y},k", "{-1,0},{1/2,0},0", 3]],
  ["M3DDirichletTerm", ["n,{sigma,t}", "2,{1,Pi/Log[2]}", 2]],
  ["M3DDirichletPartialSum", ["n,{sigma,t}", "3,{2,0}", 2]],
  ["M3DDirichletEta", ["{sigma,t},n", "{1,0},100", 2]],
  ["M3DZeta", ["{sigma,t},budget", "{2,0},100", 2]],
  ["M3DHardyZ", ["t,budget", "14,100", 2]],
  ["M3DZetaZeroCandidate", ["lo,hi,intervals,budget", "12,28,128,300", 4]],
  ["M3DEulerProduct", ["{sigma,t},cutoff", "{2,0},10", 2]],
  ["M3DZetaSymmetry", ["{sigma,t},budget", "{0.4,3},300", 2]],
  ["M3DPrimeChebyshev", ["x", "10", 1]],
]);

export function rhStudyCommand(source: string, signal?: AbortSignal): ScientificValue {
  const parsed = parseSessionProgram(source);
  const n = parsed.root.args[0];
  if (parsed.root.args.length !== 1 || n.kind !== "call" || rhStudyCommands.get(n.text)?.[2] !== n.args.length)
    throw Error("Expected one registered RH study command.");
  const coordinate = (node: SyntaxNode) => constant(parsed.tokens
    .filter(token => token.start >= node.span.start && token.end <= node.span.end).map(token => token.text));
  const pair = (node: SyntaxNode) => {
    if (node.kind !== "list" || node.args.length !== 2) throw Error("Expected a pair of finite real coordinates.");
    return C(coordinate(node.args[0]), coordinate(node.args[1]));
  };
  const [a, b, k, work] = n.args;
  let data: unknown;
  let sample: RHSample | null;
  if (n.text === "M3DRealPower") {
    const result = rhRealPower(coordinate(a), source.slice(b.span.start, b.span.end));
    data = result;
    sample = result.sample;
  } else if (n.text === "M3DComplexPower") {
    sample = rhComplexPower(pair(a), pair(b), coordinate(k));
    data = sample;
  } else if (n.text === "M3DDirichletTerm") {
    sample = rhDirichletTerm(coordinate(a), pair(b));
    data = sample;
  } else if (n.text === "M3DDirichletEta") {
    const point = pair(a);
    const eta = rhEta(point);
    const partial = rhPartialSums(point, coordinate(b), { alternating: true, signal });
    data = { ...eta, partialStatus: partial.status, selected: partial.rows.at(-1) ?? null };
    sample = partial.result;
  } else if (n.text === "M3DZeta") {
    const result = rhZeta(pair(a), { budget: coordinate(b), signal });
    data = result;
    sample = result.sample;
  } else if (n.text === "M3DHardyZ") {
    const result = rhHardy(coordinate(a), coordinate(b));
    data = result;
    sample = result.hardy;
  } else if (n.text === "M3DZetaZeroCandidate") {
    const scan = rhScanHardy(coordinate(a), coordinate(b), coordinate(k), coordinate(work));
    return { kind: "Scientific", head: n.text, precision: "binary64", data: scan,
      display: scan.candidates.length + " numerical candidates in " + scan.intervals + " intervals",
      evidence: { provider: "math3d-native", binaryBits: RH_BINARY_BITS, method: "hardy-numerical-bisection-v1", source } };
  } else if (n.text === "M3DEulerProduct") {
    const result = rhEulerProduct(pair(a), coordinate(b));
    const { rows, ...summary } = result;
    data = { ...summary, last: rows.at(-1) ?? null };
    sample = result.product;
  } else if (n.text === "M3DZetaSymmetry") {
    const result = rhSymmetry(pair(a), coordinate(b));
    data = result;
    sample = result.xi.sample;
  } else if (n.text === "M3DPrimeChebyshev") {
    const { x, totals, jump, convention } = rhPrimeFunctions(coordinate(a));
    return { kind: "Scientific", head: n.text, precision: "binary64", data: { x, totals, jump, convention },
      display: "π = " + totals.pi + " · θ = " + totals.theta + " · ψ = " + totals.psi,
      evidence: { provider: "math3d-native", binaryBits: RH_BINARY_BITS, method: "prime-power-totals-v1", source } };
  } else {
    const result = rhPartialSums(pair(b), coordinate(a), { signal });
    data = { status: result.status, selected: result.rows.at(-1) ?? null, predecessor: result.rows.at(-2) ?? null };
    sample = result.result;
  }
  const display = sample?.status === "ok"
    ? String(sample.value.re) + (sample.value.im < 0 ? " − " : " + ") + Math.abs(sample.value.im) + "i"
    : sample?.reason ?? (data as { status: string }).status;
  return { kind: "Scientific", head: n.text, precision: "binary64", display, data,
    evidence: { provider: "math3d-native", binaryBits: RH_BINARY_BITS, method: "rh-lab-v1", source } };
}
