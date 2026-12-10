import { describe, expect, it } from "vitest";
import { finiteSubsetCount, finiteSubsetLattice, formatFiniteSubset, generateFiniteTopology, normalizeFiniteFamily, parseFiniteUniverse, validateFiniteTopology } from "./finiteTopology";

const familyFor = (bits: number, count: number) => Array.from({ length: count }, (_, mask) => mask).filter((mask) => bits & 2 ** mask);
// Independent definition: enumerate *every* subfamily, including the empty one,
// rather than assume binary closure, and check its union/intersection directly.
const definitionHolds = (family: number[], full: number) => {
  const contains = new Set(family);
  for (let bits = 0; bits < 2 ** family.length; bits++) {
    let union = 0, intersection = full;
    for (let i = 0; i < family.length; i++) if (bits & 2 ** i) { union |= family[i]!; intersection &= family[i]!; }
    if (!contains.has(union) || !contains.has(intersection)) return false;
  }
  return true;
};

describe("finite topology axioms", () => {
  it("agrees with the full arbitrary-family definition for every candidate on three elements", () => {
    let validCount = 0;
    for (let bits = 0; bits < 256; bits++) {
      const family = familyFor(bits, 8), result = validateFiniteTopology(3, family);
      expect(result.valid).toBe(definitionHolds(family, 7));
      if (result.valid) validCount++;
      for (const [operation, closure] of [[(a: number, b: number) => a | b, result.union], [(a: number, b: number) => a & b, result.intersection]] as const) {
        if (!closure.witness) { expect(closure.holds).toBe(true); continue; }
        const { left, right, missing } = closure.witness;
        expect(family).toContain(left); expect(family).toContain(right); expect(family).not.toContain(missing);
        expect(operation(left, right)).toBe(missing);
      }
    }
    expect(validCount).toBe(29);
  });
  it("constructs the smallest topology, checked against all valid supersets", () => {
    const topologies = Array.from({ length: 256 }, (_, bits) => familyFor(bits, 8)).filter((family) => definitionHolds(family, 7));
    for (let bits = 0; bits < 256; bits++) {
      const family = familyFor(bits, 8), closure = generateFiniteTopology(3, family);
      const supersets = topologies.filter((candidate) => family.every((mask) => candidate.includes(mask)));
      const minimum = Array.from({ length: 8 }, (_, mask) => mask).filter((mask) => supersets.every((candidate) => candidate.includes(mask)));
      expect(closure).toEqual(minimum);
      expect(generateFiniteTopology(3, closure)).toEqual(closure);
      expect(validateFiniteTopology(3, closure).valid).toBe(true);
    }
  });
  it("treats the empty universe and empty operations correctly", () => {
    expect(validateFiniteTopology(0, [0]).valid).toBe(true);
    expect(validateFiniteTopology(0, []).missingRequired).toEqual([0]);
    expect(generateFiniteTopology(0, [])).toEqual([0]);
    expect(validateFiniteTopology(3, [0, 7]).valid).toBe(true);
    expect(validateFiniteTopology(3, [0]).missingRequired).toEqual([7]);
  });
  it("reports explicit union and intersection counterexamples", () => {
    expect(validateFiniteTopology(3, [0, 1, 2, 7]).union.witness).toEqual({ left: 1, right: 2, missing: 3 });
    expect(validateFiniteTopology(3, [0, 3, 5, 7]).intersection.witness).toEqual({ left: 3, right: 5, missing: 1 });
  });
  it("validates labels, subset bounds, and the finite exploration ceiling", () => {
    expect(parseFiniteUniverse(" a, β, point c ")).toEqual(["a", "β", "point c"]);
    expect(parseFiniteUniverse(" ")).toEqual([]);
    for (const value of ["a,a", "a,,b", "a,{b}", "a\nb", "a,b,c,d,e,f,g"]) expect(() => parseFiniteUniverse(value)).toThrow();
    for (const size of [-1, 7, NaN, 1.5]) expect(() => finiteSubsetCount(size)).toThrow();
    for (const family of [[-1], [8], [1.5], [NaN]]) expect(() => normalizeFiniteFamily(3, family)).toThrow();
    expect(normalizeFiniteFamily(2, [3, 0, 3])).toEqual([0, 3]);
    expect(formatFiniteSubset(["a", "b", "c"], 5)).toBe("{a, c}");
  });
  it("constructs exactly the one-element cover relations of P(X)", () => {
    const lattice = finiteSubsetLattice(6);
    expect(lattice.levels.map((level) => level.length)).toEqual([1, 6, 15, 20, 15, 6, 1]);
    expect(lattice.edges).toHaveLength(192);
    expect(new Set(lattice.levels.flat()).size).toBe(64);
    for (const [a, b] of lattice.edges) { expect(a & b).toBe(a); expect(((a ^ b) & ((a ^ b) - 1))).toBe(0); }
  });
});
