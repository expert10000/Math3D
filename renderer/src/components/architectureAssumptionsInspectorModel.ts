import {
  MATHEMATICAL_DOMAINS, MATHEMATICAL_AST_LIMITS,
  parseMathematicalExpression, formatMathematicalExpression,
  createMathematicalAssumptions, checkMathematicalPredicate,
  rewriteMathematicalWithAssumptions, makeExactInteger, makeExactRational,
  type MathematicalSymbol, type MathematicalDomain, type MathematicalPredicate,
  type MathematicalRelation, type MathematicalBranchPolicy, type MathematicalTruth,
  type MathematicalAssumptionContext, type MathematicalRewriteResult,
} from "@math3d/core";
import { parseArchitectureSymbolScope } from "./architectureAstExplorerModel";

export type AssumptionDraft =
  | { kind: "domain"; symbolId: string; domain: MathematicalDomain }
  | { kind: "comparison"; symbolId: string; relation: MathematicalRelation; exact: string };

export type AssumptionInspection =
  | { ok: false; stage: "symbols" | "expression" | "assumptions" | "query" | "inspection"; message: string }
  | { ok: true; context: MathematicalAssumptionContext; rewrite: MathematicalRewriteResult;
      sourceText: string; candidateText: string;
      domains: readonly { symbolId: string; membership: Readonly<Record<MathematicalDomain, MathematicalTruth>> }[];
      query: null | { predicate: MathematicalPredicate; truth: MathematicalTruth } };

function exactPredicate(draft: AssumptionDraft): MathematicalPredicate {
  if (draft.kind === "domain")
    return { kind: "domain", symbolId: draft.symbolId, domain: draft.domain };
  if (draft.exact.length > 2 * MATHEMATICAL_AST_LIMITS.maxDigits + 16) throw new Error("Exact bound too long");
  const raw = draft.exact.trim();
  const parts = raw.match(/^(-?\d+)(?:\s*\/\s*(-?\d+))?$/);
  if (!parts) throw new Error("Enter an exact integer or rational (for example -2 or 3/7).");
  const value = parts[2] === undefined
    ? makeExactInteger(parts[1])
    : makeExactRational(parts[1], parts[2]);
  return { kind: "comparison", symbolId: draft.symbolId, relation: draft.relation, value };
}
const explanation = (error: unknown) => error instanceof Error ? error.message : "Invalid mathematical input";

/** A transient UI projection of MK-A05, not another solver or a provider dispatch.
 * Query predicates are checked but never added to the assumptions. Conditions
 * on the returned rewrite are preserved even when proved within the context.
 */
export function inspectArchitectureAssumptions(
  source: string, declarations: string,
  drafts: readonly AssumptionDraft[], branchPolicy: MathematicalBranchPolicy = "unspecified",
  query: AssumptionDraft | null = null,
): AssumptionInspection {
  let symbols: readonly MathematicalSymbol[];
  try { symbols = parseArchitectureSymbolScope(declarations); }
  catch { return { ok: false, stage: "symbols", message: "Invalid symbol declarations. Use distinct portable IDs and names." }; }
  const parsed = parseMathematicalExpression(source, symbols);
  if (!parsed.ok) return { ok: false, stage: "expression", message: parsed.diagnostic.message };
  let context: MathematicalAssumptionContext;
  try {
    if (drafts.length > MATHEMATICAL_AST_LIMITS.maxItems) throw new Error("Too many assumptions");
    context = createMathematicalAssumptions(parsed.ast, drafts.map(exactPredicate), branchPolicy);
  } catch (error) {
    return { ok: false, stage: "assumptions", message: explanation(error) };
  }
  let checked: Extract<AssumptionInspection, { ok: true }>["query"] = null;
  try {
    if (query) {
      const predicate = exactPredicate(query);
      checked = { predicate, truth: checkMathematicalPredicate(context, predicate) };
    }
  } catch (error) {
    return { ok: false, stage: "query", message: explanation(error) };
  }
  try {
    const rewrite = rewriteMathematicalWithAssumptions(parsed.ast, context);
    return {
      ok: true, context, rewrite, query: checked,
      sourceText: formatMathematicalExpression(rewrite.source),
      candidateText: formatMathematicalExpression(rewrite.expression),
      domains: context.symbols.map(symbol => ({
        symbolId: symbol.id,
        membership: Object.fromEntries(MATHEMATICAL_DOMAINS.map(domain => [domain,
          checkMathematicalPredicate(context, { kind: "domain", symbolId: symbol.id, domain })
        ])) as Record<MathematicalDomain, MathematicalTruth>,
      })),
    };
  } catch (error) {
    return { ok: false, stage: "inspection", message: explanation(error) };
  }
}

/** Textual rendering of the actual checked predicate, with explicit scoped ID.
 * Keep exact integer/rational literals as strings (no binary64 conversion).
 */
const relationLabels: Readonly<Record<MathematicalRelation, string>> = {
  eq: "=", neq: "≠", lt: "<", le: "≤", gt: ">", ge: "≥",
};
export function architectureAssumptionPredicateText(predicate: MathematicalPredicate): string {
  if (predicate.kind === "domain") return predicate.symbolId + " ∈ " + predicate.domain;
  const value = predicate.value.kind === "integer" ? predicate.value.value
    : predicate.value.numerator + "/" + predicate.value.denominator;
  return predicate.symbolId + " " + relationLabels[predicate.relation] + " " + value;
}
