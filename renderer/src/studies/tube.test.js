import { test, expect } from "vitest";
import { tubePath, defaultPath } from "./geometry/tubePath.js";
import { begin } from "./geometry/studyCatalog.js";
import { bend, volume } from "./geometry/studyMeshes.js";
import { plan } from "./geometry/studyPlan.js";
import { checkpoint, read, replay } from "./geometry/studyReplay.js";
import { computeVertexNormals } from "../mesh/meshOps";
import { measureBody } from "../geometry/viewerMeasurements";
const make = () => ({ ...begin("bend"), stage: 4 });
const build = (x, edge = 0) => plan(x, edge, computeVertexNormals, measureBody);
test.each([0, 1, 10, 30, 45, 60, 75, 90, 120, 135, 150, 180])(
  "B32 tangent joins, length and measured volume at %i degrees",
  (angle) => {
    const x = make();
    x.values[3] = angle;
    const path = tubePath(defaultPath, angle);
    expect(path.length).toBeCloseTo(2 + (1.3 * angle * Math.PI) / 180, 12);
    for (const s of [path.inlet, path.inlet + path.arc]) {
      const a = path.frame(s - 1e-6),
        b = path.frame(s + 1e-6);
      a.tangent.forEach((v, i) => {
        expect(v).toBeCloseTo(b.tangent[i], 5);
        expect((b.origin[i] - a.origin[i]) / 2e-6).toBeCloseTo(v, 5);
      });
    }
    const r = bend(x);
    expect(volume(r.mesh)).toBeCloseTo(r.expected, 5);
    expect(build(x).volume).toBeCloseTo(r.expected, 5);
  },
);
test("B32 reject an inverted wall and restore both B31 and new paths", () => {
  const x = make();
  x.path.radius = 0.2;
  expect(build(x).error).toMatch(/inner wall/);
  x.path.radius = 1.6;
  const record = checkpoint("new", build(x));
  expect(replay(record, 3, build).input).toEqual(x);
  record.input.path.inlet = -1;
  expect(read(record)).toBeNull();
  delete x.path;
  const old = checkpoint("old", build(x));
  expect(replay(old, 0, build).input).toEqual(x);
  expect(bend(x).reference).toBeCloseTo(bend(x).area * 4);
});
test("B33 straight sleeve has a constant section and verified wall gap", () => {
  const x = make();
  x.values[3] = 0;
  x.path.limit = 1;
  for (const station of [0, 0.5, 1]) {
    x.path.station = station;
    const { inspection: r, guides, bodies } = build(x);
    expect(r.wall).toBeCloseTo(0.1, 10);
    expect(r.area).toBeCloseTo(
      8 *
        Math.tan(Math.PI / 8) *
        (0.45 ** 2 * Math.cos(Math.PI / 8) ** 2 - (0.45 * Math.cos(Math.PI / 8) - 0.1) ** 2),
      10,
    );
    expect(r.clearance).toBeCloseTo(0.55, 10);
    expect(r.first).toBeNull();
    expect(guides[0].lines[0][0].z).toBeCloseTo(2 * station - 1, 8);
    expect(bodies).toHaveLength(1);
  }
});
test("B33 resolve first plane contact on an arc and on the outlet tangent", () => {
  const x = make();
  for (const [limit, expected] of [
    [0.2, 0],
    [1, 1 + 1.3 * Math.acos(0.3 / 0.85)],
    [2, 1 + (1.3 * Math.PI) / 2 + 0.7],
  ]) {
    x.path.limit = limit;
    const r = build(x);
    expect(r.inspection.first).toBeCloseTo(expected, 9);
    expect(r.guides).toHaveLength(3);
    expect(r.inspection.minimum).toBeCloseTo(limit - 2.3, 9);
    expect(r.inspection.samples.every((v) => v >= r.inspection.minimum - 1e-10)).toBe(true);
    x.path.station = r.inspection.first / r.inspection.length;
    expect(build(x).inspection.clearance).toBeCloseTo(Math.min(0, limit - 0.45), 9);
  }
  const record = checkpoint("contact", build(x));
  expect(replay(record, 5, build).input).toEqual(x);
  record.input.path.station = 1.1;
  expect(read(record)).toBeNull();
});

import { retainTube, setLink } from "./geometry/tubeVariants.js";
import { tubeComparisonAction, tubeComparisonStation, tubeSeries } from "../graph2d/tubeComparison";
import { applyGraph2DAuthoring, Graph2DPointTableStore, createEmptyGraph2DDocument } from "@math3d/core";
import { Graph2DCommandAdapter } from "../graph2d/Graph2DCommandAdapter";

test("B34 A retains independent dimensions and responds only to selected links", () => {
  let x = retainTube(make());
  x.path.radius = 1.7;
  x.values[1] = 0.15;
  x.values[0] = 0.5;
  const [a, b] = build(x).pair;
  expect([a.profile, b.profile]).toEqual([0.5, 0.5]);
  expect(a.wall).toBeCloseTo(0.1, 10);
  expect(b.wall).toBeCloseTo(0.15, 10);
  expect(b.minimum - a.minimum).toBeCloseTo(-0.4, 8);
  x = setLink(x, "radius", true);
  x = setLink(x, "wall", true);
  const linked = build(x);
  expect(linked.pair[0]).toEqual(linked.pair[1]);
  x = setLink(x, "radius", false);
  x.path.radius = 2;
  x.comparisonMetric = "volume";
  const plan = build(x);
  expect(plan.pair.map((v) => v.radius)).toEqual([1.7, 2]);
  expect(plan.bodies[0].position.x).toBeLessThan(plan.bodies[1].position.x);
  const saved = JSON.parse(JSON.stringify(checkpoint("pair", plan)));
  expect(replay(saved, 2, build).pair).toEqual(plan.pair);
  expect(replay(saved, 2, build).input.comparisonMetric).toBe("volume");
  expect(read({ ...saved, input: { ...saved.input, comparisonMetric: "invalid" } })).toBeNull();
  const lines = plan.pair.map(variant => tubeSeries(variant, "volume"));
  expect(tubeComparisonStation(lines, .5)).toEqual({ exact: true, nearest: 20, values: plan.pair.map(v => v.ideal / 2) });
  const intermediate = tubeComparisonStation(lines, .51);
  expect(intermediate).toMatchObject({ exact: false, nearest: 20 });
  intermediate.values.forEach((value, i) => expect(value).toBeCloseTo(plan.pair[i].ideal * .51, 10));
  expect(saved.pairClearance.map(variant => variant.samples.at(-1)[0])).toEqual(plan.pair.map(variant => variant.length));
  expect(saved.pairClearance[0].samples[20][0]).not.toBe(saved.pairClearance[1].samples[20][0]);
  const old = structuredClone(saved);
  delete old.pairClearance;
  delete old.input.comparisonMetric;
  expect(replay(old, 2, build).pair).toEqual(plan.pair);
  expect(read({ ...saved, pairClearance: [] })).toBeNull();
  expect(read({ ...saved, pairClearance: [null, saved.pairClearance[1]] })).toBeNull();
  const invalid = structuredClone(saved);
  invalid.pairClearance[0].samples[3][1] += .1;
  expect(() => replay(invalid, 2, build)).toThrow(/saved paired clearance/);
  saved.pairMetrics[0][0] += 1;
  expect(() => replay(saved, 2, build)).toThrow(/disagrees/);
  saved.input.variant.links = ["unknown"];
  expect(read(saved)).toBeNull();
});
test.each(["clearance", "volume"])("B34 Graph commits and undoes both %s series together", (metric) => {
  const x = retainTube(make());
  x.path.radius = 1.6;
  const { pair } = build(x);
  const store = new Graph2DPointTableStore();
  const graph = new Graph2DCommandAdapter(createEmptyGraph2DDocument("tube-variants"));
  const action = tubeComparisonAction(pair, metric, store);
  const result = graph.commitScene(applyGraph2DAuthoring(graph.document(), action), action.type);
  expect(result.source.objects).toHaveLength(2);
  for (const [i, v] of pair.entries()) {
    const rows = tubeSeries(v, metric);
    expect(rows).toHaveLength(41);
    expect(rows.at(-1).y).toBeCloseTo(metric === "clearance" ? v.minimum : v.ideal, 10);
    expect(result.source.objects[i].label).toContain(i ? "Tube B" : "Tube A");
  }
  expect(graph.undo().source.objects).toHaveLength(0);
  expect(graph.redo().source.objects).toHaveLength(2);
});
test("B33 outlet tangency is contact and section frame is normal to the tangent", () => {
  const x = make();
  x.path.limit = 2.3;
  const { inspection: r } = build(x),
    f = tubePath(x.path, 90).frame(r.distance);
  expect(r.minimum).toBe(0);
  expect(r.first).toBeCloseTo(r.length, 9);
  for (const p of r.plane)
    expect(p.reduce((d, v, i) => d + (v - f.origin[i]) * f.tangent[i], 0)).toBeCloseTo(0, 10);
});
test("B34 unlinking with an incomplete edit keeps the snapshot recoverable", () => {
  let input = retainTube(make());
  input.values[0] = NaN;
  input = setLink(input, "profile", false);
  input.values[0] = 0.5;
  expect(build(input).pair.map((v) => v.profile)).toEqual([0.45, 0.5]);
});
const routeInput = (turn = -90) => {
  const x = make();
  x.path.second = { turn, join: 1, radius: 1.3 };
  return x;
};
test.each([-90, -130, 65, 90])("B35 continuous frames and volume for turn %i", (turn) => {
  const x = routeInput(turn),
    p = tubePath(x.path, 90);
  expect(p.length).toBeCloseTo(3 + (1.3 * (90 + Math.abs(turn)) * Math.PI) / 180, 10);
  for (const s of p.breaks.slice(1, -1)) {
    const a = p.frame(s - 1e-7),
      b = p.frame(s + 1e-7);
    for (const key of ["origin", "tangent"]) a[key].forEach((v, i) => expect(v).toBeCloseTo(b[key][i], 5));
    a.point([0.2, 0.1]).forEach((v, i) => expect(v).toBeCloseTo(b.point([0.2, 0.1])[i], 5));
  }
  const result = build(x);
  expect(result.error).toBeUndefined();
  expect(result.volume).toBeCloseTo(bend(x).expected, 5);
  expect(replay(checkpoint("route", result), 0, build).input).toEqual(x);
  if (turn === -130) expect(result.inspection.minimum).toBeLessThan(result.inspection.samples.at(-1));
});
test("B35 solves both legs and holds world endpoint through an edit", () => {
  const x = routeInput(),
    p = tubePath(x.path, 90),
    [a, , b] = p.frame(p.length).origin;
  const world = build(x).bodies[0].position.x;
  x.path.lock = [a, b, world];
  x.path.radius = 1.5;
  const q = tubePath(x.path, 90);
  expect(q.join).toBeCloseTo(0.8);
  expect(q.outlet).toBeCloseTo(0.8);
  expect(q.frame(q.length).origin[0]).toBeCloseTo(a);
  expect(q.frame(q.length).origin[2]).toBeCloseTo(b);
  expect(build(x, 22).bodies[0].position.x).toBe(world);
  x.path.radius = 3;
  expect(build(x).error).toMatch(/lock/);
  x.path.second.turn = 180;
  expect(build(x).error).toMatch(/lock/);
});
import { sceneClearance } from "./geometry/tubeClearance.js";
const straight = () => {
  const x = make();
  x.values[3] = 0;
  return bend(x);
};
const obstacle = { id: "target", x: 0, y: 0, z: 0, gap: 0.1 };
const wall = (at) => ({ id: "target", world: () => ({ positions: [at, -10, -10, at, 10, -10, at, 0, 10] }) });
test("B36 verify a known plane gap, solid containment, grazing and budget exhaustion", () => {
  const tube = straight(),
    src = wall(-1);
  const r = sceneClearance(tube, obstacle, src);
  expect(r.minimum).toBeCloseTo(0.55, 7);
  expect(r.lower).toBeGreaterThan(0.1);
  expect(r.status).toBe("clear");
  expect(sceneClearance(tube, { ...obstacle, gap: 0.55 }, src).first).toBe(0);
  expect(sceneClearance(tube, { ...obstacle, gap: 0.549 }, src, 41).status).toBe("unresolved");
  expect(sceneClearance(tube, obstacle, { ...src, inside: () => true }).first).toBe(0);
  expect(sceneClearance(tube, { ...obstacle, x: -0.55, gap: 0 }, src).first).toBe(0);
});
test("B36 detect a sub-station obstacle on a triangle face and locate first crossing", () => {
  const source = {
    id: "target",
    world: () => ({ positions: [-0.1, -0.1, 0.023, 0.1, -0.1, 0.023, 0, 0.1, 0.023] }),
  };
  const r = sceneClearance(straight(), { ...obstacle, gap: 0.001 }, source);
  expect(Math.min(...r.samples)).toBeGreaterThan(0.02);
  expect(r.first).toBeCloseTo(1.022, 4);
  expect(r.status).toBe("contact");
  expect(sceneClearance(straight(), { ...obstacle, gap: 0 }, source).first).toBeCloseTo(1.023, 4);
});
test("B36 replay obstacle ID and placement, fail safely if unavailable", () => {
  const x = routeInput();
  x.path.obstacle = { ...obstacle, x: 6, y: 1, z: 2 };
  const src = wall(-1);
  const makeScene = (a, e = 0) => plan(a, e, computeVertexNormals, measureBody, [src]);
  const result = makeScene(x);
  expect(result.error).toBeUndefined();
  expect(result.inspection.status).toBe("clear");
  expect(result.bodies[0].position).toEqual({ x: 6, y: 1, z: 2 });
  const rec = checkpoint("check", result);
  expect(replay(rec, 5, makeScene).inspection.minimum).toBe(result.inspection.minimum);
  expect(() => replay(rec, 5, build)).toThrow(/unavailable/);
});
import {
  refreshTubeAction,
  tubeLink,
  tubeSourceHash,
  tubePhysicalHash,
  tubeBinding,
  readTubeLinks,
} from "../graph2d/tubeComparison";
test.each(["volume", "clearance"])(
  "B37 %s preserves IDs across refresh, replay and manual changes",
  (metric) => {
    const store = new Graph2DPointTableStore(),
      graph = new Graph2DCommandAdapter(createEmptyGraph2DDocument("route"));
    const commit = (action) =>
      graph.commitScene(applyGraph2DAuthoring(graph.document(), action), action.type);
    const x = retainTube(routeInput()),
      { pair } = build(x);
    const doc = commit(tubeComparisonAction(pair, metric, store)),
      link = tubeLink(doc, pair, metric);
    x.graphs = { [metric]: link };
    const saved = JSON.parse(JSON.stringify(checkpoint("route", build(x))));
    expect(replay(saved, 4, build).input.graphs).toEqual(x.graphs);
    expect(tubeBinding(doc, link)).toBe("matched");
    expect(tubePhysicalHash(pair, metric)).toBe(link.physicalHash);
    const changedDistance = pair.map(variant => ({ ...variant, length: variant.length * 2 }));
    expect(tubeSourceHash(changedDistance, metric)).toBe(link.sourceHash);
    expect(tubePhysicalHash(changedDistance, metric)).not.toBe(link.physicalHash);
    const legacy = { ...link };
    delete legacy.physicalHash;
    expect(readTubeLinks({ [metric]: legacy })).toEqual({ [metric]: legacy });
    x.path.station = 0.2;
    expect(tubeSourceHash(build(x).pair, metric)).toBe(link.sourceHash);
    x.path.radius = 1.6;
    const updated = build(x).pair;
    expect(tubeSourceHash(updated, metric)).not.toBe(link.sourceHash);
    const next = commit(refreshTubeAction(doc, link, updated, store));
    const refreshed = tubeLink(next, updated, metric, link);
    expect(next.source.objects.map((o) => o.id)).toEqual(link.ids);
    expect(tubeBinding(graph.undo(), link)).toBe("matched");
    expect(tubeBinding(graph.redo(), refreshed)).toBe("matched");
    const manual = commit({ type: "visibility", objectId: link.ids[0] });
    expect(tubeBinding(manual, refreshed)).toBe("edited");
    expect(() => refreshTubeAction(manual, refreshed, pair, store)).toThrow(/preserve/);
    const removed = commit({ type: "delete", objectId: link.ids[0] });
    expect(tubeBinding(removed, refreshed)).toBe("missing");
    expect(readTubeLinks({ [metric]: { ...link, ids: ["series_1", "series_1"] } })).toEqual({});
  },
);
