import { it, expect } from "vitest";
import { lowerLanguage } from "../../../packages/core/src/languageLowering";
import {
  serializeMathematicalAst,
  parseMathematicalAst,
  hashMathematicalAst,
} from "../../../packages/core/src/mathematicalAst";
function math(s: string) {
  const [v] = lowerLanguage(s);
  if (v.kind !== "math") throw Error("math");
  return v;
}
it("L05-A/E preserves v1 exact and approximate values, constants and hashes", () => {
  expect(math("1/3+1/6").ast.root).toEqual({ kind: "rational", numerator: "1", denominator: "2" });
  expect(math("9007199254740993+2").ast.root).toEqual({ kind: "integer", value: "9007199254740995" });
  expect(math("1.0/2").approximate).toBe(true);
  expect(math("2 Pi").ast.root.kind).toBe("multiply");
  expect(math("2^3^2").ast.root).toEqual({ kind: "integer", value: "512" });
  for (const s of ["1/3+1/6", "Sin[x]+E", "1.0/2", "{x,y}"]) {
    const v = math(s);
    expect(hashMathematicalAst(parseMathematicalAst(serializeMathematicalAst(v.ast)))).toEqual(
      hashMathematicalAst(v.ast),
    );
    expect(v.map.at(-1)?.span.end).toBe(s.length);
  }
});
it("L05-B isolates locals from outer units and assumptions", () => {
  const symbols = [{ name: "x", id: "outer" }];
  const values = lowerLanguage("D[x^2,x];Plot[x,{x,0,1}];x", {
    symbols,
    units: [{ symbolId: "outer", unit: "m" }],
    assumptions: [{ kind: "domain", symbolId: "outer", domain: "real" }],
  });
  for (const v of values.slice(0, 2)) {
    if (v.kind !== "held") throw Error("held");
    expect(v.locals[0].id).not.toBe("outer");
    expect(v.body.ast.symbols).toEqual(v.locals);
    expect(v.body.context.assumptions).toEqual([]);
    expect(v.body.units).toEqual([]);
  }
  expect(values[2]).toMatchObject({ kind: "math", ast: { symbols }, units: [{ unit: "m" }] });
  expect(lowerLanguage("x->2")[0].kind).toBe("rule");
});
it("L05-C/D rejects accessors and malformed payloads, separates graphics by signature", () => {
  let reads = 0;
  for (const env of [
    { extra: 1 },
    Object.create({}),
    {
      get symbols() {
        reads++;
        return [];
      },
    },
    { symbols: [{ id: "!", name: "x" }] },
    {
      units: [
        {
          get unit() {
            reads++;
            return "m";
          },
        },
      ],
    },
  ])
    expect(() => lowerLanguage("x", env)).toThrow();
  expect(reads).toBe(0);
  expect(math("{{1,2},{3,4}}").shape).toEqual([2, 2]);
  expect(lowerLanguage("Graphics[{Point[{1,2}]}]")[0].kind).toBe("graphics");
  for (const s of ["{{1},{1,2}}", "Graphics3D[{Point[{1,2}]}]", "ParametricPlot3D[{x,y},{x,0,1},{y,0,1}]"])
    expect(() => lowerLanguage(s)).toThrow(/LANG005/);
});
it("uses the same curve-list shape as the native Plot adapter", () => {
  const [v] = lowerLanguage("Plot[{Sin[x],Cos[x]},{x,0,2 Pi}]");
  expect(v).toMatchObject({ kind: "held", head: "Plot", body: { shape: [2] } });
  expect(() => lowerLanguage("Graphics[Line[{{1,2}}]]")).toThrow(/LANG005/);
});
