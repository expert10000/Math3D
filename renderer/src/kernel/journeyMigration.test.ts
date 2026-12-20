import { expect, it } from "vitest";
import { examples, parseJourney, runJourney } from "./mathJourney";
import { compileJourney, runJourneyPlan } from "./journeyMigration";
import { defaults } from "./mathRuntime";
it("preserves v1 labels, dependencies, evidence and output order for the pinned native example", async () => {
  const source = examples.algebra;
  const legacy = await runJourney(parseJourney(source, undefined, "real", 7));
  const options = { revision: 7, manifest: legacy.manifest };
  const plan = compileJourney(source, options);
  expect(plan.strict).toBe(false);
  expect(plan.ready).toBe(true);
  expect(plan.rows.map((r) => r.dependency)).toEqual([null, "f", "d", "d", "d", "d"]);
  expect(plan.rows.map((r) => r.evidenceRef)).toEqual(legacy.manifest.results.map((r) => r.hash));
  expect(plan.rows[5].code).not.toContain("Show[");
  const run = runJourneyPlan(source, options);
  expect(run.outputs.map((r) => r.id)).toEqual(legacy.journey.outputs);
  for (const i of [0, 1, 2, 3, 5]) expect(run.records[i].value).toEqual(legacy.records[i].value);
  expect(run.records[4].value).toMatchObject({ kind: "Graphics" });
  expect(run.manifest.revision).toBe(7);
  expect(() => runJourneyPlan(source, { ...options, revision: 8 })).toThrow(/Replay/);
});
it("never silently splits, changes policy or presents unavailable results as verified", () => {
  const j = parseJourney(examples.algebra);
  const text = JSON.stringify({ ...j, policy: { ...defaults, provider: "sage" } }, null, 2);
  const p = compileJourney(text, { inventory: {} });
  expect(p.ready).toBe(false);
  expect(p.manifest.policy.provider).toBe("sage");
  expect(() => runJourneyPlan(text)).toThrow(/unavailable/);
  for (const r of p.rows) expect(JSON.parse(text.slice(r.range.start, r.range.end))).toEqual(r.step);
  expect(() => compileJourney(Array.from({ length: 33 }, (_, i) => "let a" + i + " = x").join("\n"))).toThrow(
    /32/,
  );
  expect(() =>
    compileJourney(text, { metadata: { grammar: "journey", version: 1, profiles: ["other"] } }),
  ).toThrow();
  expect(compileJourney(examples.torus).rows.map((r) => r.status)).toEqual([
    "unsupported",
    "unsupported",
    "unsupported",
  ]);
  expect(compileJourney("let F_1 = x^3\n\nD_1 = differentiate F_1\nvisible = show D_1").strict).toBe(true);
});
it("checks replay hashes for plots as well as native algebra", async () => {
  const { manifest } = await runJourney(parseJourney(examples.algebra));
  manifest.results[4].hash = "changed";
  expect(() => runJourneyPlan(examples.algebra, { manifest })).toThrow(/Replay mismatch at curve/);
});
it("rejects a combined export that exceeds the session token budget", () => {
  const source = Array.from({ length: 25 }, (_, i) => "let f" + i + " = x^3+2*x+1").join("\n");
  const plan = compileJourney(source);
  expect(plan.rows.every((row) => row.status === "reversible")).toBe(true);
  expect(plan.strict).toBe(false);
  expect(plan.errors.join(" ")).toContain("256 tokens");
});
