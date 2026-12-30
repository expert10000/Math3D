import { parseSessionProgram, type SyntaxNode } from "./languageParser";
import { constant } from "./nativePlotSyntax";
import type { ScientificValue } from "./languageValues";
import { C } from "./complexArithmetic";
import { RH_BINARY_BITS, rhComplexPower, rhRealPower, type RHSample } from "./rhPowers";
import { rhDirichletTerm, rhPartialSums } from "./rhDirichlet";
import { rhDiscrepancy, rhEta, rhOrdinaryTail, rhPlanTail, rhZeta } from "./rhZeta";
import { rhHardy, rhScanHardy } from "./rhHardy";
import { compileRHDomain } from "./rhDomain";
import { rhEulerProduct, rhPrimeFunctions } from "./rhPrimes";
import { rhSymmetry } from "./rhSymmetry";
import { RH_NATIVE_PROVIDER, RH_STUDIES, type RHStudyId } from "./rhStudy";
import { structuralHash } from "./documentIdentity";
import { rhZeroEnclosures } from "./rhZeroEvidence";

export const rhStudyCommands = new Map<string, [string, string, number]>([
  ["M3DRealPower", ["a,b", "2,3", 2]],
  ["M3DComplexPower", ["{a,b},{x,y},k", "{-1,0},{1/2,0},0", 3]],
  ["M3DDirichletTerm", ["n,{sigma,t}", "2,{1,Pi/Log[2]}", 2]],
  ["M3DDirichletPartialSum", ["n,{sigma,t}", "3,{2,0}", 2]],
  ["M3DDirichletTail", ["n,{sigma,t},tolerance,budget", "100,{2,0},0.01,100", 4]],
  ["M3DDirichletEta", ["{sigma,t},n", "{1,0},100", 2]],
  ["M3DZeta", ["{sigma,t},budget", "{2,0},100", 2]],
  ["M3DComplexSample", ["expression,{re,im}", '\"z^2\",{1,1}', 2]],
  ["M3DHardyZ", ["t,budget", "14,100", 2]],
  ["M3DZetaZeroCandidate", ["lo,hi,intervals,budget", "12,28,128,300", 4]],
  ["M3DEulerProduct", ["{sigma,t},cutoff,selectedPrime", "{2,0},10,7", 3]],
  ["M3DZetaSymmetry", ["{sigma,t},budget", "{0.4,3},300", 2]],
  ["M3DPrimeChebyshev", ["x", "10", 1]],
]);

const studyIds: Record<string, RHStudyId> = {
  M3DRealPower: "RH-S01", M3DComplexPower: "RH-S02", M3DDirichletTerm: "RH-S03",
  M3DDirichletPartialSum: "RH-S04", M3DDirichletTail: "RH-S05", M3DDirichletEta: "RH-S06", M3DZeta: "RH-S07",
  M3DComplexSample: "RH-S08",
  M3DHardyZ: "RH-S10", M3DZetaZeroCandidate: "RH-S11", M3DEulerProduct: "RH-S12",
  M3DZetaSymmetry: "RH-S13", M3DPrimeChebyshev: "RH-S14",
};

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
  const evidence = { provider: RH_NATIVE_PROVIDER.id, providerVersion: RH_NATIVE_PROVIDER.version,
    binaryBits: RH_BINARY_BITS, method: RH_STUDIES[studyIds[n.text]].method,
    inputHash: structuralHash(source), verification: "NOT_CERTIFIED", source };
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
  } else if (n.text === "M3DDirichletTail") {
    const point = pair(b), selected = coordinate(a), budget = coordinate(work);
    const partial = rhPartialSums(point, selected, { budget, signal });
    sample = partial.result;
    data = { status: partial.status, sample, tail: rhOrdinaryTail(point.re, selected),
      planned: rhPlanTail(point.re, coordinate(k), budget),
      difference: point.re > 1 && sample ? rhDiscrepancy(sample, rhZeta(point, { signal }).sample) : null };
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
  } else if (n.text === "M3DComplexSample") {
    if (a.kind !== "string") throw Error("Use a quoted controlled complex expression.");
    const text = JSON.parse(source.slice(a.span.start, a.span.end));
    if (typeof text !== "string" || text.length > 256) throw Error("The complex expression exceeds its input limit.");
    sample = compileRHDomain(text)(pair(b));
    data = sample;
  } else if (n.text === "M3DHardyZ") {
    const result = rhHardy(coordinate(a), coordinate(b));
    data = result;
    sample = result.hardy;
  } else if (n.text === "M3DZetaZeroCandidate") {
    const scan = rhScanHardy(coordinate(a), coordinate(b), coordinate(k), coordinate(work));
    const zeroEnclosures = rhZeroEnclosures(source.slice(a.span.start, a.span.end), source.slice(b.span.start, b.span.end));
    return { kind: "Scientific", head: n.text, precision: "binary64", data: { ...scan, zeroEnclosures },
      display: scan.candidates.length + " numerical candidates in " + scan.intervals + " intervals",
      evidence };
  } else if (n.text === "M3DEulerProduct") {
    const result = rhEulerProduct(pair(a), coordinate(b));
    const { rows, ...summary } = result;
    const selected = rows.find(row => row.p === coordinate(k)) ?? null;
    data = { ...summary, selected, last: rows.at(-1) ?? null };
    sample = selected?.product ?? null;
  } else if (n.text === "M3DZetaSymmetry") {
    const result = rhSymmetry(pair(a), coordinate(b));
    data = result;
    sample = result.xi.sample;
  } else if (n.text === "M3DPrimeChebyshev") {
    const { x, totals, jump, convention } = rhPrimeFunctions(coordinate(a));
    return { kind: "Scientific", head: n.text, precision: "binary64", data: { x, totals, jump, convention },
      display: "π = " + totals.pi + " · θ = " + totals.theta + " · ψ = " + totals.psi,
      evidence };
  } else {
    const result = rhPartialSums(pair(b), coordinate(a), { signal });
    data = { status: result.status, selected: result.rows.at(-1) ?? null, predecessor: result.rows.at(-2) ?? null };
    sample = result.result;
  }
  const display = sample?.status === "ok"
    ? String(sample.value.re) + (sample.value.im < 0 ? " − " : " + ") + Math.abs(sample.value.im) + "i"
    : sample?.reason ?? (data as { status: string }).status;
  return { kind: "Scientific", head: n.text, precision: "binary64", display, data, evidence };
}
