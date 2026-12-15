import { graph2DCalculusSource } from "./graph2dCalculusSource";
import { portableGraphNumericAst } from "./mathematicalNumericPreview";
import { integrateMathematicalNumeric, type MathematicalQuadratureSettings, type MathematicalQuadratureControl } from "./mathematicalQuadrature";
import type { Graph2DDocument } from "./graph2dDocument";

/** Preview only: retain the source AST, parameter snapshot, and authored interval. No legacy fallback. */
export function integrateGraph2DNativeQuadrature(document: Graph2DDocument, objectId: string,
  settings: Omit<MathematicalQuadratureSettings, "domain">, control: MathematicalQuadratureControl = {}) {
  const { object, variables } = graph2DCalculusSource(document, objectId);
  const expression = portableGraphNumericAst(object.expression.ast, ["x", ...Object.keys(variables)]);
  if (!expression) throw new TypeError("This Graph expression is outside the native numerical recipe subset.");
  const allowed = new Set(expression.symbols.map(s => s.id));
  const bindings = Object.fromEntries(Object.entries(variables).filter(([id]) => id !== "x" && allowed.has(id)));
  return integrateMathematicalNumeric({ expression, variableId: "x", bindings, settings: { ...settings, domain: object.domain } }, control);
}
