import {
  MATHEMATICAL_AST_LIMITS, formatMathematicalExpression, formatMathematicalLatex,
  hashMathematicalAst, parseMathematicalExpression, serializeMathematicalAst, validateMathematicalAst,
  type MathematicalAst, type MathematicalNode, type MathematicalSourceSpan, type MathematicalSymbol,
} from "@math3d/core";

export type ArchitectureAstNode = Readonly<{
  path: string;
  role: string;
  node: MathematicalNode;
  span: MathematicalSourceSpan;
  children: readonly ArchitectureAstNode[];
}>;

export type ArchitectureAstInspection =
  | Readonly<{
      ok: true;
      source: string;
      ast: MathematicalAst;
      root: ArchitectureAstNode;
      nodeCount: number;
      canonicalText: string;
      canonicalJson: string;
      latex: string;
      hash: ReturnType<typeof hashMathematicalAst>;
    }>
  | Readonly<{
      ok: false;
      field: "symbols" | "expression";
      code: "scope" | "syntax" | "limit" | "projection";
      message: string;
      span?: MathematicalSourceSpan;
    }>;

/** Scope is explicitly entered as id:name (or name, which uses name as the ID).
 * The portable AST codec remains the authority for valid names, uniqueness and bounds.
 */
export function parseArchitectureSymbolScope(text: string): readonly MathematicalSymbol[] {
  if (text.length > MATHEMATICAL_AST_LIMITS.maxJsonLength) throw new Error("Scope too long");
  const entries = text.trim() ? text.split(",") : [];
  if (entries.length > MATHEMATICAL_AST_LIMITS.maxSymbols) throw new Error("Too many symbols");
  const symbols = entries.map((entry) => {
    const parts = entry.trim().split(":").map(part => part.trim());
    if (parts.length > 2 || parts.some(part => !part)) throw new Error("Invalid declaration");
    return { id: parts[0], name: parts[1] ?? parts[0] };
  });
  return validateMathematicalAst({ schemaVersion: 1, symbols, root: { kind: "integer", value: "0" } }).symbols;
}

function childrenOf(node: MathematicalNode): readonly Readonly<{ role: string; node: MathematicalNode }>[] {
  switch (node.kind) {
    case "add": return node.args.map((child, i) => ({ role: "Term " + (i + 1), node: child }));
    case "multiply": return node.args.map((child, i) => ({ role: "Factor " + (i + 1), node: child }));
    case "list": return node.args.map((child, i) => ({ role: "Item " + (i + 1), node: child }));
    case "call": return node.args.map((child, i) => ({ role: "Argument " + (i + 1), node: child }));
    case "negate": return [{ role: "Operand", node: node.operand }];
    case "divide": return [{ role: "Numerator", node: node.numerator }, { role: "Denominator", node: node.denominator }];
    case "power": return [{ role: "Base", node: node.base }, { role: "Exponent", node: node.exponent }];
    case "equation": return [{ role: "Left", node: node.left }, { role: "Right", node: node.right }];
    case "integer": case "decimal": case "rational": case "constant": case "symbol": return [];
  }
}

/** Structural display only: no inferred type, mathematical validity, provider or evaluation. */
export function architectureAstNodeLabel(node: MathematicalNode, symbols: readonly MathematicalSymbol[]): string {
  switch (node.kind) {
    case "integer": return "integer · " + node.value;
    case "rational": return "rational · " + node.numerator + "/" + node.denominator;
    case "decimal": return "decimal · " + node.value;
    case "constant": return "constant · " + node.name;
    case "symbol": return "symbol · " + (symbols.find(symbol => symbol.id === node.id)?.name ?? node.id) + " (" + node.id + ")";
    case "call": return "call · " + node.name;
    case "add": case "multiply": case "list": return node.kind + " · " + node.args.length;
    case "negate": case "divide": case "power": case "equation": return node.kind;
  }
}

/** The parser provides paths in ordered-child traversal, including synthetic negate
 * nodes and superscript exponents. Validate the complete one-to-one mapping instead
 * of inferring spans from text or formatted subexpressions.
 */
export function inspectArchitectureAst(source: string, declarations: string): ArchitectureAstInspection {
  let symbols: readonly MathematicalSymbol[];
  try { symbols = parseArchitectureSymbolScope(declarations); }
  catch {
    return { ok: false, field: "symbols", code: "scope", message: "Invalid symbol declarations. Use distinct portable IDs and names, separated by commas (id:name or name)." };
  }
  const parsed = parseMathematicalExpression(source, symbols);
  if (!parsed.ok) return { ok: false, field: "expression", ...parsed.diagnostic };
  try {
    const spans = new Map(parsed.spans.map(entry => [entry.path, entry.span]));
    if (spans.size !== parsed.spans.length) throw new Error("Duplicate source path");
    let nodeCount = 0;
    const project = (node: MathematicalNode, path: string, role: string): ArchitectureAstNode => {
      const span = spans.get(path);
      if (!span || !Number.isInteger(span.start) || !Number.isInteger(span.end) ||
          span.start < 0 || span.end <= span.start || span.end > source.length) throw new Error("Invalid source span");
      spans.delete(path);
      nodeCount++;
      const children = childrenOf(node).map((child, i) => project(child.node, path + "/" + i, child.role));
      if (children.some(child => child.span.start < span.start || child.span.end > span.end)) throw new Error("Child source span outside parent");
      return { path, role, node, span, children };
    };
    const root = project(parsed.ast.root, "root", "Root");
    if (spans.size) throw new Error("Unmapped source path");
    return { ok: true, source, ast: parsed.ast, root, nodeCount,
      canonicalText: formatMathematicalExpression(parsed.ast),
      canonicalJson: serializeMathematicalAst(parsed.ast),
      latex: formatMathematicalLatex(parsed.ast),
      hash: hashMathematicalAst(parsed.ast) };
  } catch {
    return { ok: false, field: "expression", code: "projection", message: "The portable AST could not be displayed with a complete source mapping." };
  }
}

export function findArchitectureAstNode(root: ArchitectureAstNode, path: string): ArchitectureAstNode | undefined {
  if (root.path === path) return root;
  for (const child of root.children) {
    const match = findArchitectureAstNode(child, path);
    if (match) return match;
  }
  return undefined;
}
