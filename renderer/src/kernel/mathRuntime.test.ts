import { it } from "vitest";
import assert from "node:assert/strict";
import { defaults, discover, executeMath, local, routes } from "./mathRuntime";
import { normalizeOutput, parseOperation } from "./mathProviders";
import { validRequest, type MathBridge } from "../../../src/shared/mathExecution";

const available = { available: true, version: "fixture" };
const inventory = { ...local, sage: available, python: available, wolfram: available };
const input = parseOperation("x^2-1", "differentiate", "real");
const bridge: MathBridge = { probe: async () => available, cancel: async () => {}, run: async () => ["0","2"] };
const signal = () => new AbortController().signal;

it("runs Native without discovery and respects pins and explicit fallback", async () => {
  const result = await executeMath(input, defaults, local, undefined, signal());
  assert.deepEqual(result.primary.output.value, ["0","2"]);
  const pin = { ...defaults, provider: "sage" as const };
  assert.throws(() => routes(input, pin, local));
  const other = await executeMath(input, { ...pin, fallback: true }, local, undefined, signal());
  assert.equal(other.primary.backendId, "native");
  assert.ok(other.fallback);
});
it("excludes proprietary probes offline and degrades when discovery fails", async () => {
  const checked: string[] = [];
  const found = await discover({ ...bridge, probe: async p => { checked.push(p); throw Error(); } });
  assert.deepEqual(checked.sort(), ["python","sage"]);
  assert.deepEqual(routes(input, defaults, found), ["native"]);
  assert.throws(() => routes(input, { ...defaults, provider: "wolfram", offline: false, openSource: true }, inventory));
});
it("rejects malformed, oversized and unsupported input before transport", () => {
  for (const bad of ["1/0", "1.5", "Run[1]", "1;exit"]) assert.equal(validRequest("sage", { ...input, rows: [[bad]] }), false);
  assert.equal(validRequest("sage", { ...input, rows: [Array(14).fill("1")] }), false);
  assert.equal(validRequest("sage", { ...input, method: "rank", rows: [["1"],["1","2"]] }), false);
  assert.throws(() => parseOperation("1/x", "simplify", "real"));
});
it("compares Sage and Wolfram fixture replies independently against Native", async () => {
  for (const provider of ["sage","wolfram"] as const) {
    const policy = { ...defaults, offline: false, provider, verify: true };
    const result = await executeMath(input, policy, inventory, bridge, signal());
    assert.equal(result.verified, true);
    assert.equal(result.comparison?.backendId, "native");
    assert.notEqual(result.primary.jobId, result.comparison?.jobId);
    const wrong = await executeMath(input, policy, inventory, { ...bridge, run: async () => ["0","3"] }, signal());
    assert.equal(wrong.verified, false);
  }
});
it("reconstructs factors and validates precision and dimension", () => {
  const factor = { ...input, method: "factor" as const };
  normalizeOutput(factor, [["1"],["-1","1"],["1","1"]]);
  assert.throws(() => normalizeOutput(factor, [["1"],["1","1"]]));
  const svd = parseOperation("1 2; 3 4", "singularValues", "real");
  assert.throws(() => normalizeOutput(svd, [1]));
  assert.throws(() => routes(svd, { ...defaults, exact: true }, inventory));
  assert.throws(() => routes(svd, { ...defaults, highPrecision: true }, inventory));
});
it("rejects malformed replies without falling back and propagates cancellation", async () => {
  const policy = { ...defaults, provider: "sage" as const, fallback: true };
  await assert.rejects(executeMath(input, policy, inventory, { ...bridge, run: async () => [2.4] }, signal()));
  const controller = new AbortController();
  let cancelled = "";
  await assert.rejects(executeMath(input, policy, inventory, {
    ...bridge, run: async () => { controller.abort(); return ["0","2"]; },
    cancel: async id => { cancelled = id; },
  }, controller.signal));
  assert.match(cancelled, /^job-/);
});
it("suppresses results when the document becomes stale", async () => {
  const { source } = await executeMath(input, defaults, local, undefined, signal());
  let current = true;
  await assert.rejects(executeMath(input, { ...defaults, provider: "sage" }, inventory, {
    ...bridge, run: async () => { current = false; return ["0","2"]; },
  }, signal(), { source, current: () => current ? source : null }));
});
it("retries only an authorized busy transport before selecting Native", async () => {
  let runs = 0;
  const result = await executeMath(input, { ...defaults, provider: "sage", fallback: true }, inventory,
    { ...bridge, run: async () => { runs++; return "math3d-worker-busy"; } }, signal());
  assert.equal(runs, 2);
  assert.equal(result.primary.backendId, "native");
  assert.equal(result.primary.attempts.length, 3);
});
it("checks Wolfram domains, exact integral, full simplification and rational solution fixtures", async () => {
  const policy = { ...defaults, provider: "wolfram" as const, offline: false };
  for (const [method, value] of [["solve", ["1"]], ["fullSimplify", ["-1","0","1"]],
      ["integrate", ["0","-1","0","1/3"]]] as const) {
    const result = await executeMath({ ...input, method, domain: "positive" }, policy, inventory,
      { ...bridge, run: async (_provider, _job, r) => { assert.equal(r.domain, "positive"); return value; } }, signal());
    assert.deepEqual(result.primary.output.value, value);
  }
  assert.throws(() => normalizeOutput({ ...input, method: "solve", domain: "positive" }, ["-1"]));
  assert.throws(() => normalizeOutput({ ...input, method: "solve" }, ["2"]));
});
