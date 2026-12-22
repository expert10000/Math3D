import {
  compareExact,
  exactMathematicalDecimal,
  divideExact,
  negateExact,
  validateGraph2DImplicitDraft,
  type ScientificSourceGeneration,
  type Graph2DAuthoringAction,
} from "@math3d/core";
import type { GraphRow, GraphReport } from "../kernel/graphExecution";
import { rationalValue, exactText, evaluateRow } from "../kernel/graphValue";
import { checkedGraphResult } from "./graphProjection";

// Exact certificates cover rational linear factors only. The implicit renderer
// samples the full zero set, including any higher-degree factors.
export function projectLocus(
  report: GraphReport,
  row: GraphRow,
  current: ScientificSourceGeneration,
): Graph2DAuthoringAction {
  const { intent, result, origin } = checkedGraphResult(report, row, current);
  if (!result.factors) throw Error("Factor a real polynomial first.");
  const { lo, hi, draft } = intent.input;
  const members = new Set<string>();
  for (const factor of result.factors.slice(1)) {
    if (factor.length !== 2) continue;
    const root = divideExact(
      negateExact(rationalValue(factor[0])),
      rationalValue(factor[1]),
    );
    if (
      compareExact(root, exactMathematicalDecimal(lo)) < 0 ||
      compareExact(root, exactMathematicalDecimal(hi)) > 0
    )
      continue;
    if (
      compareExact(
        evaluateRow(intent.request.rows[0], root),
        rationalValue("0"),
      ) !== 0
    )
      throw Error("Invalid root.");
    members.add(exactText(root));
  }
  const locus = {
    ...draft,
    expression: result.expression,
    label: "Zero locus · " + row.provider,
    yDomain: { min: -10, max: 10, includeMin: true, includeMax: true },
    labOrigin: { ...origin, exactMembers: [...members], bounds: [lo, hi] },
  };
  const errors = validateGraph2DImplicitDraft(locus);
  if (errors.length) throw Error(errors.join(" "));
  return { type: "create-implicit", draft: locus };
}
