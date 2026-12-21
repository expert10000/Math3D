import { expect, it } from "vitest";
import { createLanguageSession, runLanguageCommand as run } from "../../../packages/core/src/nativeCommands";
import { languageFixtures } from "../../../packages/core/src/languageFixtures";
import { surfaceExamples, runSurfaceCommand } from "../../../packages/core/src/nativeSurfaceCommands";
import { surfaceSnapshot } from "../../../packages/core/src/nativeSurfaceSnapshot";
import { runNativeGeometryStudy } from "../surfaceAnalysis/nativeGeometryStudy";
import { createSurfaceDocument } from "../../../packages/core/src/surfaceDocument";
import { prepareNativeSurface } from "../../../packages/core/src/nativeSurfaceCommands";

it("L25 · executes held syntax, typed rules and list fixtures", () => {
  for (const f of languageFixtures.filter((f) => f.milestone === "MK-L25"))
    expect(run(f.input), f.input).toMatchObject({ display: f.expected });
});
it("L25 · snapshots, current dependencies, scoped iterators and transactional recursion limits", () => {
  const s = createLanguageSession();
  s.run("a=2; f[x_]:=a*x; g[x_]=a*x; a=4; i=7");
  expect(s.run("{f[3],g[3],Module[{a=3},a^2],a,Total[Table[f[i],{i,1,3}]],i}").value).toMatchObject({
    display: "{12,6,9,4,24,7}",
  });
  expect(s.fork().run("Map[f,Range[3]]").value).toMatchObject({ display: "{4,8,12}" });
  for (const expr of ["a=0;f[x_]:=f[x];f[1]", "Table[i,{i,1,129}]", "Range[9007199254740991]"])
    expect(() => s.run(expr)).toThrow(/LANG010/);
  expect(s.run("f[5]").value).toMatchObject({ display: "20" });
  expect(() => s.run("f[x__]:=x")).toThrow(/LANG004/);
  expect(() => s.run("Part[{3,5},0]")).toThrow(/LANG005/);
  expect(() => s.run("Hold[Run[1]]")).toThrow(/LANG009/);
});
it("L26 · verifies exact real and complex roots, multiplicities and exclusions", () => {
  expect(run("Expand[(x+1)^3]")).toMatchObject({ kind: "Symbolic" });
  expect(run("Solve[x^2==2,x]")).toMatchObject({
    evidence: { verification: "exact substitution" },
    data: [[{ multiplicity: 1 }], [{ multiplicity: 1 }]],
  });
  expect(run("Solve[(x-1)^2==0,x]")).toMatchObject({ data: [[{ multiplicity: 2 }]] });
  expect(run("Solve[x^2+1==0,x,Complexes]")).toMatchObject({ display: "{{x->-I},{x->I}}" });
  expect(run("Solve[x^2+1==0,x,Reals]")).toMatchObject({ display: "{}" });
  expect(run("Solve[x==x,x]")).toMatchObject({ display: "{{}}" });
  expect(() => run("Solve[x^3==2,x]")).toThrow(/LANG004/);
  expect(run("FullSimplify[Sqrt[x^2]]")).toMatchObject({ display: "Abs[x]" });
  expect(run("FullSimplify[Sqrt[x^2],x>0]")).toMatchObject({ display: "x" });
  expect(run("Cancel[(x^2-1)/(x-1)]")).toMatchObject({
    evidence: { conditions: [expect.stringContaining("!= 0")] },
  });
  expect(run("Together[1/x+1/(x+1)]")).toMatchObject({
    evidence: { conditions: [expect.any(String), expect.any(String)] },
  });
});
it("L27 · separates exact primitives from finite estimates and preserves orientation", () => {
  expect(run("Integrate[x^2,{x,0,1}]")).toMatchObject({ display: "1/3" });
  expect(run("Integrate[x^2,x]")).toMatchObject({
    kind: "Symbolic",
    rules: ["polynomial primitive", "zero integration constant"],
  });
  expect(run("Limit[Sin[x]/x,x->0]")).toMatchObject({ display: "1" });
  expect(run("Sum[i,{i,1,4}]")).toMatchObject({ display: "10" });
  const gaussian = "NIntegrate[Exp[-x^2],{x,-1,1}]";
  expect(run(gaussian)).toMatchObject({
    precision: "binary64",
    data: expect.closeTo(1.493648265624854, 9),
    evidence: { status: "converged", errorEstimate: expect.any(Number) },
  });
  expect(run("NIntegrate[x^2,{x,1,0}]")).toMatchObject({
    data: expect.closeTo(-1 / 3, 10),
    evidence: { orientation: -1 },
  });
  for (const expr of ["NIntegrate[1/(x-1/3),{x,0,1}]", "Integrate[Exp[-x^2],x]", "Limit[1/x,x->0]"])
    expect(() => run(expr)).toThrow();
  expect(() => createLanguageSession().run(gaussian, { limits: { work: 64 } })).toThrow(/LANG010/);
  expect(() => createLanguageSession().run(gaussian, { signal: AbortSignal.abort() })).toThrow(/LANG010/);
});
it("L28 · computes exact rectangular products, inverses, rank and verified solutions", () => {
  const a = "{{2,1},{1,2}}";
  expect(run("Det[" + a + "]")).toMatchObject({ precision: "exact", display: "3" });
  expect(run("Inverse[" + a + "]." + a)).toMatchObject({ display: "{{1,0},{0,1}}" });
  expect(run("LinearSolve[" + a + ",{1,0}]")).toMatchObject({
    display: "{2/3,-1/3}",
    evidence: { residual: ["0", "0"] },
  });
  expect(run("Transpose[{{1,2,3},{4,5,6}}]")).toMatchObject({ display: "{{1,4},{2,5},{3,6}}" });
  expect(run("MatrixRank[{{1,2,3},{2,4,6}}]")).toMatchObject({ display: "1" });
  expect(run("{1/2,1/3}.{2,3}")).toMatchObject({ display: "2" });
  expect(() => run("Dot[{1,2},{1}]")).toThrow();
  expect(() => run("LinearSolve[{{1,1},{2,2}},{1,3}]")).toThrow(/LANG006/);
  expect(() => run("Inverse[{{1,1},{1,1}}]")).toThrow(/LANG006/);
  expect(run("LinearSolve[{{1,0},{0,0.00000000000001}},{1,1}]")).toMatchObject({
    precision: "binary64",
    evidence: { status: "near-singular", residual: expect.any(Object), warning: expect.any(String) },
  });
  expect(createLanguageSession().run("N[Pi]")).toMatchObject({ precision: "binary64", value: Math.PI });
  expect(() => run("N[Pi,50]")).toThrow(/LANG004/);
});
function chart(i: number) {
  const result = runSurfaceCommand(surfaceExamples[i]);
  if (typeof result === "number" || Array.isArray(result)) throw Error();
  return result.document;
}
it("L29 · preserves chart endpoints, dimensions, source generation and typed graph layers", () => {
  const doc = chart(0);
  const owner = createLanguageSession();
  for (let i = 0; i < 2; i++) expect(owner.run(surfaceExamples[0]).effects).toEqual([]);
  const mesh = surfaceSnapshot(doc, 9);
  expect(mesh.positions).toHaveLength(9 * 9 * 3);
  expect(mesh.indices).toHaveLength(8 * 8 * 6);
  expect(mesh.source).toMatchObject({
    chartPolicy: "open-chart-no-welding",
    sourceSurfaceId: doc.identity.id,
  });
  expect(mesh.positions[0]).toBeCloseTo(4);
  expect(mesh.positions[8 * 9 * 3]).toBeCloseTo(4);
  expect(new Set(mesh.indices).size).toBe(81);
  expect(run("Point[{1,2}]")).toMatchObject({ layers: [{ points: [[1, 2]] }] });
  expect(run("Show[Graphics[Circle[]],Graphics[Point[{0,0}]]]")).toMatchObject({
    layers: [{ kind: "Circle" }, { kind: "Point" }],
  });
  expect(run("Graphics[{RGBColor[1,0,0],Opacity[1/2],Circle[]}]")).toMatchObject({
    layers: [{ color: "#ff0000", opacity: 0.5 }],
  });
});
it("L30 · checks both orientations and independent torus and catenoid curvature oracles", () => {
  const doc = chart(0);
  const neg = createSurfaceDocument({
    source: { ...doc.source, orientation: { convention: "parameter-cross", sign: -1 } },
  });
  for (const [v, k] of [
    [0, 0.25],
    [Math.PI, -0.5],
    [Math.PI / 2, 0],
    [(3 * Math.PI) / 2, 0],
  ]) {
    const a = prepareNativeSurface(doc).probe([1, v]),
      b = prepareNativeSurface(neg).probe([1, v]);
    expect(a.K).toBeCloseTo(k, 10);
    expect(b.K).toBeCloseTo(k, 10);
    expect(b.H).toBeCloseTo(-a.H!, 10);
  }
  expect(run("M3DPrincipalDirections[" + surfaceExamples[0] + ",{0,Pi}]")).toMatchObject({
    evidence: { status: "value" },
  });
  expect(run("M3DMetricTensor[ParametricPlot3D[{u,u,0},{u,0,1},{v,0,1}],{0,0}]")).toMatchObject({
    data: null,
    evidence: { status: "unavailable" },
  });
  const c = chart(1);
  const study = runNativeGeometryStudy(c);
  const levels = study.report.levels;
  for (const v of [-1, 0, 1]) {
    const probe = prepareNativeSurface(c).probe([1, v]);
    expect(probe.K).toBeCloseTo(-1 / Math.cosh(v) ** 4, 10);
    expect(probe.H).toBeCloseTo(0, 10);
  }
  expect(levels[2].commonK!.rmse).toBeLessThan(levels[0].commonK!.rmse);
  expect(run("M3DReport[" + surfaceExamples[1] + "]")).toMatchObject({
    evidence: { reportHash: study.reportHash, commonSamples: 49 },
  });
  expect(() => surfaceSnapshot({ ...c, identity: { ...c.identity, revision: 2 } }, 17, study)).toThrow(
    /stale/,
  );
  study.artifacts[1].mesh.positions[0] += 1;
  expect(() => surfaceSnapshot(c, 17, study)).toThrow(/stale/);
});
it("composes delayed calls with calculus, a plot and a coordinate without evaluating held project writes", () => {
  const owner = createLanguageSession();
  owner.run("a=2; f[x_]:=a*x^2; a=3");
  expect(owner.run("f[x] /. x->2").value).toMatchObject({ display: "12" });
  expect(owner.run("D[f[x],x] /. x->2").value).toMatchObject({ display: "12" });
  expect(owner.run("D[f[x],x]").value).toMatchObject({ display: "6*x" });
  expect(owner.run("Integrate[f[x],{x,0,1}]").value).toMatchObject({ display: "1" });
  expect(owner.run("Plot[f[x],{x,-1,1}]").value).toMatchObject({ kind: "Graphics" });
  expect(owner.run("M3DBox[{1,2,f[2]}]").value).toMatchObject({ position: [1, 2, 12] });
  expect(() => owner.run('f[x_]:=M3DSceneDelete["x"]')).toThrow(/LANG009/);
});
it("L26–27 · checks polynomial reconstructions, repeated roots and differentiation of exact primitives", () => {
  expect(run("Expand[(x+1)^3]")).toMatchObject({ display: "x^3+3*x^2+3*x+1" });
  expect(run("D[Integrate[x^2,x],x]")).toMatchObject({ display: "x^2" });
  for (const [a, b] of [
    [-2, 3],
    [-1, -1],
    [0, 2],
    [4, 7],
  ]) {
    const polynomial = "x^2-(" + (a + b) + ")*x+(" + a * b + ")";
    const roots = run("Solve[" + polynomial + "==0,x,Reals]");
    const expected = a === b ? "{{x->" + a + "}}" : "{{x->" + a + "},{x->" + b + "}}";
    expect(roots).toMatchObject({ display: expected });
    for (const x of [-3, 0, 5]) {
      const display = String((x - a) * (x - b));
      expect(run("Factor[" + polynomial + "] /. x->" + x)).toMatchObject({ display });
      expect(run("D[Integrate[" + polynomial + ",x],x] /. x->" + x)).toMatchObject({ display });
    }
  }
});
