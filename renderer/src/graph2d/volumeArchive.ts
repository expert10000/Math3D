import type { VolumeView } from "../components/VolumePanel";
const method = "math3d.section-midpoint/1";
export function saveVolume(view: VolumeView) {
  const { report, index, metric } = view;
  return JSON.stringify({ method, report, index, metric });
}
