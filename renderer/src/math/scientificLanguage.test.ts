import { expect, it } from "vitest";
import { createLanguageSession, runLanguageCommand as run } from "../../../packages/core/src/nativeCommands";
import { languageFixtures } from "../../../packages/core/src/languageFixtures";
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
