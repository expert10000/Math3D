import { GRAPH2D_EXPRESSION_AST_VERSION, GRAPH2D_EXPRESSION_MAX_DEPTH, GRAPH2D_EXPRESSION_MAX_NODES, GRAPH2D_FUNCTIONS,
  type Graph2DExpressionAst, type Graph2DExpressionNode } from "./mathExpressionRealAst";
import { normalizeGraphMathExpressionNode } from "./mathExpressionService";
import { portableAstFromLegacyTree, prepareMathExpressionWithPortableAst } from "./mathematicalLegacyBridge";
import { compileMathematicalNumericExpression, type MathematicalNumericPlan } from "./mathematicalNumericEvaluator";

/** The existing parser remains authoritative. Unsupported conversion falls back at compile time only. */
export function portableGraphNumericAst(ast: Graph2DExpressionAst, variables: readonly string[]) {
  try {
    if (ast.version !== GRAPH2D_EXPRESSION_AST_VERSION || variables.length > 17) return null;
    // Do not widen the legacy evaluator's accepted tree depth or reserved constant meaning.
    let nodes = 0;
    const valid = (node: Graph2DExpressionNode, depth: number): boolean => {
      if (++nodes > GRAPH2D_EXPRESSION_MAX_NODES || depth > GRAPH2D_EXPRESSION_MAX_DEPTH + 1) return false;
      switch (node.kind) {
        case "number": case "symbol": return true;
        case "unary": return valid(node.operand, depth + 1);
        case "binary": return valid(node.left, depth + 1) && valid(node.right, depth + 1);
        case "call": return valid(node.argument, depth + 1) && (!node.secondArgument||valid(node.secondArgument,depth+1));
      }
    };
    if (!valid(ast.root, 0)) return null;
    const reserved = new Set<string>(["pi", "e", "tau", ...GRAPH2D_FUNCTIONS]);
    const scope = variables.filter(name => !reserved.has(name));
    return portableAstFromLegacyTree(normalizeGraphMathExpressionNode(ast.root), "graph", scope);
  } catch { return null; }
}

export function compileGraph2DNumericPreview(ast: Graph2DExpressionAst, variables: readonly string[]): MathematicalNumericPlan | null {
  const portable = portableGraphNumericAst(ast, variables);
  try { return portable ? compileMathematicalNumericExpression(portable) : null; } catch { return null; }
}

export function compileRealNumericPreview(source: string, variables: readonly string[]): MathematicalNumericPlan | null {
  const bridge = prepareMathExpressionWithPortableAst(source, "real", variables, true);
  if (!bridge.portable) return null;
  try { return compileMathematicalNumericExpression(bridge.portable.ast); } catch { return null; }
}
