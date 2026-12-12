import type { CellularBoundaryOperators } from "./cellularBoundary";
import type { ExactCellularChain } from "./homology";
import { TOPOLOGY_SNF_LIMITS, type SmithNormalForm } from "./smithNormalForm";

type ChainTerm = ExactCellularChain["coefficients"][number];
type IntegralCycleEvidence =
  | { kind: "finite-order"; order: string; filling: ChainTerm[] }
  | { kind: "infinite-order"; evaluation: string; cocycle: ChainTerm[] };
export type IntegralOneChainCheck =
  | { kind: "not-cycle"; boundary: ChainTerm[] }
  | IntegralCycleEvidence;
export type IntegralCycleComparison =
  | { kind: "open-input"; currentBoundary: ChainTerm[]; referenceBoundary: ChainTerm[] }
  | { kind: "compared"; difference: ChainTerm[]; sameClass: boolean; evidence: IntegralCycleEvidence };

const integerLimit = 1n << BigInt(TOPOLOGY_SNF_LIMITS.maxIntegerBits);
export const MAX_ONE_CHAIN_COEFFICIENT_LENGTH = integerLimit.toString().length + 1;
const absolute = (value: bigint) => value < 0n ? -value : value;

const bounded = (value: bigint) => {
  if (absolute(value) >= integerLimit) {
    throw new RangeError(`The chain calculation exceeds the ${TOPOLOGY_SNF_LIMITS.maxIntegerBits}-bit exact integer limit.`);
  }
  return value;
};

const gcd = (left: bigint, right: bigint) => {
  let a = absolute(left);
  let b = absolute(right);
  while (b !== 0n) {
    [a, b] = [b, a % b];
  }
  return a;
};

const dot = (row: readonly string[], vector: readonly bigint[]) =>
  bounded(row.reduce((sum, entry, index) => sum + BigInt(entry) * vector[index]!, 0n));

const encode = (ids: readonly string[], values: readonly bigint[]): ChainTerm[] =>
  ids.flatMap((cellId, index) => values[index] === 0n ? [] : [{ cellId, coefficient: values[index]!.toString() }]);

const prepareOneChain = (operators: CellularBoundaryOperators, terms: readonly ChainTerm[]) => {
  if (!operators.chainCondition.holds) throw new Error("The current boundary matrices do not form a chain complex.");
  const { c0, c1 } = operators.chainCellIds;
  const edgeIndices = new Map(c1.map((id, index) => [id, index]));
  const chain = c1.map(() => 0n);
  for (const { cellId, coefficient } of terms) {
    const index = edgeIndices.get(cellId);
    if (index === undefined) throw new TypeError(`Unknown canonical edge '${cellId}'.`);
    const text = coefficient.trim();
    if (text.length > MAX_ONE_CHAIN_COEFFICIENT_LENGTH || !/^[+-]?\d+$/.test(text)) {
      throw new TypeError(`Enter a signed integer within the exact integer limit for edge ${cellId}.`);
    }
    chain[index] = bounded(chain[index]! + bounded(BigInt(text)));
  }

  return { chain, boundary: encode(c0, operators.boundary1.entries.map((row) => dot(row, chain))) };
};

const checkCycle = (
  operators: CellularBoundaryOperators,
  smith: SmithNormalForm,
  chain: readonly bigint[],
): IntegralCycleEvidence => {
  const { c1, c2 } = operators.chainCellIds;
  const d2 = operators.boundary2.entries;
  // U d₂ V = D. Solve D y = m U z, then the filling in the original face basis is V y.
  const transformed = smith.leftTransform.map((row) => dot(row, chain));
  const obstructionIndex = transformed.findIndex((entry, index) => index >= smith.rank && entry !== 0n);
  if (obstructionIndex >= 0) {
    const cocycle = smith.leftTransform[obstructionIndex]!.map(BigInt);
    const annihilatesBoundaries = c2.every((_, column) => dot(d2.map((row) => row[column]!), cocycle) === 0n);
    if (!annihilatesBoundaries) throw new Error("The infinite-order witness could not be verified against the current boundary matrix.");
    return { kind: "infinite-order", evaluation: transformed[obstructionIndex]!.toString(), cocycle: encode(c1, cocycle) };
  }

  const divisors = smith.diagonal.slice(0, smith.rank).map(BigInt);
  const order = divisors.reduce((multiple, divisor, index) => {
    const needed = divisor / gcd(divisor, transformed[index]!);
    return bounded(multiple / gcd(multiple, needed) * needed);
  }, 1n);
  const smithFilling = c2.map((_, index) =>
    index < smith.rank ? bounded(order * transformed[index]! / divisors[index]!) : 0n);
  const filling = smith.rightTransform.map((row) => dot(row, smithFilling));
  if (!d2.every((row, index) => dot(row, filling) === order * chain[index]!)) {
    throw new Error("The filling could not be verified against the current boundary matrix.");
  }
  return { kind: "finite-order", order: order.toString(), filling: encode(c2, filling) };
};

/** Uses the integral reduction of the same d₂ matrix, in the same canonical bases. */
export const checkIntegralOneChain = (
  operators: CellularBoundaryOperators,
  smith: SmithNormalForm,
  terms: readonly ChainTerm[],
): IntegralOneChainCheck => {
  const { chain, boundary } = prepareOneChain(operators, terms);
  return boundary.length ? { kind: "not-cycle", boundary } : checkCycle(operators, smith, chain);
};

/** Each input must close separately before the difference defines a homology class. */
export const compareIntegralOneChains = (
  operators: CellularBoundaryOperators,
  smith: SmithNormalForm,
  current: readonly ChainTerm[],
  reference: readonly ChainTerm[],
): IntegralCycleComparison => {
  const currentChain = prepareOneChain(operators, current);
  const referenceChain = prepareOneChain(operators, reference);
  if (currentChain.boundary.length || referenceChain.boundary.length) {
    return { kind: "open-input", currentBoundary: currentChain.boundary, referenceBoundary: referenceChain.boundary };
  }
  const difference = currentChain.chain.map((coefficient, index) => bounded(coefficient - referenceChain.chain[index]!));
  const evidence = checkCycle(operators, smith, difference);
  return {
    kind: "compared",
    difference: encode(operators.chainCellIds.c1, difference),
    sameClass: evidence.kind === "finite-order" && evidence.order === "1",
    evidence,
  };
};
