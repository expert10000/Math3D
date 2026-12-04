import { describe, expect, it } from "vitest";
import { frameObjectVisibility } from "./quantumFrameObjects";

describe("recorded scene object playback", () => {
  const frames = [
    { frameId: "time-0", objects: ["density-0"] },
    { frameId: "time-1", objects: ["density-1"] },
  ];
  it("keeps the common potential and switches the density curve", () => {
    const first = frameObjectVisibility(frames, 0), second = frameObjectVisibility(frames, 1);
    expect(first("post-quench-potential:link:0:a")).toBe(true);
    expect(second("post-quench-potential:link:0:a")).toBe(true);
    expect(first("density-0:link:0:a")).toBe(true);
    expect(first("density-1:link:0:a")).toBe(false);
    expect(second("density-0:link:0:a")).toBe(false);
    expect(second("density-1:link:0:a")).toBe(true);
  });
  it("preserves legacy timelines without a frame object map", () => {
    expect(frameObjectVisibility(undefined, 0)("old-track:link:0:a")).toBe(true);
  });
});
