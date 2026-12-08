import { describe, expect, it } from "vitest";
import { createLiveScriptBuffer, mergeLiveScript, synchronizeLiveScript } from "./liveScriptMerge";

const base = "# task: example\npoint A 0 2 0\npoint B -1 0 0\npoint C 2 0 0\nline A B as AB\n";
describe("editable live scene synchronization", () => {
  it("resolves one conflicting line without discarding the other conflict or pending notes", () => {
    const mine = base.replace("point A 0 2", "point A 5 2").replace("point C 2", "point C 7") + "# pending";
    const scene = base.replace("point A 0 2", "point A -1 2").replace("point C 2", "point C 8");
    const initial = synchronizeLiveScript({ source: mine, base, applied: base }, scene);
    expect(initial.conflicts).toHaveLength(2);
    const first = synchronizeLiveScript({ ...initial.buffer, resolutions: { [initial.conflicts[0].key]: "scene" } }, scene);
    expect(first.conflicts).toHaveLength(1); expect(first.source).toContain("point A -1 2 0"); expect(first.source).toContain("point C 7 0 0"); expect(first.source).toContain("# pending");
    const second = synchronizeLiveScript({ ...first.buffer, resolutions: { ...first.buffer.resolutions, [first.conflicts[0].key]: "local" } }, scene);
    expect(second.conflicts).toEqual([]); expect(second.buffer.base).toBe(scene); expect(second.buffer.resolutions).toBeUndefined();
    expect(second.source).toContain("point C 7 0 0");
  });
  it("merges a drag with comments, unfinished commands and another edited vertex", () => {
    const yours = "# my notes\n" + base.replace("point B -1", "point B -2") + "unfinished command";
    const scene = base.replace("point A 0 2", "point A 0 3");
    expect(mergeLiveScript(base, yours, scene)).toEqual({ source: yours.replace("point A 0 2", "point A 0 3"), conflicts: [] });
  });
  it("keeps repeated drag frames synchronized without marking them as unsaved edits", () => {
    let buffer = createLiveScriptBuffer(base);
    for (const y of [3, 4, 5]) {
      const scene = base.replace("point A 0 2", `point A 0 ${y}`);
      const sync = synchronizeLiveScript(buffer, scene); buffer = sync.buffer;
      expect(sync.conflicts).toEqual([]); expect(buffer.source).toBe(scene); expect(buffer.source).toBe(buffer.applied);
    }
  });
  it("preserves a conflicting vertex edit through several drags while merging other changes", () => {
    const yours = base.replace("point A 0 2", "point A 5 2") + "# pending note";
    let buffer = { source: yours, base, applied: base };
    for (const y of [3, 4, 5]) {
      const scene = base.replace("point A 0 2", `point A 0 ${y}`).replace("point C 2", "point C 3");
      const sync = synchronizeLiveScript(buffer, scene); buffer = sync.buffer;
      expect(sync.source).toBe(yours.replace("point C 2", "point C 3"));
      expect(sync.conflicts).toEqual([{ key: "1:2", line: 2, yours: "point A 5 2 0", scene: `point A 0 ${y} 0` }]);
      expect(buffer.applied).toBe(scene);
    }
  });
  it("resolves only overlapping sections using scene values, retaining all other edits", () => {
    const yours = base.replace("point A 0 2", "point A 5 2").replace("point B -1", "point B -3") + "# keep me";
    const scene = base.replace("point A 0 2", "point A 0 4");
    expect(mergeLiveScript(base, yours, scene, "scene").source).toBe(yours.replace("point A 5 2", "point A 0 4"));
    const keep = synchronizeLiveScript({ source: yours, base: scene, applied: scene }, scene);
    expect(keep.source).toBe(yours); expect(keep.conflicts).toEqual([]);
  });
  it("does not resurrect a locally deleted construction while updating another point", () => {
    const yours = base.replace("line A B as AB\n", "");
    const scene = base.replace("point C 2", "point C 3");
    expect(mergeLiveScript(base, yours, scene)).toEqual({ source: yours.replace("point C 2", "point C 3"), conflicts: [] });
  });
  it("reports edit/delete and differing insertions at the same position", () => {
    expect(mergeLiveScript("a\nb\nc", "a\nc", "a\nchanged\nc").conflicts).toEqual([{ key: "1:2", line: 2, yours: "", scene: "changed" }]);
    expect(mergeLiveScript("a\nb", "a\nlocal\nb", "a\nremote\nb").conflicts).toEqual([{ key: "1:1", line: 2, yours: "local", scene: "remote" }]);
    expect(mergeLiveScript("a\nb", "a\nsame\nb", "a\nsame\nb").source).toBe("a\nsame\nb");
  });
  it("keeps comments inserted immediately before or after a changed line", () => {
    for (const yours of ["a\n# before\nb\nc", "a\nb\n# after\nc"]) {
      expect(mergeLiveScript("a\nb\nc", yours, "a\nnew\nc")).toEqual({ source: yours.replace("\nb\n", "\nnew\n"), conflicts: [] });
    }
  });
  it("recognizes already applied edits even when scene serialization omits comments", () => {
    const text = "# retained comment\n" + base;
    const synced = synchronizeLiveScript({ base, source: text, applied: text }, base.replace("point A 0 2", "point A 0 3"));
    expect(synced.buffer.source).toBe(synced.buffer.applied); expect(synced.source).toContain("# retained comment");
  });
  it("preserves user text conservatively on large unrelated rewrites", () => {
    const old = Array.from({ length: 1100 }, (_, i) => `old ${i}`).join("\n");
    const yours = old.replaceAll("old", "mine"), scene = old.replaceAll("old", "scene");
    const sync = mergeLiveScript(old, yours, scene);
    expect(sync.source).toBe(yours); expect(sync.conflicts).toHaveLength(1);
  });
});
