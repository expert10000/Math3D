import { adaptiveVolume } from "../../../packages/core/src/adaptiveVolume";
import type { SectionVector } from "../../../packages/core/src/obliqueSection";
import { sectionSurface } from "../../../packages/core/src/planeStudy";
import { sectionVolume } from "../../../packages/core/src/sectionVolume";
import { profileMetrics } from "./profileMetrics";
import type { VolumeView } from "../components/VolumePanel";
const method = "math3d.section-midpoint/1";
const adaptiveMethod = "math3d.adaptive-midpoint/1";
export function saveVolume(view: VolumeView) {
  const { report, index, metric } = view;
  return JSON.stringify({
    method: "initial" in report ? adaptiveMethod : method,
    report,
    index,
    metric,
  });
}
export const maxProfileBytes = 100000;
export function replayVolume(raw: string, lockedSource?: string): VolumeView {
  if (typeof raw !== "string" || raw.length > maxProfileBytes)
    throw Error("Oversized volume profile");
  const v = JSON.parse(raw);
  const adaptive = v?.method === adaptiveMethod;
  if (!adaptive && v?.method !== method)
    throw Error("Unsupported volume profile");
  const { source, normal, grid, slabs } = v.report ?? {};
  if (
    typeof source !== "string" ||
    source.length > 128 ||
    !/^(Sphere|Torus)\[[0-9eE+., -]+\]$/.test(source) ||
    (lockedSource !== undefined && source !== lockedSource) ||
    ![16, 32, 64].includes(grid) ||
    !Number.isSafeInteger(slabs) ||
    slabs < 1 ||
    slabs > 128 ||
    (adaptive
      ? ![16, 32, 64].includes(v.report.initial?.slabs) ||
        ![32, 48, 64, 96, 128].includes(v.report.budget) ||
        ![0.05, 0.12, 0.25, 0.5].includes(v.report.threshold)
      : ![16, 32, 64].includes(slabs)) ||
    !Array.isArray(normal) ||
    normal.length !== 3 ||
    !normal.every((x) => Number.isFinite(x) && Math.abs(x) <= 1) ||
    !Number.isSafeInteger(v.index) ||
    v.index < 0 ||
    v.index >= slabs ||
    typeof v.metric !== "string" ||
    !Object.hasOwn(profileMetrics, v.metric)
  )
    throw Error("Invalid profile recipe or selection");
  const report = adaptive
    ? adaptiveVolume(
        sectionSurface(source, grid),
        normal as SectionVector,
        v.report.initial.slabs,
        v.report.budget,
        v.report.threshold,
      )
    : sectionVolume(
        sectionSurface(source, grid),
        normal as SectionVector,
        slabs,
      );
  if (JSON.stringify(report) !== JSON.stringify(v.report))
    throw Error("Saved measurements differ from replay");
  return { report, index: v.index, metric: v.metric };
}
