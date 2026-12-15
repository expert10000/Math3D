import { describe, expect, it } from "vitest";
import {
  hashMathematicalAst, MATHEMATICAL_AST_LIMITS, parseMathematicalAst, serializeMathematicalAst,
  validateMathematicalAst, validateMathematicalOperation, type MathematicalAst, type MathematicalNode,
} from "../../../packages/core/src/mathematicalAst";

const integer = (value: string): MathematicalNode => ({ kind: "integer", value });
const symbol: MathematicalNode = { kind: "symbol", id: "s_x" };
const fixture: MathematicalAst = {
  schemaVersion: 1, symbols: [{ id: "s_x", name: "x" }],
  root: { kind: "add", args: [{ kind: "power", base: symbol, exponent: integer("2") },
    { kind: "call", name: "sin", args: [symbol] }] },
};
const envelope = (root: unknown, symbols: unknown = []) => ({ schemaVersion: 1, symbols, root });
describe("portable mathematical AST (MK-A02)", () => {
  it("round-trips x²+sin(x), preserving explicit identities and order", () => {
    const encoded = serializeMathematicalAst(fixture);
    expect(parseMathematicalAst(encoded)).toEqual(fixture);
    expect(serializeMathematicalAst(parseMathematicalAst(encoded))).toBe(encoded);
    expect(hashMathematicalAst(fixture)).toMatch(/^sha256:[a-f0-9]{64}$/);
    expect(hashMathematicalAst({ root: fixture.root, symbols: fixture.symbols, schemaVersion: 1 })).toBe(hashMathematicalAst(fixture));
  });
  it("preserves exact big integers, reduced rationals and approximate decimals distinctly", () => {
    for (const root of [integer("9007199254740993"), { kind: "rational", numerator: "-1", denominator: "3" },
      { kind: "decimal", value: "0.333333333333333333333333333333333" }, { kind: "constant", name: "pi" }]) {
      expect(parseMathematicalAst(serializeMathematicalAst(envelope(root))).root).toEqual(root);
    }
    expect(hashMathematicalAst(envelope(integer("1")))).not.toBe(hashMathematicalAst(envelope({kind:"decimal", value:"1"})));
  });
  it("does not do algebraic rewriting or assume commutativity", () => {
    const a = envelope({ kind: "multiply", args: [integer("0"), {kind:"divide", numerator:integer("1"), denominator:integer("0")}] });
    expect(validateMathematicalAst(a).root).toEqual(a.root);
    expect(hashMathematicalAst(envelope({kind:"add", args:[integer("1"),integer("2")]})))
      .not.toBe(hashMathematicalAst(envelope({kind:"add", args:[integer("2"),integer("1")]})));
  });
  it("canonicalizes only declaration order, with immutable detached copies", () => {
    const symbols = [{id:"b",name:"y"}, {id:"a",name:"x"}];
    const raw = envelope({kind:"symbol", id:"a"}, symbols);
    const copy = validateMathematicalAst(raw);
    expect(copy.symbols.map(s => s.id)).toEqual(["a","b"]);
    expect(hashMathematicalAst(raw)).toBe(hashMathematicalAst(envelope(raw.root, [...symbols].reverse())));
    symbols[1]!.name = "changed";
    expect(copy.symbols[0]!.name).toBe("x");
    expect(Object.isFrozen(copy)).toBe(true);
    expect(Object.isFrozen(copy.root)).toBe(true);
    expect(Object.isFrozen(copy.symbols[0])).toBe(true);
  });
  it.each([
    {kind:"integer",value:9007199254740993},
    {kind:"integer",value:"01"},
    {kind:"integer",value:"-0"},
    {kind:"integer",value:"1\n"},
    {kind:"integer",value:"9".repeat(MATHEMATICAL_AST_LIMITS.maxDigits+1)},
    {kind:"rational",numerator:"1",denominator:"0"},
    {kind:"rational",numerator:"2",denominator:"4"},
    {kind:"rational",numerator:"1",denominator:"-2"},
    {kind:"decimal",value:"NaN"},
    {kind:"decimal",value:"1.20"},
    {kind:"constant",name:"tau"},
    {kind:"call",name:"log",args:[integer("2")]},
    {kind:"call",name:"eval",args:[integer("2")]},
    {kind:"call",name:"sin",args:[]},
    {kind:"add",args:[integer("1")]},
    {kind:"symbol",id:"missing"},
    {kind:"integer",value:"1",extra:true},
    {kind:"unknown"},
  ])("rejects malformed or unsupported node %#", root => {
    expect(() => validateMathematicalAst(envelope(root))).toThrow();
  });
  it("supports distinguishable logarithms, equations and bounded lists", () => {
    for (const name of ["ln","log10","log2"]) {
      expect(validateMathematicalAst(envelope({kind:"call",name,args:[integer("2")]})).root).toMatchObject({name});
    }
    expect(validateMathematicalAst(envelope({kind:"equation",left:integer("1"),right:integer("2")})).root.kind).toBe("equation");
    expect(validateMathematicalAst(envelope({kind:"list",args:[integer("1")]})).root.kind).toBe("list");
  });
  it("rejects extra fields, versions, duplicate/unbound symbols and invalid JSON", () => {
    expect(() => validateMathematicalAst({...fixture, schemaVersion:2})).toThrow(/version/);
    expect(() => validateMathematicalAst({...fixture, extra:true})).toThrow();
    expect(() => validateMathematicalAst({...fixture, symbols:[...fixture.symbols,...fixture.symbols]})).toThrow();
    expect(() => validateMathematicalAst({...fixture, symbols:[]})).toThrow();
    expect(() => parseMathematicalAst("{broken")).toThrow();
    expect(() => parseMathematicalAst(" ".repeat(MATHEMATICAL_AST_LIMITS.maxJsonLength+1))).toThrow(/limit/);
  });
  it("rejects cycles, deep trees, tree expansion and oversized collections", () => {
    const cyclic: {kind:string;operand?:unknown} = {kind:"negate"}; cyclic.operand = cyclic;
    expect(() => validateMathematicalAst(envelope(cyclic))).toThrow(/Circular/);
    let deep: unknown = integer("1");
    for (let i=0;i<MATHEMATICAL_AST_LIMITS.maxDepth;i++) deep={kind:"negate",operand:deep};
    expect(() => validateMathematicalAst(envelope(deep))).toThrow(/budget/);
    let wide: unknown = integer("1");
    for (let i=0;i<12;i++) wide={kind:"add",args:[wide,wide]};
    expect(() => validateMathematicalAst(envelope(wide))).toThrow(/budget/);
    expect(() => validateMathematicalAst(envelope({kind:"list",args:Array(MATHEMATICAL_AST_LIMITS.maxItems+1).fill(integer("1"))}))).toThrow();
  });
  it("rejects getters without invoking them, sparse arrays and foreign prototypes", () => {
    let calls=0;
    const getter = {kind:"integer",get value(){calls++;return "1";}};
    expect(() => validateMathematicalAst(envelope(getter))).toThrow();
    expect(calls).toBe(0);
    expect(() => validateMathematicalAst(envelope({kind:"list",args:new Array(1)}))).toThrow();
    expect(() => validateMathematicalAst(envelope(Object.create({kind:"integer",value:"1"})))).toThrow();
    const arr = [integer("1")]; Object.defineProperty(arr,"0",{get(){calls++;return integer("1");}});
    expect(() => validateMathematicalAst(envelope({kind:"list",args:arr}))).toThrow();
    expect(calls).toBe(0);
  });
  it("validates operation payload skeletons without pretending execution", () => {
    const differentiate = {type:"math.symbolic.differentiate",payload:{expression:fixture,variableId:"s_x"}};
    expect(validateMathematicalOperation(differentiate)).toEqual(differentiate);
    expect(() => validateMathematicalOperation({...differentiate,payload:{expression:fixture,variableId:"bad"}})).toThrow();
    const simplify = {type:"math.symbolic.simplify",payload:{expression:fixture}};
    expect(validateMathematicalOperation(simplify)).toEqual(simplify);
    const evaluate = {type:"math.numeric.evaluate",payload:{expression:fixture,bindings:[{symbolId:"s_x",value:integer("3")}]}};
    expect(validateMathematicalOperation(evaluate)).toEqual(evaluate);
    expect(() => validateMathematicalOperation({...evaluate,payload:{expression:fixture,bindings:[]}})).toThrow();
    expect(() => validateMathematicalOperation({...evaluate,payload:{expression:fixture,bindings:[{symbolId:"bad",value:integer("3")}]}})).toThrow();
    expect(() => validateMathematicalOperation({type:"raw.execute",payload:{expression:fixture}})).toThrow();
  });
});
