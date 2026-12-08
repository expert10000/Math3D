import { afterEach, describe, expect, it, vi } from "vitest";
import { indentScriptSelection, readScriptEditorSession, retainScriptSnapshot, writeScriptEditorSession, type ScriptEditorSession } from "./scriptEditorSession";
afterEach(() => vi.unstubAllGlobals());
describe("script editor recovery", () => {
  it("round-trips both versions and edited snapshots without changing scene source", () => {
    const data = new Map<string, string>();
    vi.stubGlobal("localStorage", { getItem: (key: string) => data.get(key) ?? null, setItem: (key: string, value: string) => data.set(key, value) });
    const session: ScriptEditorSession = { version: 1, draft: "# authored\nclear", sceneSource: "clear", snapshot: { source: "clears", base: "clear" }, previousSnapshots: [], view: "snapshot" };
    expect(writeScriptEditorSession("scene-a", session)).toBe(true);
    expect(readScriptEditorSession("scene-a")).toEqual(session);
    expect(readScriptEditorSession("scene-b")).toBeNull();
  });
  it("rejects malformed or unavailable storage without throwing", () => {
    for (const raw of ["{", '{"version":2}', '{"version":1,"draft":"x","sceneSource":"x","snapshot":{},"previousSnapshots":[],"view":"draft"}']) {
      vi.stubGlobal("localStorage", { getItem: () => raw });
      expect(readScriptEditorSession("a")).toBeNull();
    }
    vi.stubGlobal("localStorage", { getItem: () => { throw Error("blocked"); }, setItem: () => { throw Error("quota"); } });
    expect(readScriptEditorSession("a")).toBeNull();
    expect(writeScriptEditorSession("a", {} as ScriptEditorSession)).toBe(false);
  });
  it("recovers a live source view while retaining authored and snapshot edits", () => {
    const data = new Map<string, string>();
    vi.stubGlobal("localStorage", { getItem: (key: string) => data.get(key) ?? null, setItem: (key: string, value: string) => data.set(key, value) });
    const session: ScriptEditorSession = { version: 1, draft: "# pending authored edit\nclear", sceneSource: "clear\nadd box as a x=2", snapshot: { source: "clear\nadd box as a x=3", base: "clear\nadd box as a x=1" }, previousSnapshots: [], view: "live" };
    expect(writeScriptEditorSession("live", session)).toBe(true);
    expect(readScriptEditorSession("live")).toEqual(session);
  });
  it("retains edited snapshots and does not fill history with unchanged captures", () => {
    const edited = { source: "set A x=2", base: "set A x=1" };
    expect(retainScriptSnapshot([], edited)).toEqual([edited]);
    expect(retainScriptSnapshot([edited], edited)).toEqual([edited]);
    expect(retainScriptSnapshot([edited], { source: "clear", base: "clear" })).toEqual([edited]);
  });
  it("recovers unsaved live edits and their merge base, including pending conflicts", () => {
    const data = new Map<string, string>();
    vi.stubGlobal("localStorage", { getItem: (key: string) => data.get(key) ?? null, setItem: (key: string, value: string) => data.set(key, value) });
    const session: ScriptEditorSession = { version: 1, draft: "# authored", sceneSource: "point A 1 0 0", snapshot: null, previousSnapshots: [], view: "live",
      live: { source: "point A 2 0 0\n# pending", base: "point A 0 0 0", applied: "point A 1 0 0" } };
    expect(writeScriptEditorSession("live", session)).toBe(true); expect(readScriptEditorSession("live")).toEqual(session);
    data.set("bad", JSON.stringify({ ...session, live: { source: "x" } })); expect(readScriptEditorSession("bad")).toBeNull();
  });
});
describe("script indentation", () => {
  it("inserts at a caret and outdents the current line", () => {
    expect(indentScriptSelection("clear", 0, 0)).toEqual({ text: "  clear", start: 2, end: 2 });
    expect(indentScriptSelection("  clear", 2, 2, true)).toEqual({ text: "clear", start: 0, end: 0 });
  });
  it("changes only selected lines, including a selection ending at the next line", () => {
    const original = "clear\nadd box as a\nselect a";
    const changed = indentScriptSelection(original, 0, 19);
    expect(changed.text).toBe("  clear\n  add box as a\nselect a");
    expect(indentScriptSelection(changed.text, changed.start, changed.end, true).text).toBe(original);
  });
});
