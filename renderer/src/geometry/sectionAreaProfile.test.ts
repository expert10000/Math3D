import { BoxGeometry } from "three";
import { describe, expect, it } from "vitest";
import { sampleSectionAreaProfile, SECTION_AREA_PROFILE_SAMPLE_COUNT } from "./sectionAreaProfile";

const frame = { center: { x: 0, y: 0, z: 0 }, normal: { x: 0, y: 0, z: 1 }, tolerance: 1e-6 };
const pyramid = {
  positions: Float32Array.from([-1,-1,-1, 1,-1,-1, 1,1,-1, -1,1,-1, 0,0,1]),
  indices: Uint32Array.from([0,2,1, 0,3,2, 0,1,4, 1,2,4, 2,3,4, 3,0,4]),
};

describe("section area profile", () => {
  it("samples all 17 evenly spaced heights of a closed square pyramid", () => {
    const result = sampleSectionAreaProfile({ mesh: pyramid, ...frame });
    if ("reason" in result) throw new Error(result.reason);
    expect(result.samples).toHaveLength(SECTION_AREA_PROFILE_SAMPLE_COUNT);
    for (const [index, sample] of result.samples.entries()) {
      expect(sample.offset).toBe(-1 + index / 8);
      expect(sample.area).toBeCloseTo((1 - sample.offset) ** 2, 10);
      expect(sample.reason).toBeNull();
    }
    expect(result.samples.at(-1)).toEqual({ offset: 1, area: 0, reason: null });
  });

  it("keeps open boundaries undefined", () => {
    const positions = Float32Array.from([-1,-1,-1, 1,-1,1, 0,1,1]);
    const result = sampleSectionAreaProfile({ mesh: { positions, indices: null }, ...frame });
    if ("reason" in result) throw new Error(result.reason);
    expect(result.samples[8]).toEqual({
      offset: 0, area: null, reason: "Section area is unavailable because the boundary is open.",
    });
  });

  it("derives projected limits from used vertices along an oblique world-space normal", () => {
    const box = new BoxGeometry(2, 2, 2).translate(3, -2, 5);
    const positions = Float32Array.from([...box.getAttribute("position").array, 100, 100, 100]);
    const indices = Uint32Array.from(box.getIndex()!.array);
    box.dispose();
    const result = sampleSectionAreaProfile({
      mesh: { positions, indices },
      center: { x: 3, y: -2, z: 5 }, normal: { x: Math.SQRT1_2, y: 0, z: Math.SQRT1_2 }, tolerance: frame.tolerance,
    });
    if ("reason" in result) throw new Error(result.reason);
    expect(result.samples[0].offset).toBeCloseTo(-Math.SQRT2, 12);
    expect(result.samples.at(-1)?.offset).toBeCloseTo(Math.SQRT2, 12);
    expect(result.samples[12].offset).toBeCloseTo(Math.SQRT1_2, 12);
    expect(result.samples[12].area).toBeCloseTo(2 * Math.SQRT2, 10);
  });

  it("rejects oversized meshes, invalid indices, and unresolved directions", () => {
    const large = { ...pyramid, indices: new Uint32Array(60_003) };
    expect(sampleSectionAreaProfile({ mesh: large, ...frame })).toMatchObject({
      reason: expect.stringContaining("20,000 triangles"),
    });
    expect(sampleSectionAreaProfile({ mesh: { ...pyramid, indices: Uint32Array.of(0, 1, 100) }, ...frame })).toEqual({
      reason: "The mesh has an invalid triangle index.",
    });
    expect(sampleSectionAreaProfile({ mesh: pyramid, ...frame, normal: frame.center })).toEqual({
      reason: "A valid section plane is required.",
    });
    expect(sampleSectionAreaProfile({
      mesh: { positions: Float32Array.of(-1,-1,0, 1,-1,0, 0,1,0), indices: null }, ...frame,
    })).toEqual({ reason: "The mesh has no measurable extent along the section normal." });
  });
});
