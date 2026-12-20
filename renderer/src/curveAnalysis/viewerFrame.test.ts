import { expect, it } from "vitest";
import { frenetFrame, type Curve3D } from "@math3d/core";
import { optionalViewerFrame } from "./viewerFrame";

it("keeps a sampled corner editable when its frame cannot be resolved", () => {
  const corner = { dimension: 3, domain: { tMin: -1, tMax: 1 },
    eval: (t: number) => ({ x: t, y: Math.abs(t), z: 0 }) } as Curve3D;
  const at = (t: number) => optionalViewerFrame(() => frenetFrame(corner, t));
  expect(at(0)).toBeNull();
  expect(at(0.5)?.tangent?.x).toBeCloseTo(Math.SQRT1_2);
  expect(() => optionalViewerFrame(() => { throw new TypeError("bug"); })).toThrow("bug");
});
