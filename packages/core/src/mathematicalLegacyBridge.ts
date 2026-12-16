import { MATHEMATICAL_AST_LIMITS, MATHEMATICAL_FUNCTIONS, validateMathematicalAst,
  type MathematicalAst, type MathematicalCallName, mathematicalCallArity, type MathematicalNode } from "./mathematicalAst";
import { formatMathematicalExpression, formatMathematicalLatex, parseMathematicalExpression } from "./mathematicalParser";
import { prepareMathExpression, type MathExpressionNode, type MathExpressionProfile,
  type MathExpressionResult } from "./mathExpressionService";

export type MathematicalLegacyBridgeResult = Readonly<{
  /** Evaluation and diagnostics always come from the original profile-specific parser. */
  legacy: MathExpressionResult;
  mode: "legacy" | "portable-inspection" | "legacy-fallback" | "invalid";
  reason?: string;
  portable?: Readonly<{ ast: MathematicalAst; text: string; latex: string }>;
}>;
const functions = new Set<string>(MATHEMATICAL_FUNCTIONS);
class UnsupportedBridge extends Error {}

/** Shared one-way translation of an already parsed supported legacy tree. */
export function portableAstFromLegacyTree(tree: MathExpressionNode, profile: "graph" | "real",
  scope: readonly string[]): MathematicalAst {
  const symbols = scope.map(name => ({ id:name, name }));
  const declared = new Set(scope);
  let count=0;
  function translate(n: MathExpressionNode, depth: number): MathematicalNode {
    if (depth > MATHEMATICAL_AST_LIMITS.maxDepth || ++count > MATHEMATICAL_AST_LIMITS.maxNodes)
      throw new UnsupportedBridge("Legacy tree exceeds portable AST limits.");
    const child=(v:MathExpressionNode)=>translate(v,depth+1);
    switch(n.kind) {
      case "number": {
        // Legacy numeric leaves already passed through IEEE-754, including Real's pi/e constants.
        // Never reconstruct exact integers/rationals from their rounded values.
        if (!Number.isFinite(n.value) || Object.is(n.value,-0)) throw new UnsupportedBridge("Numeric leaf is not portable.");
        const r=parseMathematicalExpression("decimal("+String(n.value)+")");
        if (!r.ok) throw new UnsupportedBridge("Numeric leaf exceeds portable decimal limits.");
        return r.ast.root;
      }
      case "symbol":
        if (declared.has(n.name)) return {kind:"symbol",id:n.name};
        if (n.name==="pi" || n.name==="e") return {kind:"constant",name:n.name};
        throw new UnsupportedBridge("Legacy constant '"+n.name+"' is not in the portable dialect.");
      case "unary": return {kind:"negate",operand:child(n.operand)};
      case "binary": {
        const a=child(n.left), b=child(n.right);
        switch(n.operator) {
          case "+": return {kind:"add",args:[a,b]};
          case "-": return {kind:"add",args:[a,{kind:"negate",operand:b}]};
          case "*": return {kind:"multiply",args:[a,b]};
          case "/": return {kind:"divide",numerator:a,denominator:b};
          case "^": return {kind:"power",base:a,exponent:b};
        }
        throw new UnsupportedBridge("Legacy operator is not in the portable dialect.");
      }
      case "call": {
        // Graph log is base 10; Real log is natural. Do not equate these spellings.
        const name=n.name==="log" ? profile==="graph"?"log10":"ln" : n.name;
        if (!functions.has(name) || n.arguments.length!==mathematicalCallArity(name))
          throw new UnsupportedBridge("Legacy function '"+n.name+"' is not in the portable dialect.");
        return {kind:"call",name:name as MathematicalCallName,args:n.arguments.length===2?[child(n.arguments[0]),child(n.arguments[1])]:[child(n.arguments[0])]};
      }
    }
  }
  return validateMathematicalAst({schemaVersion:1,symbols,root:translate(tree,1)});
}

/** A07 is deliberately one-way and opt-in. Never replace or round-trip saved source text. */
export function prepareMathExpressionWithPortableAst(source: string, profile: MathExpressionProfile,
  variables: readonly string[], enabled = false): MathematicalLegacyBridgeResult {
  const legacy = prepareMathExpression(source, profile, variables);
  if (!legacy.ast) return Object.freeze({ legacy, mode: "invalid", reason: legacy.error?.message ?? "Invalid legacy expression." });
  if (!enabled) return Object.freeze({ legacy, mode: "legacy" });
  if (profile === "complex") return Object.freeze({ legacy, mode: "legacy-fallback", reason:"Complex branch translation is not enabled." });
  try {
    const ast=portableAstFromLegacyTree(legacy.ast.normalized,profile,legacy.ast.scope);
    const text=formatMathematicalExpression(ast);
    const roundtrip=parseMathematicalExpression(text,ast.symbols);
    // Canonical structure must be recoverable by A06 before advertising inspection support.
    if (!roundtrip.ok || JSON.stringify(roundtrip.ast)!==JSON.stringify(ast))
      throw new UnsupportedBridge("Portable text did not round-trip the translated tree.");
    return Object.freeze({legacy,mode:"portable-inspection",portable:Object.freeze({ast,text,latex:formatMathematicalLatex(ast)})});
  } catch(e) {
    return Object.freeze({legacy,mode:"legacy-fallback",reason:e instanceof UnsupportedBridge?e.message:"Legacy tree exceeds portable AST constraints."});
  }
}
