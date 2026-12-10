import { describe, expect, it } from "vitest";
import { numberTheoryRuntimeStatus, PRIVATE_NUMBER_THEORY_ROUTE_NOTE } from "./numberTheoryRuntime";

const probe = (operations: string[], available = true) => ({
  health: { engine: "sagemath" as const, engineVersion: "10.10", available,
    status: available ? "ok" : "connection refused", operations: [] },
  operations: operations.map((operationType) => ({ operationType })),
});

describe("Number Theory runtime recovery", () => {
  it("distinguishes checking and an unavailable direct endpoint", () => {
    expect(numberTheoryRuntimeStatus(null, null).checking).toBe(true);
    for (const state of [numberTheoryRuntimeStatus(null, "fetch failed"),
      numberTheoryRuntimeStatus(probe([], false), null)]) {
      expect(state.summary).toBe("Sage worker unavailable");
      expect(state.recovery).toContain("http://127.0.0.1:8767");
      expect(state.blockFor("number-theory.padic")).toContain("direct Sage worker");
    }
    expect(PRIVATE_NUMBER_THEORY_ROUTE_NOTE).toContain("GCD and modular inverse only");
  });

  it("does not call an older worker or restricted endpoint ready for studies", () => {
    const state = numberTheoryRuntimeStatus(probe(["number-theory.gcd", "number-theory.mod-inverse"]), null);
    expect(state.summary).toContain("study operations unavailable");
    expect(state.recovery).toContain("Rebuild and restart");
    expect(state.blockFor("number-theory.padic")).toContain("p-adic studies");
    expect(state.blockFor("number-field.local-extensions")).toContain("local extensions");
  });

  it("gates each capability independently and recovers after a new probe", () => {
    const partial = numberTheoryRuntimeStatus(probe(["number-theory.padic"]), null);
    expect(partial.summary).toContain("local extensions unavailable");
    expect(partial.blockFor("number-theory.padic")).toBeNull();
    expect(partial.blockFor("number-field.local-extensions")).not.toBeNull();
    const ready = numberTheoryRuntimeStatus(probe(["number-theory.padic", "number-field.local-extensions"]), null);
    expect(ready.summary).toBe("Sage worker 10.10 ready");
    expect(ready.recovery).toBeNull();
    expect(ready.blockFor("number-field.local-extensions")).toBeNull();
  });
});
