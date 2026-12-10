import { describe, expect, it } from "vitest";
import { parseFiniteTopologyDocument, readFiniteTopologyDocument, serializeFiniteTopologyDocument } from "./finiteTopologyDocument";
import { validateFiniteTopology } from "./finiteTopology";
const document = (patch: Record<string, unknown> = {}) => ({ format: "math3d-finite-topology", version: 1, universe: ["a", "b", "c"], openSets: [[], ["a"], ["a", "b", "c"]], ...patch });
describe("finite-topology interchange", () => {
  it("round-trips every candidate family on three elements, without completing invalid families", () => {
    for (let bits = 0; bits < 256; bits++) {
      const state = { elements: ["a", "b", "c"], family: Array.from({ length: 8 }, (_, mask) => mask).filter((mask) => bits & 2 ** mask) };
      const restored = parseFiniteTopologyDocument(serializeFiniteTopologyDocument(state));
      expect(restored).toEqual(state);
      expect(validateFiniteTopology(3, restored.family)).toEqual(validateFiniteTopology(3, state.family));
    }
  });
  it("preserves universe order, Unicode, empty universes and unfinished families", () => {
    expect(readFiniteTopologyDocument(document({ universe: ["β", "a"], openSets: [["a"], []] }))).toEqual({ elements: ["β", "a"], family: [0, 2] });
    for (const family of [[], [0]]) expect(parseFiniteTopologyDocument(serializeFiniteTopologyDocument({ elements: [], family }))).toEqual({ elements: [], family });
    expect(parseFiniteTopologyDocument("\uFEFF" + JSON.stringify(document()))).toEqual({ elements: ["a", "b", "c"], family: [0, 1, 7] });
  });
  it.each([
    null, [], {}, document({ version: 2 }), document({ format: "other" }), document({ valid: true }),
    document({ universe: ["a", "a"] }), document({ universe: [" a"] }), document({ universe: ["a,b"] }), document({ universe: [2] }),
    document({ openSets: [["missing"]] }), document({ openSets: [["a", "a"]] }), document({ openSets: [["a", "b"], ["b", "a"]] }),
    document({ openSets: [1] }), document({ openSets: "bad" }), document({ universe: ["a", "b", "c", "d", "e", "f", "g"] }),
  ])("rejects malformed or unsupported data: %j", (value) => expect(() => readFiniteTopologyDocument(value)).toThrow());
  it("enforces byte limits before JSON parsing and accepts the largest supported Unicode topology", () => {
    expect(() => parseFiniteTopologyDocument(" ".repeat(65537))).toThrow("64 KiB");
    expect(() => parseFiniteTopologyDocument("界".repeat(30000))).toThrow("64 KiB");
    const state = { elements: Array.from({ length: 6 }, (_, i) => "界".repeat(23) + i), family: Array.from({ length: 64 }, (_, i) => i) };
    expect(parseFiniteTopologyDocument(serializeFiniteTopologyDocument(state))).toEqual(state);
  });
});
