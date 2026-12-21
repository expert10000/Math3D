import type { SectionVolume } from "@math3d/core";
export const profileMetrics = {
  contribution: "Slab volume (u³)",
  cumulative: "Cumulative volume (u³)",
  area: "Area (u²)",
  perimeter: "Perimeter (u)",
};
export type ProfileMetric = keyof typeof profileMetrics;
export function cumulativeRows(r: SectionVolume) {
  let cumulative: number | null = 0;
  return r.rows.map((row) => {
    if (row.contribution === null || cumulative === null) cumulative = null;
    else cumulative += row.contribution;
    return { ...row, upper: row.distance + r.width / 2, cumulative };
  });
}
export function profileSeries(r: SectionVolume, metric: ProfileMetric) {
  return cumulativeRows(r).map((row) => ({
    x: metric === "cumulative" ? row.upper : row.distance,
    y: row[metric],
  }));
}
