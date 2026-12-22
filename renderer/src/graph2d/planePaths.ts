import { createCurveDocument } from "@math3d/core";
import {
  graph2DPointDomain,
  type Graph2DAuthoringAction,
  type Graph2DPointTableStore,
  type ObliqueSection,
} from "@math3d/core";
export function planeRows(cut: ObliqueSection, id: number) {
  const p = cut.contours[id];
  if (!p || cut.status === "ambiguous")
    throw Error("A regular path is required");
  const points = p.closed ? [...p.vertices, p.vertices[0]] : p.vertices;
  return points.map(([x, y], i) => ({ id: "row_" + (i + 1), x, y }));
}
export function planeGraphAction(
  cut: ObliqueSection,
  id: number,
  store: Graph2DPointTableStore,
): Graph2DAuthoringAction {
  const rows = planeRows(cut, id);
  return {
    type: "create-point-series",
    draft: {
      label: "Plane path " + (id + 1),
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
export function planeCurve(cut: ObliqueSection, id: number, source: string) {
  const p = cut.contours[id];
  if (!p || cut.status === "ambiguous")
    throw Error("Choose an unambiguous path");
  const points = p.closed ? [...p.world, p.world[0]] : p.world;
  const { n, distance } = cut.frame;
  return createCurveDocument({
    stableKey: ["plane.path/1", source, n, distance, id],
    metadata: { title: "Plane contour " + (id + 1) },
    source: {
      representation: "polyline",
      dimension: 3,
      domain: {
        parameter: "sample",
        min: 0,
        max: points.length - 1,
        closed: p.closed,
        periodic: false,
      },
      units: { position: "unitless", parameter: "sample", angle: "rad" },
      orientation: { direction: "forward" },
      derivatives: null,
      dependencies: [],
      definition: {
        familyId: "plane.section/1",
        points,
        pointCount: points.length,
        settings: {
          source,
          offset: distance,
          nx: n[0],
          ny: n[1],
          nz: n[2],
          component: id,
          length: p.length,
          area: p.area,
          depth: p.depth,
        },
      },
    },
  });
}
