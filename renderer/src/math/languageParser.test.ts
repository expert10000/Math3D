import { expect, it } from "vitest";
import { parseLanguage } from "../../../packages/core/src/languageParser";
import { runNativeCommand } from "../../../packages/core/src/nativeCommands";
it("L04-A parses right powers, unary signs and bounded implicit products", () => {
  const root = (s: string) => parseLanguage(s).root.args[0];
  expect(root("2^3^2").args[1].text).toBe("^");
  expect(root("-2^2").args[0].text).toBe("^");
  expect(parseLanguage("2 Pi").normalized).toBe("2 * Pi");
  expect(runNativeCommand("2^3^2")).toBe(512);
  expect(runNativeCommand("-2^2")).toBe(-4);
  expect(runNativeCommand("2 (* outer (*inner*) *) Pi")).toBeCloseTo(2 * Math.PI);
});
it("L04-B retains exact source, nested comments, strings and half-open spans", () => {
  const source = '(* a (*b*) *)\r\n f[(x+1),{x,y},"a\\"b"]; x->.50;';
  const p = parseLanguage(source);
  expect(p.source).toBe(source);
  expect(p.comments).toHaveLength(1);
  const [call, rule] = p.root.args;
  expect(call.span).toMatchObject({ line: 2, column: 2 });
  expect(source.slice(call.span.start, call.span.end)).toBe('f[(x+1),{x,y},"a\\"b"]');
  expect(call.args.map((a) => a.kind)).toEqual(["group", "list", "string"]);
  expect(rule.args[1].text).toBe(".50");
  expect(p.suppressed).toBe(true);
});
it("L04-C/D fail at the offending token before execution", () => {
  for (const s of ["Plot[x,{x,0,1}", "x->", "x@", "(*", "x;(", '"\\z"'])
    expect(() => parseLanguage(s)).toThrow(/LANG001/);
  for (const s of [
    "(".repeat(80) + "1",
    "1+".repeat(400) + "0",
    " ".repeat(4097),
    "-".repeat(90) + "0",
    "1+".repeat(60) + "1",
  ])
    expect(() => parseLanguage(s)).toThrow(/LANG010/);
  expect(() => parseLanguage("f[x__]:=x")).toThrow(/LANG004/);
  expect(() => runNativeCommand("1;Run[0]")).toThrow();
});
