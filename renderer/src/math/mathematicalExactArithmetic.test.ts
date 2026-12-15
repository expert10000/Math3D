import { describe, expect, it } from "vitest";
import {
  addExact, compareExact, divideExact, gcdExact, lcmExact, makeExactInteger, makeExactRational,
  MATHEMATICAL_EXACT_LIMITS, MathematicalArithmeticError, multiplyExact, negateExact, parseExactMathematicalValue,
  powerExact, serializeExactMathematicalValue, subtractExact, validateExactMathematicalValue,
  type MathematicalArithmeticErrorCode, type MathematicalExactValue,
} from "../../../packages/core/src/mathematicalExactArithmetic";
import { validateMathematicalAst } from "../../../packages/core/src/mathematicalAst";
import { typeOfMathematicalScalarValue } from "../../../packages/core/src/mathematicalTypes";

const int = (value: string) => ({ kind: "integer", value });
const rat = (numerator: string, denominator: string) => ({ kind: "rational", numerator, denominator });
const I = makeExactInteger, Q = makeExactRational;
function expectCode(operation: () => unknown, code: MathematicalArithmeticErrorCode) {
  try { operation(); }
  catch (error) {
    expect(error).toBeInstanceOf(MathematicalArithmeticError);
    expect(error).toMatchObject({ code });
    return;
  }
  throw new Error("Expected exact arithmetic error " + code);
}

describe("MK-A04 native exact arithmetic", () => {
  it("adds, subtracts, multiplies and compares signed integers exactly above JS safe range", () => {
    const a=I("9007199254740993"), b=I("-9007199254740992");
    expect(addExact(a,b)).toEqual(int("1"));
    expect(subtractExact(a,b)).toEqual(int("18014398509481985"));
    expect(multiplyExact(a,I("2"))).toEqual(int("18014398509481986"));
    expect(compareExact(a, I("9007199254740992"))).toBe(1);
    expect(negateExact(a)).toEqual(int("-9007199254740993"));
    expect(negateExact(I("0"))).toEqual(int("0"));
  });
  it("constructs canonical reduced rationals, moving denominator sign and normalizing zero", () => {
    expect(Q("-2","-4")).toEqual(rat("1","2"));
    expect(Q("2","-4")).toEqual(rat("-1","2"));
    expect(Q("0","-99")).toEqual(rat("0","1"));
    expect(Q("-12","4")).toEqual(rat("-3","1"));
    expect(Object.isFrozen(Q("2","4"))).toBe(true);
    expect(Object.isFrozen(I("1"))).toBe(true);
    expect(validateMathematicalAst({schemaVersion:1,symbols:[],root:Q("-2","-4")}).root).toEqual(rat("1","2"));
  });
  it("computes rational operations without approximating, retaining rational representation", () => {
    expect(addExact(Q("1","3"), Q("1","6"))).toEqual(rat("1","2"));
    expect(subtractExact(Q("1","3"), Q("5","6"))).toEqual(rat("-1","2"));
    expect(multiplyExact(Q("-2","3"), Q("9","4"))).toEqual(rat("-3","2"));
    expect(divideExact(Q("2","3"), Q("-4","5"))).toEqual(rat("-5","6"));
    expect(divideExact(I("6"), I("3"))).toEqual(rat("2","1"));
    expect(addExact(I("2"), Q("-2","1"))).toEqual(rat("0","1"));
    expect(negateExact(Q("3","4"))).toEqual(rat("-3","4"));
    expect(typeOfMathematicalScalarValue(addExact(Q("1","3"), Q("1","6")))).toEqual({kind:"scalar",domain:"rational",exactness:"exact"});
  });
  it("compares mixed exact domains by cross-products", () => {
    expect(compareExact(I("-2"), Q("-3","2"))).toBe(-1);
    expect(compareExact(Q("4","2"), I("2"))).toBe(0);
    expect(compareExact(Q("1","3"), Q("33333333333333333333","100000000000000000000"))).toBe(1);
    expect(compareExact(Q("-1","3"), Q("-2","3"))).toBe(1);
  });
  it("computes nonnegative gcd/lcm with signed and zero inputs", () => {
    expect(gcdExact(I("84"),I("30"))).toEqual(int("6"));
    expect(gcdExact(I("-84"),I("30"))).toEqual(int("6"));
    expect(gcdExact(I("0"),I("-30"))).toEqual(int("30"));
    expect(gcdExact(I("0"),I("0"))).toEqual(int("0"));
    expect(lcmExact(I("-84"),I("30"))).toEqual(int("420"));
    expect(lcmExact(I("0"),I("-30"))).toEqual(int("0"));
    expect(lcmExact(I("0"),I("0"))).toEqual(int("0"));
    expectCode(() => gcdExact(Q("2","1"),I("3")), "integer-required");
  });
  it("uses integer exponentiation with exact inverses and explicit zero policy", () => {
    expect(powerExact(I("-2"),I("5"))).toEqual(int("-32"));
    expect(powerExact(I("-2"),I("6"))).toEqual(int("64"));
    expect(powerExact(I("-2"),I("-3"))).toEqual(rat("-1","8"));
    expect(powerExact(Q("-2","3"),I("-3"))).toEqual(rat("-27","8"));
    expect(powerExact(Q("2","3"),I("3"))).toEqual(rat("8","27"));
    expect(powerExact(Q("2","3"),I("0"))).toEqual(rat("1","1"));
    expect(powerExact(I("7"),I("0"))).toEqual(int("1"));
    expect(powerExact(I("0"),I("3"))).toEqual(int("0"));
    expectCode(() => powerExact(I("0"),I("0")), "indeterminate-power");
    expectCode(() => powerExact(I("0"),I("-1")), "division-by-zero");
    expectCode(() => powerExact(I("4"),Q("1","2")), "integer-required");
    expectCode(() => powerExact(I("4"),Q("2","1")), "integer-required");
  });
  it("reports all zero-denominator and zero-divisor errors without NaN or Infinity", () => {
    expectCode(() => Q("1","0"), "division-by-zero");
    expectCode(() => Q("0","0"), "division-by-zero");
    expectCode(() => divideExact(I("1"),I("0")), "division-by-zero");
    expectCode(() => divideExact(Q("1","3"),Q("0","1")), "division-by-zero");
    expectCode(() => validateExactMathematicalValue(rat("1","0")), "division-by-zero");
  });
  it.each(["01","-0","+1","1.2","1e3","1\n"," 1","1 ","","--1"])("rejects noncanonical integer %s", value => {
    expectCode(() => I(value), "invalid-exact-value");
  });
  it.each([
    {kind:"decimal",value:"1"}, {kind:"integer",value:9007199254740993}, {kind:"integer",value:"1",extra:true},
    {kind:"rational",numerator:"2",denominator:"4"}, {kind:"rational",numerator:"1",denominator:"-2"},
    {kind:"complex",real:int("1"),imaginary:int("2")}, null, "2", 2n,
  ])("rejects invalid/non-exact/noncanonical literal %#", value => {
    expectCode(() => validateExactMathematicalValue(value), "invalid-exact-value");
  });
  it("rejects accessors without invoking them", () => {
    let calls=0;
    const value={kind:"integer",get value(){calls++;return "1"}};
    expectCode(() => validateExactMathematicalValue(value), "invalid-exact-value");
    expect(calls).toBe(0);
    expectCode(() => validateExactMathematicalValue(Object.create(int("2"))), "invalid-exact-value");
  });
  it("round-trips JSON-safe frozen exact literals through the canonical AST codec", () => {
    const n=I("9007199254740999999999999999999999999999");
    for (const value of [n,Q("-17","30"),Q("0","1")]) {
      const encoded=serializeExactMathematicalValue(value), decoded=parseExactMathematicalValue(encoded);
      expect(decoded).toEqual(value);
      expect(Object.isFrozen(decoded)).toBe(true);
      expect(serializeExactMathematicalValue(decoded)).toBe(encoded);
      expect(validateMathematicalAst({schemaVersion:1,symbols:[],root:decoded}).root).toEqual(value);
    }
    expectCode(() => parseExactMathematicalValue("{"), "invalid-exact-value");
    expectCode(() => parseExactMathematicalValue(" ".repeat(MATHEMATICAL_EXACT_LIMITS.maxJsonLength+1)), "resource-limit");
  });
  it("enforces input, output and power work limits before unbounded computation", () => {
    const large="9".repeat(MATHEMATICAL_EXACT_LIMITS.maxDigits);
    const max=I(large);
    expect(max).toEqual(int(large));
    expectCode(() => I(large+"9"), "resource-limit");
    expectCode(() => validateExactMathematicalValue(int(large+"9")), "resource-limit");
    expectCode(() => addExact(max,I("1")), "resource-limit");
    expectCode(() => multiplyExact(max,I("2")), "resource-limit");
    expectCode(() => lcmExact(max,I("2")), "resource-limit");
    expect(powerExact(I("2"),I("850"))).toEqual(int((2n**850n).toString()));
    expectCode(() => powerExact(I("2"),I("851")), "resource-limit");
    expectCode(() => powerExact(I("1"),I(String(MATHEMATICAL_EXACT_LIMITS.maxPowerExponent+1))), "resource-limit");
    expectCode(() => powerExact(Q("1","2"),I("851")), "resource-limit");
    expect(powerExact(I("-1"),I("-4096"))).toEqual(rat("1","1"));
  });
  it("allows reduced outputs even if unreduced rational intermediates exceed output budget", () => {
    const large="9".repeat(MATHEMATICAL_EXACT_LIMITS.maxDigits);
    expect(multiplyExact(Q(large,"2"),Q("2",large))).toEqual(rat("1","1"));
    expect(divideExact(Q(large,"2"),Q(large,"2"))).toEqual(rat("1","1"));
    expect(addExact(Q("1",large),Q("-1",large))).toEqual(rat("0","1"));
    expectCode(() => multiplyExact(Q(large,"2"),Q("3","2")), "resource-limit");
  });
  it("checks seeded algebraic properties and normalization against independent cross products", () => {
    let state=0x5a17c9e3;
    const next=()=>{state ^= state<<13;state ^= state>>>17;state ^= state<<5;return state>>>0;};
    const sample=()=>Q(String(next()%2001-1000),String(next()%999+1));
    const pair=(v:MathematicalExactValue):[bigint,bigint]=>v.kind==="integer"?[BigInt(v.value),1n]:[BigInt(v.numerator),BigInt(v.denominator)];
    const eq=(v:MathematicalExactValue,n:bigint,d:bigint)=>{
      const [vn,vd]=pair(v); expect(vn*d).toBe(n*vd); expect(vd>0n).toBe(true);
      if(v.kind==="rational") expect(gcdExact(I(v.numerator),I(v.denominator))).toEqual(int("1"));
    };
    for(let i=0;i<100;i++){
      const a=sample(),b=sample(),c=sample();
      const [an,ad]=pair(a),[bn,bd]=pair(b);
      eq(addExact(a,b),an*bd+bn*ad,ad*bd);
      eq(subtractExact(a,b),an*bd-bn*ad,ad*bd);
      eq(multiplyExact(a,b),an*bn,ad*bd);
      if(bn!==0n) eq(divideExact(a,b),an*bd,ad*bn);
      expect(multiplyExact(a,addExact(b,c))).toEqual(addExact(multiplyExact(a,b),multiplyExact(a,c)));
      expect(addExact(addExact(a,b),c)).toEqual(addExact(a,addExact(b,c)));
      expect(addExact(a,negateExact(a))).toEqual(rat("0","1"));
      expect(compareExact(a,b)).toBe(an*bd<bn*ad?-1:an*bd>bn*ad?1:0);
    }
  });
});
