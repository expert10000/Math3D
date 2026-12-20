import { prepareNativeCurve } from "../../../packages/core/src/nativeGraphCommands";
import { expect, it } from "vitest";
import { createLanguageSession, runLanguageCommand } from "../../../packages/core/src/nativeCommands";
import { LanguageError } from "../../../packages/core/src/languageParser";
const program = "f=x^3-3*x+1; d=D[f,x]; d /. x -> 2";
it("L07-A/B · evaluates the derivative offline and keeps immediate snapshots", () => {
  const session = createLanguageSession();
  const first = session.run(program);
  expect(first.value).toMatchObject({ display: "9", expression: { root: { kind: "integer", value: "9" } } });
  expect(session.run("f=1;d/.x->-2").value).toMatchObject({ display: "9" });
  session.run("d=1;");
  expect(first.bindings.find((b) => b.name === "d")?.display).toContain("x^2");
  expect(runLanguageCommand("D[Sin[x],x]")).toMatchObject({ display: "Cos[x]" });
  expect(runLanguageCommand("D[x^4,{x,2}]")).toMatchObject({ display: "12*x^2" });
});
it("L07-C/D · isolates owners, suppresses output and rolls back failures", () => {
  const a = createLanguageSession(),
    b = createLanguageSession();
  expect(a.run("a=3;").value).toBeUndefined();
  b.run("Set[a,5]");
  for (const bad of [
    "D[x,y]",
    "D[x,{x,-1}]",
    "x/.y->2",
    "a:=2",
    "D[Log[x],x]",
    "1/0",
    "Pi=1",
    "f[x]=3",
    "Run[1]",
  ]) {
    try {
      a.run("a=4;\n" + bad);
      throw Error("accepted " + bad);
    } catch (e) {
      expect(e).toBeInstanceOf(LanguageError);
      expect((e as LanguageError).span.line).toBe(2);
    }
  }
  expect(a.run("a").value).toMatchObject({ display: "3" });
  expect(b.run("a").value).toMatchObject({ display: "5" });
  a.clear();
  expect(() => a.run("a")).toThrow();
});
it("MK-N67–68 · applies exactly one structural rule with rational arithmetic", () => {
  for (const [s, display] of [
    ["ReplaceAll[x^2,Rule[x,-1/2]]", "1/4"],
    ["x^2 /. x->x+1", "(x+1)^2"],
    ["a=2; aa=5; a aa+1", "11"],
    ["D[x^3,x]/.x->-2", "12"],
    ["a=1/3; a+1/6", "1/2"],
  ])
    expect(runLanguageCommand(s)).toMatchObject({ display });
  expect(runLanguageCommand("1/.5")).toBe(2);
});

function chart(source: string) {
  const value = runLanguageCommand(source);
  if (!value || typeof value !== "object" || !("kind" in value) || value.kind !== "Graphics")
    throw Error("Missing graphics");
  const layer = value.layers[0];
  if (layer.kind !== "Plot") throw Error("Missing Plot");
  return { value, layer, curve: prepareNativeCurve(layer) };
}
it("L08-A/C · plots a stored derivative with local scope, original source and explicit bounds", () => {
  const source = "Plot[d,{x,-3,3},PlotRange->{-4,25},PlotPoints->121]";
  const { value, curve } = chart("f=x^3-3*x+1;d=D[f,x];x=11;" + source);
  expect(value).toMatchObject({ source, plotRange: [-4, 25], plotPoints: 121 });
  for (const x of [-1, 1]) expect(curve.probe(x).point).toEqual([x, 0]);
  expect(curve.sample(value.plotPoints! - 1).segments[0]).toHaveLength(121);
  const session = createLanguageSession();
  session.run("x=11; a=2;Plot[Sin[x],{x,0,a Pi}]");
  expect(session.run("x").value).toMatchObject({ display: "11" });
  expect(chart("Plot[Sin[x],{x,0,2 Pi}]").layer.max).toBeCloseTo(2 * Math.PI);
});
it("L08-B/D · preserves gaps, rejects invalid domains and cancels without changing bindings", () => {
  const sample = chart("Plot[1/x,{x,-1,1}]").curve.sample();
  expect(sample.missing).toBe(1);
  expect(sample.segments).toHaveLength(2);
  for (const segment of sample.segments) expect(segment[0][0] * segment.at(-1)![0]).toBeGreaterThan(0);
  const owner = createLanguageSession();
  owner.run("a=1;");
  for (const suffix of ["{x,2,1}", "{x,1,2},PlotRange->{1,0}", "{x,1,2},Foo->3", "{x,1,2},PlotPoints->4"])
    expect(() => owner.run("a=2;Plot[x," + suffix + "]")).toThrow();
  expect(() => owner.run("a=2;Plot[x,{x,0,1}]", { signal: AbortSignal.abort() })).toThrow();
  expect(owner.run("a").value).toMatchObject({ display: "1" });
});

it("L07-E · compares exact derivative replacements against independent integer coefficients", () => {
  for (const [a, b, c] of [
    [-2, 3, 7],
    [1, 0, -3],
    [3, -5, 2],
    [5, -1, -1],
  ]) {
    const session = createLanguageSession();
    session.run("f=(" + a + ")*x^3+(" + b + ")*x^2+(" + c + ")*x+1;d=D[f,x];");
    for (let x = -4; x <= 4; x++) {
      const expected = 3 * a * x * x + 2 * b * x + c;
      expect(session.run("d /. x->" + x).value).toMatchObject({ display: String(expected) });
    }
  }
});

it("composes replacements and derivatives inside arithmetic, plots and box properties", () => {
  expect(runLanguageCommand("(x^2 /. x->3)+2")).toMatchObject({ display: "11" });
  expect(runLanguageCommand("f=x^2; (D[f,x]+1) /. x->2")).toMatchObject({ display: "5" });
  expect(chart("Plot[1+D[x^2,x],{x,-1,1}]").curve.probe(1).point).toEqual([1, 3]);
  expect(runLanguageCommand('M3DBox[{1,2,3},"Width"->(D[x^2,x] /. x->2)]')).toMatchObject({
    properties: { width: 4 },
  });
});
