import { it, expect } from "vitest";
import { runLanguageCommand } from "@math3d/core";
import {
  ringProfile,
  rotationStudy,
  cubicStudy,
} from "../../../packages/core/src/journeyStudies";
it("N119 compares identical periodic samples and improves on refinement", () => {
  const coarse = ringProfile(3, 1, 8),
    fine = ringProfile(3, 1, 32);
  expect(fine.samples[0]).toMatchObject({
    K: 0.25,
    first: [1, 0, 16],
    second: [-1, 0, -4],
  });
  expect(fine.samples[16].K).toBe(-0.5);
  expect(fine.samples.at(-1)?.meshK).toBe(fine.samples[0].meshK);
  expect(fine.maxError).toBeLessThan(coarse.maxError);
  expect(runLanguageCommand("M3DRingProfile[3,1,8]")).toMatchObject({
    kind: "Scientific",
    data: coarse,
  });
});
it("N120 reverses orientation and respects the chord bound", () => {
  const a = rotationStudy(2, 1, 128),
    b = rotationStudy(2, -1, 128);
  expect(a.exact).toBe(8 * Math.PI);
  expect(a.error).toBeLessThan(a.bound);
  expect(a.circulation).toBeCloseTo(-b.circulation, 10);
  expect(runLanguageCommand("M3DRotationStudy[2,-1,128]")).toMatchObject({
    data: b,
  });
});
it("N121 checks the exact witness independently of graph samples", () => {
  expect(runLanguageCommand("M3DCubicStudy[-1,0,1,0]")).toMatchObject({
    precision: "exact",
    data: { member: true, discriminant: 64 },
  });
  expect(cubicStudy(0, 0, 0, 1)).toMatchObject({
    member: false,
    classification: "singular",
  });
});
it("N122 rejects degeneracy, unsupported witnesses and cancelled calculations", () => {
  for (const s of [
    "M3DRingProfile[1,1,8]",
    "M3DRotationStudy[1,0,8]",
    "M3DCubicStudy[1,2,1/3,4]",
  ])
    expect(() => runLanguageCommand(s)).toThrow();
  expect(() => ringProfile(3, 1, 16, AbortSignal.abort())).toThrow();
  expect(() => rotationStudy(1, 1, 32, AbortSignal.abort())).toThrow();
});
