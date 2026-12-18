import { describe, expect, it } from "vitest";
import { hashMathematicalAst, parseMathematicalAst, parseMathematicalExpression, MATHEMATICAL_AST_LIMITS } from "@math3d/core";
import { architectureAstNodeLabel, findArchitectureAstNode, inspectArchitectureAst, type ArchitectureAstNode } from "./architectureAstExplorerModel";

const requireInspection = (source: string, scope = "") => {
  const result = inspectArchitectureAst(source, scope);
  if (!result.ok) throw new Error(result.message);
  return result;
};
const flatten = (root: ArchitectureAstNode): ArchitectureAstNode[] => [root, ...root.children.flatMap(flatten)];

describe("MK-ARCH-13 portable AST inspection", () => {
  it("uses the actual v1 parser, preserving every ordered path and source span", () => {
    const source = "x^2 + sin(x)";
    const result = requireInspection(source, "s_x:x");
    const direct = parseMathematicalExpression(source, [{ id: "s_x", name: "x" }]);
    if (!direct.ok) throw new Error(direct.diagnostic.message);
    expect(result.ast).toEqual(direct.ast);
    expect(flatten(result.root).map(({ path, span }) => ({ path, span }))).toEqual(direct.spans);
    expect(result.nodeCount).toBe(6);
    expect(result.root.children.map(child => child.role)).toEqual(["Term 1", "Term 2"]);
    const exponent = findArchitectureAstNode(result.root, "root/0/1")!;
    expect(exponent.role).toBe("Exponent");
    expect(exponent.node).toEqual({ kind: "integer", value: "2" });
    expect(source.slice(exponent.span.start, exponent.span.end)).toBe("2");
    expect(findArchitectureAstNode(result.root, "root/9")).toBeUndefined();
  });

  it("preserves exact large integer, rational, decimal and explicit symbol identity", () => {
    const result = requireInspection("[9007199254740993,rational(-2,3),0.125,x]", "s_independent:x");
    expect(result.root.children.map(row => row.node)).toEqual([
      { kind: "integer", value: "9007199254740993" }, { kind: "rational", numerator: "-2", denominator: "3" },
      { kind: "decimal", value: "0.125" }, { kind: "symbol", id: "s_independent" },
    ]);
    expect(architectureAstNodeLabel(result.root.children[0].node, result.ast.symbols)).toBe("integer · 9007199254740993");
    expect(architectureAstNodeLabel(result.root.children[3].node, result.ast.symbols)).toBe("symbol · x (s_independent)");
    expect(parseMathematicalAst(result.canonicalJson)).toEqual(result.ast);
    expect(result.hash).toBe(hashMathematicalAst(result.ast));
    const reparsed = parseMathematicalExpression(result.canonicalText, result.ast.symbols);
    if (!reparsed.ok) throw new Error(reparsed.diagnostic.message);
    expect(reparsed.ast).toEqual(result.ast);
    expect(result.latex.includes("9007199254740993")).toBe(true);
  });

  it("maps binary and n-ary child roles, grouping, subtraction, superscripts and constants", () => {
    const source = "[add(x,pi,e),multiply(2,x,i),x/(x-1),x²,-x,x=1,[]]";
    const result = requireInspection(source, "x");
    const rows = flatten(result.root);
    expect(rows.map(row => row.path).length).toBe(new Set(rows.map(row => row.path)).size);
    expect(result.root.children.map(row => row.node.kind)).toEqual(["add","multiply","divide","power","negate","equation","list"]);
    expect(result.root.children[1].children.map(row => row.role)).toEqual(["Factor 1","Factor 2","Factor 3"]);
    expect(result.root.children[2].children.map(row => row.role)).toEqual(["Numerator","Denominator"]);
    expect(result.root.children[5].children.map(row => row.role)).toEqual(["Left","Right"]);
    const subtraction = findArchitectureAstNode(result.root, "root/2/1/1")!;
    expect(subtraction.node.kind).toBe("negate");
    expect(source.slice(subtraction.span.start, subtraction.span.end)).toBe("-1");
    const superscript = findArchitectureAstNode(result.root, "root/3/1")!;
    expect(source.slice(superscript.span.start, superscript.span.end)).toBe("²");
    expect(result.root.children[6].children).toHaveLength(0);
  });

  it("keeps structure and symbol scope in identity rather than claiming algebraic equivalence", () => {
    const a = requireInspection("x + 1", "s_x:x");
    const b = requireInspection("  x+1  ", "s_x:x");
    const c = requireInspection("1+x", "s_x:x");
    const d = requireInspection("x+1", "other:x");
    expect(a.hash).toBe(b.hash);
    expect(a.hash === c.hash).toBe(false);
    expect(a.hash === d.hash).toBe(false);
    // Structurally valid does not imply mathematically defined.
    expect(requireInspection("1/0").root.node.kind).toBe("divide");
  });

  it("fails closed on invalid scope, syntax and injection without retaining a result", () => {
    for (const scope of ["x,x", "a:x,b:x", "a:x,a:y", "a:", "x,", "x:y:z", "x;bad"]) {
      expect(inspectArchitectureAst("x", scope)).toMatchObject({ ok: false, field: "symbols", code: "scope" });
    }
    const unknown = inspectArchitectureAst("sin(y)", "x");
    expect(unknown).toMatchObject({ ok: false, field: "expression", code: "scope", span: { start: 4, end: 5 } });
    expect(inspectArchitectureAst("sin(", "x")).toMatchObject({ ok: false, field: "expression", code: "syntax" });
    expect(inspectArchitectureAst("x;globalThis", "x")).toMatchObject({ ok: false, field: "expression", code: "syntax" });
    expect("root" in unknown).toBe(false);
  });

  it("respects existing parser and codec resource limits without introducing a second grammar", () => {
    expect(inspectArchitectureAst(" ".repeat(MATHEMATICAL_AST_LIMITS.maxJsonLength + 1), "")).toMatchObject({ ok: false, code: "limit" });
    const tooManySymbols = Array.from({ length: MATHEMATICAL_AST_LIMITS.maxSymbols + 1 }, (_, i) => "x" + i).join(",");
    expect(inspectArchitectureAst("1", tooManySymbols)).toMatchObject({ ok: false, field: "symbols" });
    expect(inspectArchitectureAst("(".repeat(200) + "x" + ")".repeat(200), "x")).toMatchObject({ ok: false, field: "expression" });
  });
});
