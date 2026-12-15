import { describe, expect, it } from "vitest";
import {
  classifyMathematicalCoercion, inferMathematicalAstType, inferMathematicalBinaryType, typeOfMathematicalScalarValue,
  validateMathematicalScalarValue, validateMathematicalType, type MathematicalDomain, type MathematicalExactness,
  type MathematicalScalarType,
} from "../../../packages/core/src/mathematicalTypes";
const scalar = (domain: MathematicalDomain, exactness: MathematicalExactness = "exact"): MathematicalScalarType =>
  ({ kind: "scalar", domain, exactness });
const Z = scalar("integer"), Q = scalar("rational"), R = scalar("real"), C = scalar("complex");
const approx = scalar("real", "approximate");
const vec = (length: number, element = Q) => ({ kind: "vector", length, element });
const mat = (rows: number, columns: number, element = Q) => ({ kind: "matrix", rows, columns, element });
const int = (value: string) => ({ kind: "integer", value });
const rat = (numerator: string, denominator: string) => ({ kind: "rational", numerator, denominator });
const dec = (value: string) => ({ kind: "decimal", value });
const ast = (root: unknown, symbols: unknown[] = []) => ({ schemaVersion: 1, symbols, root });
const call = (name: string, arg: unknown) => ({ kind: "call", name, args: [arg] });
const val = (value: unknown) => ({ status: "value", value });
describe("MK-A03 typed mathematical contracts", () => {
  it.each([
    Z,Q,R,C,approx,scalar("complex","approximate"),scalar("real","unknown"),
    vec(3),mat(2,3),
    {kind:"interval",element:R,lowerClosed:false,upperClosed:true},
    {kind:"finite-set",element:C},
    {kind:"equation",element:Q},
    {kind:"function",parameters:[R,Q],result:C},
    {kind:"parameter",id:"radius",valueType:R},
  ])("validates descriptor %#", type => {
    const checked = validateMathematicalType(type);
    expect(checked).toEqual(type);
    expect(Object.isFrozen(checked)).toBe(true);
  });
  it.each([
    scalar("integer","approximate"), scalar("rational","unknown"),
    {kind:"scalar",domain:"finite-field",exactness:"exact"},
    {kind:"scalar",domain:"real",exactness:"invalid"},
    vec(0),vec(-2),vec(1.5),vec(129),mat(128,128),
    mat(2,0),{kind:"interval",element:C,lowerClosed:true,upperClosed:false},
    {kind:"interval",element:Z,lowerClosed:true,upperClosed:false},
    {kind:"interval",element:R,lowerClosed:"true",upperClosed:false},
    {kind:"tensor",shape:[2,2,2]}, {kind:"function",parameters:[vec(3)],result:R},
    {kind:"parameter",id:"bad name",valueType:R}, {...Q,extra:true},
  ])("rejects malformed or unsupported descriptor %#", value => {
    expect(() => validateMathematicalType(value)).toThrow();
  });
  it("copies descriptors and rejects getters and sparse signatures", () => {
    const source = mat(2,3,{...Q});
    const result = validateMathematicalType(source);
    expect(result.kind).toBe("matrix");
    if (result.kind !== "matrix") throw new Error("Expected matrix");
    expect(Object.isFrozen(result.element)).toBe(true);
    let getterCalls = 0;
    expect(() => validateMathematicalType({kind:"scalar",get domain(){getterCalls++;return "real"},exactness:"exact"})).toThrow();
    expect(getterCalls).toBe(0);
    expect(() => validateMathematicalType({kind:"function",parameters:new Array(1),result:R})).toThrow();
    expect(() => validateMathematicalType(Object.create(Q))).toThrow();
  });
  it("classifies exact integers, rationals and approximate reals without converting digits", () => {
    expect(typeOfMathematicalScalarValue(int("9007199254740993"))).toEqual(Z);
    expect(typeOfMathematicalScalarValue(rat("1","3"))).toEqual(Q);
    expect(typeOfMathematicalScalarValue(dec("0.333333333333333333333333333"))).toEqual(approx);
    expect(validateMathematicalScalarValue(int("9007199254740993"))).toEqual(int("9007199254740993"));
  });
  it("supports exact and approximate rectangular complex representations", () => {
    const exact = {kind:"complex",real:rat("1","3"),imaginary:int("-2")};
    const approximate = {kind:"complex",real:dec("0.2"),imaginary:int("2")};
    expect(validateMathematicalScalarValue(exact)).toEqual(exact);
    expect(typeOfMathematicalScalarValue(exact)).toEqual(C);
    expect(typeOfMathematicalScalarValue(approximate)).toEqual(scalar("complex","approximate"));
    expect(() => validateMathematicalScalarValue({...exact,imaginary:rat("1","0")})).toThrow();
    expect(() => validateMathematicalScalarValue({...exact,real:approximate})).toThrow();
  });
  it("classifies domain widening and refuses implicit approximation/narrowing", () => {
    expect(classifyMathematicalCoercion(Z,Q)).toBe("widening");
    expect(classifyMathematicalCoercion(Q,R)).toBe("widening");
    expect(classifyMathematicalCoercion(R,C)).toBe("widening");
    expect(classifyMathematicalCoercion(Q,approx)).toBe("explicit-approximation-required");
    expect(classifyMathematicalCoercion(approx,R)).toBe("unsupported");
    expect(classifyMathematicalCoercion(C,R)).toBe("unsupported");
    expect(classifyMathematicalCoercion(Q,Z)).toBe("unsupported");
    expect(classifyMathematicalCoercion(approx,scalar("complex","approximate"))).toBe("widening");
    expect(classifyMathematicalCoercion(scalar("real","unknown"),R)).toBe("unsupported");
    expect(classifyMathematicalCoercion(Q,Q)).toBe("identity");
  });
  it("keeps rational-plus-rational exact and never upgrades approximate inputs", () => {
    expect(inferMathematicalBinaryType("add",Q,Q)).toMatchObject(val(Q));
    expect(inferMathematicalBinaryType("add",Z,Q)).toMatchObject(val(Q));
    expect(inferMathematicalBinaryType("multiply",Q,approx)).toMatchObject(val(approx));
    expect(inferMathematicalBinaryType("add",R,scalar("real","unknown"))).toMatchObject(val(scalar("real","unknown")));
  });
  it("represents division as a conditional type, not a computed value", () => {
    expect(inferMathematicalBinaryType("divide",Z,Z)).toMatchObject({
      status:"conditional",value:Q,conditions:[{requirement:"nonzero",target:"right-operand"}],
    });
    expect(inferMathematicalBinaryType("divide",vec(3,Z),Z)).toMatchObject({status:"conditional",value:vec(3,Q)});
    expect(inferMathematicalBinaryType("divide",mat(2,2),mat(2,2))).toMatchObject({status:"unsupported"});
  });
  it("distinguishes scalar/vector/matrix and supports explicit linear products", () => {
    expect(inferMathematicalBinaryType("multiply",mat(2,3),mat(3,4))).toMatchObject(val(mat(2,4)));
    expect(inferMathematicalBinaryType("multiply",mat(2,3),vec(3))).toMatchObject(val(vec(2)));
    expect(inferMathematicalBinaryType("multiply",mat(2,3),approx)).toMatchObject(val(mat(2,3,approx)));
    expect(inferMathematicalBinaryType("add",vec(3),vec(3,approx))).toMatchObject(val(vec(3,approx)));
    expect(inferMathematicalBinaryType("multiply",vec(3),vec(3))).toMatchObject({status:"unsupported"});
    expect(inferMathematicalBinaryType("multiply",mat(128,1),mat(1,128))).toMatchObject({status:"unsupported"});
  });
  it.each([
    ["add",mat(2,3),mat(3,2)],["add",vec(2),vec(3)],["add",Q,vec(3)],
    ["multiply",mat(2,3),mat(2,4)],["multiply",mat(2,3),vec(2)],
  ] as const)("rejects incompatible shape %#", (operation,left,right) => {
    expect(inferMathematicalBinaryType(operation,left,right)).toMatchObject({status:"unsupported",diagnostics:[{code:"incompatible-shape"}]});
  });
  it("infers exact scalar constants and mixed expression types", () => {
    expect(inferMathematicalAstType(ast({kind:"constant",name:"pi"}))).toMatchObject(val(R));
    expect(inferMathematicalAstType(ast({kind:"constant",name:"i"}))).toMatchObject(val(C));
    expect(inferMathematicalAstType(ast({kind:"add",args:[rat("1","3"),rat("1","6")]}))).toMatchObject(val(Q));
    expect(inferMathematicalAstType(ast({kind:"add",args:[rat("1","3"),dec("0.2")]}))).toMatchObject(val(approx));
    expect(inferMathematicalAstType(ast({kind:"equation",left:int("2"),right:rat("1","3")}))).toMatchObject(val({kind:"equation",element:Q}));
  });
  it("does not assume free variables are real or interpret list as vector", () => {
    const expression = ast({kind:"symbol",id:"x"},[{id:"x",name:"x"}]);
    expect(inferMathematicalAstType(expression)).toMatchObject({status:"unresolved",diagnostics:[{code:"unknown-symbol-type"}]});
    expect(inferMathematicalAstType(expression,[{symbolId:"x",type:Q}])).toMatchObject(val(Q));
    expect(() => inferMathematicalAstType(expression,[{symbolId:"y",type:Q}])).toThrow();
    expect(() => inferMathematicalAstType(expression,[{symbolId:"x",type:Q},{symbolId:"x",type:R}])).toThrow();
    expect(inferMathematicalAstType(ast({kind:"list",args:[int("1"),int("2")]}))).toMatchObject({status:"unresolved",diagnostics:[{code:"ambiguous-collection"}]});
  });
  it("preserves branch obligations rather than assuming real or principal domains", () => {
    const i = {kind:"constant",name:"i"};
    const log = ast(call("ln",i));
    expect(inferMathematicalAstType(log)).toMatchObject({status:"unresolved",diagnostics:[{code:"branch-policy-required"}]});
    expect(inferMathematicalAstType(log,[],"principal")).toMatchObject({status:"conditional",value:C,branchPolicy:"principal",conditions:[{requirement:"defined"}]});
    expect(inferMathematicalAstType(ast(call("sqrt",int("-1"))))).toMatchObject({status:"conditional",value:R});
    expect(inferMathematicalAstType(ast(call("abs",i)))).toMatchObject(val(R));
    expect(inferMathematicalAstType(ast({kind:"power",base:i,exponent:rat("1","2")}))).toMatchObject({status:"unresolved",diagnostics:[{code:"branch-policy-required"}]});
  });
  it("does not drop domain obligations inside nested expressions", () => {
    const division={kind:"divide",numerator:int("1"),denominator:int("0")};
    expect(inferMathematicalAstType(ast(division))).toMatchObject({status:"conditional"});
    expect(inferMathematicalAstType(ast({kind:"multiply",args:[int("0"),division]}))).toMatchObject({status:"unresolved"});
    expect(inferMathematicalAstType(ast({kind:"power",base:int("0"),exponent:int("0")}))).toMatchObject({status:"unresolved"});
  });
});
