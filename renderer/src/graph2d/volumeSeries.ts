import {
  graph2DPointDomain,
  type Graph2DPointTableStore,
  type Graph2DAuthoringAction,
} from "@math3d/core";
import type {
  SectionVolume,
  AdaptiveVolume,
  SectionProfile,
} from "@math3d/core";
import { profileMetrics, type ProfileMetric } from "./profileMetrics";
type Profile = SectionVolume | AdaptiveVolume | SectionProfile;
export function cumulativeRows(r: Profile) {
  let cumulative: number | null = 0;
  return r.rows.map((row) => {
    if (row.contribution === null || cumulative === null) cumulative = null;
    else cumulative += row.contribution;
    const width =
      "width" in row ? row.width : "width" in r ? r.width : r.rows[0].width;
    const upper = "upper" in row ? row.upper : row.distance + width / 2;
    return { ...row, width, upper, cumulative };
  });
}
export function profileSeries(r: Profile, metric: ProfileMetric) {
  return cumulativeRows(r).map((row) => ({
    x: metric === "cumulative" ? row.upper : row.distance,
    y: row[metric],
  }));
}
export function profileAction(
  r: Profile,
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
      label:
        ("initial" in r ? "Refined " : "volume" in r ? "" : "Seed ") +
        profileMetrics[metric] +
        " · " +
        r.slabs +
        " slabs",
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
export function volumeCsv(r: Profile) {
  const extra = "initial" in r ? r.rows : undefined;
  return (
    [
      "slab,midpoint,upper,width,status,paths,holes,area,perimeter,contribution,cumulative" +
        (extra ? ",lower,seed,depth" : ""),
      ...cumulativeRows(r).map((p, i) =>
        [
          i + 1,
          p.distance,
          p.upper,
          p.width,
          p.status,
          p.paths,
          p.holes,
          p.area,
          p.perimeter,
          p.contribution,
          p.cumulative,
          ...(extra ? [extra[i].lower, extra[i].seed + 1, extra[i].depth] : []),
        ].join(","),
      ),
    ].join("\r\n") + "\r\n"
  );
}
export function largestSection(r: Profile) {
  return r.rows.reduce(
    (best, p, i) =>
      p.area !== null && (best < 0 || p.area > r.rows[best].area!) ? i : best,
    -1,
  );
}
