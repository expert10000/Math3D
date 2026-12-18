import { it } from "vitest";
import assert from "node:assert/strict";
import { defaults, local } from "./mathRuntime";
import { cancelScan, readPolicy, runtimeSnapshot, savePolicy, scanRuntimes, subscribeRuntime } from "./mathPreferences";
import type { MathBridge } from "../../../src/shared/mathExecution";

it("restores only a versioned, complete policy and fails closed on corrupt settings", () => {
  const policy = { ...defaults, provider: "python", verify: true };
  assert.deepEqual(readPolicy(JSON.stringify({version: 1, policy})), policy);
  for (const raw of ["{", null, JSON.stringify({version: 2, policy}), JSON.stringify({version: 1, policy: {...policy, offline: 0}}),
    JSON.stringify({version: 1, policy: {...policy, provider: "shell"}})]) assert.deepEqual(readPolicy(raw), defaults);
});
it("shares settings and suppresses cancelled scans, then recovers", async () => {
  const stopped: string[] = [];
  const bridge: MathBridge = { probe: async () => ({available:true, version:"test"}),
    run: async () => null, cancel: async id => { stopped.push(id); } };
  let updates = 0;
  const unsubscribe = subscribeRuntime(() => { updates++; });
  try {
    savePolicy(defaults);
    const pending = scanRuntimes(bridge);
    cancelScan();
    await pending;
    assert.deepEqual(stopped.sort(), ["probe-python","probe-sage"]);
    assert.deepEqual(runtimeSnapshot().inventory, local);
    savePolicy({...defaults, offline:false});
    await scanRuntimes(bridge);
    assert.ok(runtimeSnapshot().inventory.wolfram?.available);
    assert.ok(runtimeSnapshot().inventory.python?.checkedAt);
    savePolicy(defaults);
    assert.equal(runtimeSnapshot().inventory.wolfram, undefined);
    assert.ok(updates >= 6);
  } finally { unsubscribe(); }
});
