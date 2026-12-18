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

import { executeNativeMathematicalOperation as execute, validateNativeMathematicalResult as validate } from "@math3d/core";
const simplifyRequest = (text:string, context:unknown = {}) =>
  ({ type:"math.symbolic.simplify", payload:{expression:ast(text),context} });
const zero = {kind:"integer",value:"0"} as const;
const comparison = (relation:string) => ({kind:"comparison",symbolId:"x",relation,value:zero});

describe("MK-N02 native execution context", () => {
  it("binds validated facts, units, frame, arithmetic and branch to the receipt", () => {
    const context = {domain:"real", assumptions:[comparison("ge")], branchPolicy:"principal", coordinateFrame:"world",
      units:[{symbolId:"x",unit:"m"}], arithmetic:"exact"};
    const r = execute(simplifyRequest("sqrt(x^2)",context),8192);
    expect(r).toMatchObject({requestContext:context,value:{root:{kind:"symbol",id:"x"}}});
    expect(() => validate(r, simplifyRequest("sqrt(x^2)",{...context,coordinateFrame:"other"}),8192)).toThrow();
    expect(execute(simplifyRequest("sqrt(x^2)",{domain:"real"}),8192)).toMatchObject({value:{root:{name:"abs"}}});
    expect(execute(simplifyRequest("sqrt(x^2)"),8192)).toMatchObject({
      requestContext:{domain:"unspecified",branchPolicy:"unspecified"},value:{root:{name:"sqrt"}}});
  });
  it("rejects contradictory facts, incompatible units and approximate exact requests", () => {
    expect(() => execute(simplifyRequest("x",{assumptions:[comparison("ge"),comparison("lt")]}),8192)).toThrow(/Contradictory/);
    expect(() => execute(simplifyRequest("x+y",{units:[{symbolId:"x",unit:"m"},{symbolId:"y",unit:"s"}]}),8192)).toThrow(/units/);
    expect(() => execute(simplifyRequest("0.1",{arithmetic:"exact"}),8192)).toThrow(/decimal/);
  });
  it("enforces assumptions on numeric bindings", () => {
    const expression = ast("x");
    const result = execute({type:"math.numeric.evaluate",payload:{expression,
      bindings:expression.symbols.map(s=>({symbolId:s.id,value:zero})),context:{assumptions:[comparison("gt")]}}},4096);
    expect(result).toMatchObject({status:"invalid",value:null,requestContext:{arithmetic:"binary64"}});
  });
});
