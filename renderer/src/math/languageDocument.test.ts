import { it, expect, vi } from "vitest";
import { openLanguageBuffer as open, parseLanguageBuffer as parse, validateReservedHeads } from "@math3d/core";
import { parseSceneScript } from "../geometry/scripting/sceneScriptParser";
import { parseJourney, examples } from "../kernel/mathJourney";
const bytes = (s: string) => new TextEncoder().encode(s);
const meta = { grammar: "math3d", version: 1, profiles: ["WL-Core"], extra: "preserved" };
it("SC01 preserves the geometry grammar, BOM and line endings, with separate session identities", () => {
  const input = bytes("\uFEFFadd box as box1\r\nshow box1");
  const a = open(input, "scene-script"),
    b = open(input, "journey");
  expect(a.sourceId).not.toBe(b.sourceId);
  expect(a.sessionId).not.toBe(b.sessionId);
  const edited = a.source.replace("show", "hide");
  expect(a.save(edited)).toEqual(bytes("\uFEFFadd box as box1\r\nhide box1"));
  expect(parseSceneScript(edited).diagnostics).toEqual([]);
  expect(b.save(b.source)).toEqual(input);
  expect(parseJourney(examples.algebra).steps.at(-1)?.op).toBe("show");
});
it("routes identical text once by metadata or host, without parser guessing", () => {
  const handlers = { "scene-script": () => 1, journey: () => 2, math3d: () => 3 };
  for (const [grammar, result] of Object.entries(handlers)) {
    const buffer = open(bytes("show"), "journey", {
      ...meta,
      grammar,
      profiles: grammar === "math3d" ? meta.profiles : [],
    });
    expect(parse(buffer, buffer.source, handlers)).toBe(result());
  }
  expect(() => open(bytes("show"))).toThrow(/Choose/);
});
it("opens future formats read-only and rejects malformed metadata or reserved names", () => {
  const b = open(bytes("show"), undefined, { ...meta, version: 2 });
  const spy = vi.fn();
  expect(b.meta?.extra).toBe("preserved");
  expect(() => parse(b, b.source, { "scene-script": spy, math3d: spy, journey: spy })).toThrow();
  expect(spy).not.toHaveBeenCalled();
  expect(() => b.save("changed")).toThrow();
  for (const profiles of [[], ["WL-Core", "WL-Core"], ["bad"]])
    expect(() => open(bytes(""), undefined, { ...meta, profiles })).toThrow();
  expect(() => validateReservedHeads(["D", "d"])).toThrow();
});
