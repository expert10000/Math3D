import {test} from "vitest";
import assert from "node:assert/strict";
import { studies, begin } from "./geometry/studyCatalog.js";
import { volume, bend, sub, cross } from "./geometry/studyMeshes.js";
import { plan } from "./geometry/studyPlan.js";
import { checkpoint, read, guard, replay, loadProject } from "./geometry/studyReplay.js";
import { section, regular } from "./geometry/studyProfile.js";
function metric(m) {
  const { indices: I, positions: p } = m;
  let area = 0;
  const point = (k) => Array.from(p.slice(3 * k, 3 * k + 3));
  const edges = new Map();
  for (let i = 0; i < I.length; i += 3) {
    const a = point(I[i]),
      b = point(I[i + 1]),
      c = point(I[i + 2]);
    const triangle = Math.hypot(...cross(sub(b, a), sub(c, a))) / 2;
    assert(triangle > 0);
    area += triangle;
    for (let j = 0; j < 3; j++) {
      const x = I[i + j],
        y = I[i + ((j + 1) % 3)];
      const edge = Math.min(x, y) + "/" + Math.max(x, y);
      edges.set(edge, (edges.get(edge) || 0) + (x < y ? 1 : -1));
    }
  }
  return { area, volume: [...edges.values()].every((v) => v === 0) ? volume(m) : null };
}
const build = (input, edge = 0) => plan(input, edge, (x) => x, metric);
for (const s of studies)
  for (let stage = 0; stage <= s.steps.length; stage++) {
    test(s.title + " / " + stage, () => {
      const input = { ...begin(s.id), stage };
      const r = build(input, 1);
      assert.equal(r.error, undefined);
      assert(r.area > 0 && r.bodies.length >= 1);
      assert(r.bodies.every((b) => b.mesh.positions.every(Number.isFinite)));
      const saved = JSON.parse(JSON.stringify(checkpoint(s.title, r)));
      const copy = replay(saved, 7, build);
      assert.deepEqual(copy.input, input);
      assert(Math.abs(copy.center.x - r.center.x - 6) < 1e-6);
      assert.throws(() => replay({ ...saved, area: r.area + 1 }, 1, build));
      assert.throws(() => replay({ ...saved, finding: "incorrect" }, 1, build));
    });
  }
test("geometry of circular bend converges for an asymmetric section", () => {
  const x = begin("bend");
  x.stage = 3;
  x.sketch[0][0] += 0.025;
  for (const a of [0, 45, 75, 90, 135, 180]) {
    x.values[3] = a;
    let error = Infinity;
    for (const n of [6, 12, 24, 48]) {
      x.values[4] = n;
      const r = bend(x),
        v = volume(r.mesh);
      assert(Math.abs(v - r.expected) < 1e-5);
      assert(Math.abs(v - r.reference) <= error + 1e-6);
      error = Math.abs(v - r.reference);
    }
  }
});
test("hold closed profile, convexity and wall constraints", () => {
  const p = regular(6);
  assert.throws(() => section(p, 0.2, 0.3));
  assert.throws(() => section(p.reverse(), 1, 0.1));
  assert.throws(() => section([p[1], p[3], p[0], p[5]], 1, 0.1));
  assert.match(build({ ...begin("bend"), closed: false }).error, /Close/);
});
test("replay guard rejects a moved, locked, invalid or dependent result", () => {
  const input = { ...begin("bend"), stage: 4 },
    r = build(input),
    b = r.bodies[0],
    record = checkpoint("Elbow", r);
  const o = { members: ["a"], edge: 0, record };
  const obj = {
    ...b,
    id: "a",
    visible: true,
    transform: { position: { ...b.position }, rotation: { x: 0, y: 0, z: 0 }, scale: { x: 1, y: 1, z: 1 } },
  };
  assert.doesNotThrow(() => guard(o, [obj], new Set(), [], build));
  assert.throws(() => guard(o, [obj], new Set(["a"]), [], build));
  assert.throws(() => guard(o, [obj], new Set(), [{ sourceObjectId: "a" }], build));
  obj.transform.position.x += 1;
  assert.throws(() => guard(o, [obj], new Set(), [], build));
  assert.equal(read({ ...record, version: 2 }), null);
  assert.equal(loadProject({ bank: Array(80).fill(record) }).bank.length, 24);
});
test("Euler, sphere and volume identity checks", () => {
  const solve = (id) => build({ ...begin(id), stage: 3 });
  assert.match(solve("euler").finding, / = 0$/);
  const [p, q] = solve("cavalieri").bodies;
  assert(Math.abs(volume(p.mesh) - volume(q.mesh)) < 1e-6);
  assert(solve("refine").curve.every((v, i, a) => !i || v < a[i - 1]));
  assert.equal(solve("mobius").volume, null);
  assert.equal(solve("saddle").volume, null);
});

import { computeVertexNormals } from "../mesh/meshOps";
import { measureBody } from "../geometry/viewerMeasurements";
test("all stages replay using the Math3D renderer's normals and body metrics", () => {
  const nativePlan = (input, edge) => plan(input, edge, computeVertexNormals, measureBody);
  for (const study of studies) {
    for (let stage = 0; stage <= study.steps.length; stage++) {
      const input = { ...begin(study.id), stage };
      const result = nativePlan(input, 0);
      assert.equal(result.error, undefined, study.id + " " + stage + " " + result.error);
      assert.deepEqual(replay(checkpoint(study.title, result), 2, nativePlan).input, input);
    }
  }
});
