import type { CellularBoundaryOperators } from "./cellularBoundary";
import { TOPOLOGY_SYNCHRONOUS_EXACT_LIMITS } from "./exactAnalysisBudget";
import type { ExactCellularChain } from "./homology";
import { TOPOLOGY_SNF_LIMITS, type SmithNormalForm } from "./smithNormalForm";

type Terms = ExactCellularChain["coefficients"];
export type IntegralCocycleLiftResult =
  | { kind: "not-cocycle"; faceId: string; evaluation: string }
  | { kind: "lifted"; cocycle: Terms }
  | { kind: "obstructed"; residue: string; modulus: string; halfCoboundary: Terms; witness: Terms };

const exactLimit = 1n << BigInt(TOPOLOGY_SNF_LIMITS.maxIntegerBits);
const bounded = (value: bigint) => {
  if (value <= -exactLimit || value >= exactLimit) {
    throw new RangeError(`The lift check exceeds the ${TOPOLOGY_SNF_LIMITS.maxIntegerBits}-bit exact integer limit.`);
  }
  return value;
};
const mod = (value: bigint, modulus: bigint) => ((value % modulus) + modulus) % modulus;
const terms = (ids: readonly string[], values: readonly bigint[]): Terms => ids.flatMap((cellId, index) =>
  values[index] === 0n ? [] : [{ cellId, coefficient: values[index]!.toString() }]);

const transposeApply = (matrix: string[][], values: readonly bigint[], columns: number): bigint[] => {
  if (matrix.length !== values.length || matrix.some((row) => row.length !== columns)) {
    throw new Error("The current reduction does not match the cellular bases.");
  }
  return Array.from({ length: columns }, (_, column) =>
    bounded(matrix.reduce((sum, row, index) => sum + BigInt(row[column]!) * values[index]!, 0n)));
};

/** Check the selected mod-2 cochain against the exact cellular coboundary d₂ᵀ. */
export const checkIntegralCocycleLift = (
  operators: CellularBoundaryOperators,
  smith: SmithNormalForm,
  selectedEdges: readonly string[],
): IntegralCocycleLiftResult => {
  const { c1, c2 } = operators.chainCellIds;
  if (!operators.chainCondition.holds) throw new Error("The current boundary matrices do not form a chain complex.");
  if (Math.max(c1.length, c2.length) > TOPOLOGY_SYNCHRONOUS_EXACT_LIMITS.maxChainDimension) {
    throw new RangeError("The complex exceeds the exact analysis limit.");
  }

  const edgeIds = new Set(c1);
  const selected = new Set(selectedEdges);
  for (const id of selected) if (!edgeIds.has(id)) throw new TypeError(`Unknown canonical edge '${id}'.`);
  const cochain = c1.map((id) => selected.has(id) ? 1n : 0n);
  const d2 = operators.boundary2.entries;
  const delta = transposeApply(d2, cochain, c2.length);
  const oddFace = delta.findIndex((value) => value % 2n !== 0n);
  if (oddFace >= 0) return { kind: "not-cocycle", faceId: c2[oddFace]!, evaluation: delta[oddFace]!.toString() };
  if (delta.every((value) => value === 0n)) return { kind: "lifted", cocycle: terms(c1, cochain) };

  // U d₂ V = D, so Vᵀd₂ᵀUᵀ = Dᵀ. The Bockstein is [d₂ᵀa / 2] modulo im(d₂ᵀ).
  const beta = delta.map((value) => value / 2n);
  const coordinates = transposeApply(smith.rightTransform, beta, c2.length);
  if (!Number.isInteger(smith.rank) || smith.rank < 0 || smith.rank > Math.min(c1.length, c2.length) ||
      coordinates.slice(smith.rank).some((value) => value !== 0n)) {
    throw new Error("The Bockstein coordinates could not be verified against the current reduction.");
  }
  const divisors = smith.diagonal.slice(0, smith.rank).map(BigInt);
  if (divisors.length !== smith.rank || divisors.some((value) => value < 1n)) {
    throw new Error("The current Smith reduction has invalid divisors.");
  }
  const obstruction = divisors.findIndex((divisor, index) => mod(coordinates[index]!, divisor) !== 0n);
  if (obstruction >= 0) {
    const modulus = divisors[obstruction]!;
    const residue = mod(coordinates[obstruction]!, modulus);
    const witness = smith.rightTransform.map((row) => BigInt(row[obstruction]!));
    const witnessClosed = d2.every((row) =>
      mod(row.reduce((sum, value, index) => sum + BigInt(value) * witness[index]!, 0n), modulus) === 0n);
    const pairing = beta.reduce((sum, value, index) => sum + value * witness[index]!, 0n);
    if (!witnessClosed || mod(pairing, modulus) !== residue || residue !== modulus - residue) {
      throw new Error("The order-two obstruction could not be verified against the current boundary matrix.");
    }
    return {
      kind: "obstructed", residue: residue.toString(), modulus: modulus.toString(),
      halfCoboundary: terms(c2, beta), witness: terms(c2, witness),
    };
  }

  const smithCorrection = c1.map((_, index) => index < smith.rank ? coordinates[index]! / divisors[index]! : 0n);
  const correction = transposeApply(smith.leftTransform, smithCorrection, c1.length);
  const lift = cochain.map((value, index) => bounded(value - 2n * correction[index]!));
  if (transposeApply(d2, lift, c2.length).some((value) => value !== 0n)) {
    throw new Error("The integral lift could not be verified against the current boundary matrix.");
  }
  return { kind: "lifted", cocycle: terms(c1, lift) };
};
