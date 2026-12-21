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
import {
  graph2DPointDomain,
  type Graph2DPointTableStore,
  type Graph2DAuthoringAction,
} from "@math3d/core";
export function profileAction(
  r: SectionVolume,
  metric: ProfileMetric,
  store: Graph2DPointTableStore,
): Graph2DAuthoringAction {
  const rows = profileSeries(r, metric).map((p, i) => {
    if (p.y === null || !Number.isFinite(p.y))
      throw Error("Cannot connect an incomplete profile");
    return { ...p, id: "row_" + (i + 1) };
  });
  return {
    type: "create-point-series",
    draft: {
      label: profileMetrics[metric] + " · " + r.slabs + " slabs",
      table: store.publish(rows),
      mode: "line",
      domain: graph2DPointDomain(rows),
      style: {
        visible: true,
        color: "#148675",
        lineWidth: 2,
        lineStyle: "solid",
      },
    },
  };
}
export function volumeCsv(r: SectionVolume) {
  return (
    [
      "slab,midpoint,upper,width,status,paths,holes,area,perimeter,contribution,cumulative",
      ...cumulativeRows(r).map((p, i) =>
        [
          i + 1,
          p.distance,
          p.upper,
          r.width,
          p.status,
          p.paths,
          p.holes,
          p.area,
          p.perimeter,
          p.contribution,
          p.cumulative,
        ].join(","),
      ),
    ].join("\r\n") + "\r\n"
  );
}
export function largestSection(r: SectionVolume) {
  return r.rows.reduce(
    (best, p, i) =>
      p.area !== null && (best < 0 || p.area > r.rows[best].area!) ? i : best,
    -1,
  );
}
