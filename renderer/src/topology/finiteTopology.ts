/** Finite subsets are bit masks. This educational explorer deliberately bounds P(X). */
export const MAX_FINITE_TOPOLOGY_ELEMENTS = 6;
export type ClosureWitness = { left: number; right: number; missing: number };
type MinimalNeighborhoods = {
  groups: { points: number; neighborhood: number }[];
  isT0: boolean;
};
export type FiniteTopologyValidation = {
  valid: boolean;
  missingRequired: number[];
  union: { holds: boolean; violations: number; witness: ClosureWitness | null };
  intersection: { holds: boolean; violations: number; witness: ClosureWitness | null };
  minimalNeighborhoods: MinimalNeighborhoods | null;
};

export const finiteSubsetCount = (size: number): number => {
  if (!Number.isSafeInteger(size) || size < 0 || size > MAX_FINITE_TOPOLOGY_ELEMENTS) throw new RangeError(`Choose 0–${MAX_FINITE_TOPOLOGY_ELEMENTS} universe elements.`);
  return 2 ** size;
};

export const normalizeFiniteFamily = (size: number, family: readonly number[]): number[] => {
  const count = finiteSubsetCount(size);
  if (!Array.isArray(family) || family.some((mask) => !Number.isSafeInteger(mask) || mask < 0 || mask >= count)) throw new TypeError("Every proposed open set must be a subset of X.");
  return [...new Set(family)].sort((a, b) => a - b);
};

const summarizeMinimalNeighborhoods = (size: number, full: number, openSets: readonly number[]): MinimalNeighborhoods => {
  const pointsByNeighborhood = new Map<number, number>();
  for (let index = 0; index < size; index++) {
    const point = 1 << index;
    // The intersection is open because the topology and its family of open sets are finite.
    let neighborhood = full;
    for (const set of openSets) if (set & point) neighborhood &= set;
    pointsByNeighborhood.set(neighborhood, (pointsByNeighborhood.get(neighborhood) ?? 0) | point);
  }
  return {
    groups: [...pointsByNeighborhood].map(([neighborhood, points]) => ({ points, neighborhood })),
    isT0: pointsByNeighborhood.size === size,
  };
};

export const validateFiniteTopology = (size: number, family: readonly number[]): FiniteTopologyValidation => {
  const full = finiteSubsetCount(size) - 1;
  const sets = normalizeFiniteFamily(size, family), selected = new Set(sets);
  const missingRequired = [...new Set([0, full])].filter((mask) => !selected.has(mask));
  const union: FiniteTopologyValidation["union"] = { holds: true, violations: 0, witness: null };
  const intersection: FiniteTopologyValidation["intersection"] = { holds: true, violations: 0, witness: null };
  for (let i = 0; i < sets.length; i++) for (let j = i; j < sets.length; j++) {
    const left = sets[i]!, right = sets[j]!;
    for (const [result, missing] of [[union, left | right], [intersection, left & right]] as const) {
      if (selected.has(missing)) continue;
      result.holds = false; result.violations++;
      result.witness ??= { left, right, missing };
    }
  }
  const valid = missingRequired.length === 0 && union.holds && intersection.holds;
  return { valid, missingRequired, union, intersection, minimalNeighborhoods: valid ? summarizeMinimalNeighborhoods(size, full, sets) : null };
};

/** Intersection of all topologies containing the proposed family, via finite closure. */
export const generateFiniteTopology = (size: number, family: readonly number[]): number[] => {
  const selected = new Set([...normalizeFiniteFamily(size, family), 0, finiteSubsetCount(size) - 1]);
  let changed = true;
  while (changed) {
    changed = false;
    const sets = [...selected];
    for (const left of sets) for (const right of sets) for (const mask of [left | right, left & right]) {
      if (selected.has(mask)) continue;
      selected.add(mask); changed = true;
    }
  }
  return [...selected].sort((a, b) => a - b);
};

export const parseFiniteUniverse = (text: string): string[] => {
  const elements = text.trim() === "" ? [] : text.split(",").map((part) => part.trim());
  finiteSubsetCount(elements.length);
  if (elements.some((part) => !part || part.length > 24 || /[{}\n\r]/.test(part))) throw new TypeError("Use nonempty comma-separated labels, at most 24 characters each, without braces or newlines.");
  if (new Set(elements).size !== elements.length) throw new TypeError("Universe labels must be distinct (labels are case-sensitive).");
  return elements;
};

export const formatFiniteSubset = (elements: readonly string[], mask: number): string => {
  normalizeFiniteFamily(elements.length, [mask]);
  return mask === 0 ? "∅" : `{${elements.filter((_, i) => mask & (1 << i)).join(", ")}}`;
};

export const finiteSubsetLattice = (size: number) => {
  const count = finiteSubsetCount(size);
  const levels = Array.from({ length: size + 1 }, () => [] as number[]);
  const edges: Array<[number, number]> = [];
  for (let mask = 0; mask < count; mask++) {
    const rank = mask.toString(2).replace(/0/g, "").length;
    levels[rank]!.push(mask);
    for (let i = 0; i < size; i++) if (!(mask & (1 << i))) edges.push([mask, mask | (1 << i)]);
  }
  return { levels, edges };
};
