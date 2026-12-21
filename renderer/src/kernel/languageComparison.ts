import { createLanguageSession, structuralHash } from "@math3d/core";
import type { Request, MathBridge } from "@math3d/core/mathExecution";
import type { Inventory, Policy } from "./mathRuntime";
import { compareProviders } from "./providerComparison";
import { routeEvidence } from "./languageEvidence";

const reviewed = [
  {
    id: "D-poly",
    source: "D[x^3,x]",
    method: "differentiate",
    rows: [["0", "0", "0", "1"]],
    expected: ["0", "0", "3"],
    display: "3*x^2",
  },
  {
    id: "WL039",
    source: "Solve[x^2==4,x]",
    method: "rationalRoots",
    rows: [["-4", "0", "1"]],
    expected: ["-2", "2"],
    display: "{{x->-2},{x->2}}",
  },
  {
    id: "WL048",
    source: "Det[{{1,2},{3,4}}]",
    method: "determinant",
    rows: [
      ["1", "2"],
      ["3", "4"],
    ],
    expected: "-2",
    display: "-2",
  },
] as const;
export const comparisonIds = reviewed.map((f) => f.id);
export async function compareLanguage(
  id: string,
  policy: Policy,
  inventory: Inventory,
  bridge: MathBridge | undefined,
  signal: AbortSignal,
  prior?: { id: string; input: string; versions: Record<string, string> },
) {
  const f = reviewed.find((e) => e.id === id);
  if (!f) throw Error("Select a reviewed typed fixture.");
  const request: Request = { method: f.method, domain: "real", rows: f.rows.map((row) => [...row]) };
  const input = structuralHash({ id, source: f.source, request, handler: 1 });
  if (
    prior &&
    (id !== prior.id ||
      input !== prior.input ||
      Object.entries(prior.versions).some(([p, v]) => {
        const runtime = inventory[p as keyof Inventory];
        return !runtime?.available || runtime.version !== v;
      }))
  )
    throw Error("Replay requires the original input and provider versions.");
  signal.throwIfAborted();
  const native = createLanguageSession().run(f.source, { signal }).value;
  const display =
    native && typeof native === "object" && "display" in native ? native.display : String(native);
  const eligible = (["native", "sage", "wolfram"] as const).filter(
    (p) => !prior || Object.hasOwn(prior.versions, p),
  );
  if (!eligible.includes("native")) throw Error("Replay requires the original native provider");
  const runs = await compareProviders(request, policy, inventory, bridge, signal, eligible);
  const versions: Record<string, string> = {};
  const evidence = runs.map(({ provider, run, result, comparison }) => {
    if (!run) return { provider, status: result.status, reason: result };
    const route = routeEvidence(run);
    versions[provider] = route.version;
    const value = run.primary.output.value;
    const match =
      JSON.stringify(value) === JSON.stringify(f.expected) && display.replace(/\s/g, "") === f.display;
    const status =
      !match || result.status === "discrepant" || comparison?.status === "discrepant"
        ? "mismatch"
        : result.status === "proven" && (provider === "native" || comparison?.status === "proven")
          ? "verified"
          : "inconclusive";
    return { provider, status, value, route, comparison };
  });
  if (prior && structuralHash(versions) !== structuralHash(prior.versions))
    throw Error("Replay provider set changed");
  return {
    id,
    input,
    versions,
    source: f.source,
    request,
    native,
    evidence,
    previous: prior ? structuralHash({ id: prior.id, input: prior.input, versions: prior.versions }) : null,
  };
}
