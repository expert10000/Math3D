import type { SectionVolume } from "@math3d/core";
export const profileMetrics = { area: "Area (u²)", perimeter: "Perimeter (u)" };
export type ProfileMetric = keyof typeof profileMetrics;
export function profileSeries(r: SectionVolume, metric: ProfileMetric) {
  return r.rows.map((row) => ({ x: row.distance, y: row[metric] }));
}
