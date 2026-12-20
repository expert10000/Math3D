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
