import { test, expect } from "vitest";
import { checkObstacles, readObstacle } from "./geometry/tubeClearance.js";
import { begin } from "./geometry/studyCatalog.js";
import { bend } from "./geometry/studyMeshes.js";
import { plan } from "./geometry/studyPlan.js";
import { computeVertexNormals } from "../mesh/meshOps";
import { measureBody } from "../geometry/viewerMeasurements";
import { checkpoint, read, replay } from "./geometry/studyReplay.js";

const screen = (id, z) => ({ id, label: id, world: () => ({ positions: [-1, -1, z, 1, -1, z, 0, 1, z] }) });
const scene = [screen("b", 0.025), screen("a", 0.03)];
const obstacle = { id: "b", x: 0, y: 0, z: 0, gap: 0.1, extra: [{ id: "a", gap: 0.12 }] };
function setup() {
  const input = { ...begin("bend"), stage: 4 };
  input.values[3] = 0;
  input.path.obstacle = structuredClone(obstacle);
  return input;
}
const build = (input, sources = scene) => plan(input, 0, computeVertexNormals, measureBody, sources);
test("B38 checks individual margins and jumps to the first blocker including ties", () => {
  const x = setup(),
    r = build(x).inspection;
  expect(r.first).toBeCloseTo(0.91, 4);
  expect(r.highlight).toBe("a");
  expect(r.checks[0].first).toBeCloseTo(0.925, 4);
  x.path.obstacle.focus = "b";
  const b = build(x);
  expect(b.inspection.highlight).toBe("b");
  expect(b.inspection.contact[0][0][2]).toBeCloseTo(-0.075, 4);
  expect(b.inspection.first).toBe(r.first);
  expect(replay(checkpoint("route", b), 0, (input) => build(input)).inspection).toEqual(b.inspection);
  x.path.obstacle.extra[0].gap = 0.105;
  expect(build(x).inspection.ties).toEqual(["a", "b"]);
});
test("B38 unavailable, repeated or uncertain obstacles never yield clear", () => {
  const x = setup();
  expect(build(x, scene.slice(0, 1)).error).toMatch(/unavailable/);
  const mixed = checkObstacles(bend(x), obstacle, scene, 41);
  expect(mixed.status).toBe("unresolved");
  expect(mixed.first).not.toBeNull();
  const c = checkpoint("tube", build(x));
  c.input.path.obstacle.extra[0].id = "b";
  expect(read(c)).toBeNull();
  expect(() => readObstacle({ ...obstacle, extra: [{ id: "x", gap: -1 }] })).toThrow();
});
import { ports, routeLimits, searchRoutes, routeTrials } from "./geometry/tubeRouting.js";
const routed = () => {
  const x = setup();
  x.values[3] = 90;
  x.path.second = { turn: -90, radius: 1.3, join: 1 };
  x.path.obstacle.x = 8;
  return x;
};
test("B39 both port poses survive a bounded two-route search, with a fresh check for every result", async () => {
  const x = routed(),
    original = structuredClone(x);
  const result = await searchRoutes(x, routeLimits, build, { budget: 8, pause: async () => {} });
  expect(result.tested).toBe(8);
  expect(result.exhausted).toBe(true);
  expect(result.options).toHaveLength(2);
  expect(result.options[0].length).toBeLessThanOrEqual(result.options[1].length);
  for (const candidate of result.options) {
    const y = candidate.input;
    ports(y).forEach((v, i) => expect(v).toBeCloseTo(ports(x)[i], 7));
    expect(y.path.radius).toBeGreaterThanOrEqual(0.7);
    expect(build(y).inspection.checks.every((c) => c.status === "clear")).toBe(true);
    expect(candidate.reserve).toBeGreaterThan(0);
  }
  expect(x).toEqual(original);
});
test("B39 no unverified fallback, cancellation and impossible limits", async () => {
  const x = routed();
  expect(() => routeTrials(x, { ...routeLimits, min: 3 })).toThrow();
  const controller = new AbortController();
  const rejected = () => ({ inspection: { status: "unresolved" } });
  const result = await searchRoutes(x, routeLimits, rejected, { budget: 2, pause: async () => {} });
  expect(result.unresolved).toBe(2);
  expect(result.options).toEqual([]);
  expect(
    await searchRoutes(x, routeLimits, rejected, {
      signal: controller.signal,
      pause: async () => controller.abort(),
    }),
  ).toBeNull();
  x.path.obstacle.gap = 50;
  expect((await searchRoutes(x, routeLimits, build, { budget: 2 })).options).toEqual([]);
});
test("B39 detour clears a blocker crossing the initial connector", async () => {
  const x = routed();
  x.path.obstacle = { id: "fin", x: 0, y: 0, z: 0, gap: 0.02 };
  const fin = {
    id: "fin",
    world: () => ({ positions: [-1.8, -0.01, 1.29, -1.8, 0.01, 1.29, -1.8, 0, 1.31] }),
  };
  const check = (y) => build(y, [fin]);
  expect(check(x).inspection.status).toBe("contact");
  const result = await searchRoutes(x, routeLimits, check, { pause: async () => {} });
  expect(result.options).toHaveLength(2);
  for (const choice of result.options) expect(check(choice.input).inspection.status).toBe("clear");
}, 30000);
import { changedSources, stationCsv, routeDimensions, validateEvidence } from "./geometry/routeReview.js";
import { loadProject } from "./geometry/studyReplay.js";
test("B40 offline evidence survives round-trip and rejects changed measurements or route geometry", () => {
  const x = routed(),
    original = build(x),
    record = checkpoint("review", original);
  const serialized = JSON.stringify({ bank: [record] });
  const [saved] = loadProject(JSON.parse(serialized)).bank;
  expect(saved.review).toEqual(record.review);
  expect(validateEvidence(saved.input, saved.review)).toBe(true);
  expect(replay(saved, 2, (input) => build(input)).volume).toBeCloseTo(original.volume);
  expect(changedSources(saved.review, scene)).toHaveLength(0);
  const moved = [screen("b", 0.5), scene[1]];
  expect(changedSources(saved.review, moved).map((c) => c.id)).toEqual(["b"]);
  expect(changedSources(saved.review, scene.slice(1)).map((c) => c.id)).toEqual(["b"]);
  expect(() => replay(saved, 2, (input) => build(input, moved))).toThrow(/Stale/);
  const fresh = checkpoint("checked again", build(saved.input, moved));
  expect(fresh.review.digest).not.toBe(saved.review.digest);
  expect(JSON.stringify({ bank: [record] })).toBe(serialized);
  saved.review.checks[1].samples[5] += 1;
  expect(read(saved)).toBeNull();
  record.input.path.radius += 0.1;
  expect(read(record)).toBeNull();
});
test("B40 label-safe CSV exports all stations with physical distances and object revisions", () => {
  const input = routed(),
    fixture = [{ ...scene[0], label: '=sum(1,2)"\n' }, scene[1]];
  const review = checkpoint("export", build(input, fixture)).review;
  const rows = stationCsv(review).trim().split("\r\n");
  expect(rows).toHaveLength(83);
  expect(rows[1]).toContain(`"'=sum(1,2)"" "`);
  expect(rows[82]).toContain(",1," + review.length + ",");
  expect(rows[1]).toContain(review.checks[0].revision);
  const d = routeDimensions(input);
  expect(d.start).toEqual([8, 0, -1]);
  expect(d.connector).toBe(1);
  expect(d.end[0]).toBeCloseTo(4.4, 6);
});
