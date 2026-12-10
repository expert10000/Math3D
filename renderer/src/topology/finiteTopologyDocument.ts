import { finiteSubsetCount, normalizeFiniteFamily, parseFiniteUniverse } from "./finiteTopology";

export const MAX_FINITE_TOPOLOGY_DOCUMENT_BYTES = 64 * 1024;
export type FiniteTopologyState = { elements: string[]; family: number[] };
export type FiniteTopologyDocument = {
  format: "math3d-finite-topology";
  version: 1;
  universe: string[];
  /** Candidate open sets, including unfinished families that fail the axioms. */
  openSets: string[][];
};

const universe = (value: unknown): string[] => {
  if (!Array.isArray(value) || value.length > 6 || !value.every((label) => typeof label === "string")) throw new TypeError("Universe must contain 0–6 string labels.");
  const parsed = parseFiniteUniverse(value.join(","));
  if (parsed.length !== value.length || parsed.some((label, i) => label !== value[i])) throw new TypeError("Universe labels must be distinct, nonempty, trimmed, and contain no commas or braces.");
  return parsed;
};

export const readFiniteTopologyDocument = (value: unknown): FiniteTopologyState => {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new TypeError("Expected a finite-topology JSON document.");
  const document = value as Record<string, unknown>;
  if (document.format !== "math3d-finite-topology" || document.version !== 1) throw new TypeError("Expected format 'math3d-finite-topology', version 1.");
  if (Object.keys(document).some((key) => !["format", "version", "universe", "openSets"].includes(key))) throw new TypeError("Unknown finite-topology document field. Store only the universe and proposed open sets.");
  const elements = universe(document.universe), count = finiteSubsetCount(elements.length);
  if (!Array.isArray(document.openSets) || document.openSets.length > count) throw new TypeError(`openSets must contain at most ${count} distinct subsets.`);
  const index = new Map(elements.map((label, i) => [label, i]));
  const family = document.openSets.map((subset, i) => {
    if (!Array.isArray(subset) || subset.length > elements.length || new Set(subset).size !== subset.length) throw new TypeError(`Open set ${i + 1} must list distinct universe elements.`);
    let mask = 0;
    for (const label of subset) {
      if (typeof label !== "string" || !index.has(label)) throw new TypeError(`Open set ${i + 1} contains an undeclared universe element.`);
      mask |= 1 << index.get(label)!;
    }
    return mask;
  });
  if (new Set(family).size !== family.length) throw new TypeError("openSets contains duplicate subsets (member order does not distinguish sets).");
  return { elements, family: normalizeFiniteFamily(elements.length, family) };
};

export const serializeFiniteTopologyDocument = (state: FiniteTopologyState): string => {
  const elements = universe(state.elements), family = normalizeFiniteFamily(elements.length, state.family);
  const document: FiniteTopologyDocument = { format: "math3d-finite-topology", version: 1, universe: elements,
    openSets: family.map((mask) => elements.filter((_, i) => mask & (1 << i))) };
  return JSON.stringify(document, null, 2);
};

export const parseFiniteTopologyDocument = (text: string): FiniteTopologyState => {
  if (text.length > MAX_FINITE_TOPOLOGY_DOCUMENT_BYTES || new TextEncoder().encode(text).byteLength > MAX_FINITE_TOPOLOGY_DOCUMENT_BYTES) throw new RangeError("Finite-topology files are limited to 64 KiB.");
  return readFiniteTopologyDocument(JSON.parse(text.replace(/^\uFEFF/, "")));
};
