import { describe, expect, it } from "vitest";
import { mathematicalExpressionIdentity as identity, exactMathematicalDecimal, parseMathematicalExpression } from "@math3d/core";

const ast = (text: string) => {
  const result = parseMathematicalExpression(text, ["x","y","z"].map(id => ({ id, name: id })));
  if (!result.ok) throw Error(result.diagnostic.message);
  return result.ast;
};
describe("MK-N01 typed scoped expressions", () => {
  it("uses lexical slots and stable free IDs, independent of presentation", () => {
    const bind = (symbolId: string) => ({ binders: [{ symbolId, kind: "lambda" as const }] });
    const body = ast("x + y");
    expect(identity(body, bind("x"))).toBe(identity(ast("z+y"), bind("z")));
    expect(identity(body, bind("x"))).not.toBe(identity(body, bind("y")));
    expect(identity(body)).toBe(identity({ ...body, symbols: body.symbols.map(s => ({ ...s, name: "label"+s.id })) }));
    expect(identity(body)).not.toBe(identity(body, { domains: [{symbolId:"x", domain:"real"}] }));
    expect(() => identity(body, bind("absent"))).toThrow();
  });
  it("retains decimal intent without a binary64 conversion", () => {
    const exact = { ...ast("0.1"), root: exactMathematicalDecimal("0.100") };
    expect(identity(exact)).toBe(identity(ast("rational(1,10)")));
    expect(identity(exact)).not.toBe(identity(ast("0.1")));
    expect(exactMathematicalDecimal("-0.025")).toEqual({kind:"rational",numerator:"-1",denominator:"40"});
  });
});
