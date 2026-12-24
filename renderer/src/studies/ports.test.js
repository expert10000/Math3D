import { inspectConnection, translatedSources, assess, translate } from "./geometry/assembly.js";
import { test, expect } from "vitest";
import { Vector3 } from "three";
import { anchor, port, refresh, readPort } from "./geometry/ports.js";
import { loft, rect, circle } from "./geometry/studyMeshes.js";
import { begin } from "./geometry/studyCatalog.js";
import { plan } from "./geometry/studyPlan.js";
import { fillet } from "./geometry/spatialRoute.js";
import { computeVertexNormals } from "../mesh/meshOps";
import { measureBody } from "../geometry/viewerMeasurements";
import { checkpoint, read, replay } from "./geometry/studyReplay.js";
const box = loft([rect(1, 0), rect(1, 2)], "box");
function source(id, mesh = box, x = 0) {
  return {
    id,
    label: id,
    local: () => mesh,
    world: () => ({ ...mesh, positions: mesh.positions.map((v, i) => (i % 3 === 0 ? v + x : v)) }),
  };
}
test("B41 follows object and face IDs, flags missing and changed topology", () => {
  const a = source("a"),
    b = source("a", box, 3),
    p = port(a, 9);
  expect(new Vector3(...p.center).distanceTo(new Vector3(0, 0, 2))).toBeLessThan(1e-10);
  expect(p.normal).toEqual([0, 0, 1]);
  expect(anchor({ ...p, flip: true }).z).toBeCloseTo(1.9);
  expect(
    new Vector3(...refresh(readPort(p), [source("b"), b]).center).distanceTo(new Vector3(3, 0, 2)),
  ).toBeLessThan(1e-10);
  expect(() => refresh(p, [])).toThrow(/Missing/);
  expect(() => refresh(p, [source("a", { ...box, indices: box.indices.slice(3) })])).toThrow(/topology/);
  expect(() => port(a, 0, "rim")).toThrow(/circular/);
  expect(() => port(source("bad", { ...box, indices: [...box.indices, 0, 1, 2] }), 0)).toThrow(/Ambiguous/);
  expect(() => readPort({ ...p, offset: NaN })).toThrow();
});
test("B41 circular caps and open rims under nonuniform scaling and rotation", () => {
  for (const closed of [true, false]) {
    const mesh = loft([circle(1, 0, 12), circle(1, 2, 12)], "pipe", closed),
      s = source("a", mesh);
    s.world = () => ({
      ...mesh,
      positions: mesh.positions.map((v, i) =>
        i % 3 === 0 ? mesh.positions[i + 2] + 4 : i % 3 === 1 ? 3 * v : -2 * mesh.positions[i - 2],
      ),
    });
    const p = port(s, closed ? 25 : 1, "rim");
    expect(new Vector3(...p.center).distanceTo(new Vector3(6, 0, 0))).toBeLessThan(1e-6);
    expect(p.normal[0]).toBeCloseTo(1);
  }
});

const sources = [source("a"), source("b", box, 4)];
function setup() {
  return { ...begin("ports"), stage: 3, ports: sources.map((s) => port(s, 9)) };
}
const build = (input, edge = 0) =>
  inspectConnection(input, plan(input, edge, computeVertexNormals, measureBody, sources), sources);
test("B42 planar parallel ports and spatial parallel transport through three turns", () => {
  const input = setup(),
    r = build(input);
  expect(r.error).toBeUndefined();
  expect(r.route.path.length).toBeCloseTo(5 + (Math.PI - 4) * 0.18, 7);
  expect(r.volume).toBeCloseTo(r.route.path.length * r.route.profile.area, 3);
  input.waypoint = [2, 1.3, 3];
  const result = build(input);
  expect(result.error).toBeUndefined();
  const { path } = result.route;
  expect(path.bends).toHaveLength(3);
  expect(path.frame(0).tangent[2]).toBeCloseTo(1);
  expect(path.frame(path.length).tangent[2]).toBeCloseTo(-1);
  for (const [i, s] of [0, path.length].entries())
    expect(new Vector3(...path.frame(s).origin).distanceTo(anchor(input.ports[i]))).toBeLessThan(1e-8);
  for (const s of path.breaks) {
    const a = path.frame(s - 1e-8),
      b = path.frame(s + 1e-8);
    for (const k of ["u", "v", "tangent", "origin"])
      expect(new Vector3(...a[k]).distanceTo(new Vector3(...b[k]))).toBeLessThan(1e-6);
    expect(new Vector3(...a.u).cross(new Vector3(...a.v)).dot(new Vector3(...a.tangent))).toBeCloseTo(1);
  }
  const record = JSON.parse(JSON.stringify(checkpoint("Spatial", result)));
  expect(replay(record, 0, build).volume).toBe(result.volume);
  record.input.ports[0].normal = [0, 0, 0];
  expect(read(record)).toBeNull();
});
test("B42 rejects insufficient radii, short legs, reversals and self-crossings", () => {
  const input = setup();
  input.values[2] = 0.04;
  expect(build(input).error).toMatch(/radius/);
  input.values[2] = 1;
  expect(build(input).error).toMatch(/overlap/);
  expect(() =>
    fillet(
      [
        [0, 0, 0],
        [1, 0, 0],
        [0, 0, 0],
      ].map((p) => new Vector3(...p)),
      0.2,
      0.1,
    ),
  ).toThrow(/double back/);
  const cross = setup();
  cross.ports[1] = { ...cross.ports[1], center: [1, 0, 2.25], normal: [-1, 0, 0] };
  cross.values[3] = 2;
  cross.waypoint = [-1, 0, 4.1];
  expect(plan(cross, 0, computeVertexNormals, measureBody, sources).error).toMatch(/intersect/i);
});

test("B43 reopen, detect motion or a stale obstacle, recheck and preserve unrelated objects", () => {
  const input = setup(),
    r = build(input),
    record = JSON.parse(JSON.stringify(checkpoint("Port pair", r)));
  expect(read(record).clearance).toHaveLength(2);
  expect(assess(record, sources).changes).toEqual([]);
  const move = { id: "b", delta: [1, 0, 0] },
    scene = translatedSources(sources, move);
  const { ports, changes } = assess(record, scene);
  expect(changes).toEqual(["Outlet moved", "b clearance changed"]);
  expect(inspectConnection(input, r, scene).error).toMatch(/moved/);
  const proposed = { ...input, ports };
  const checked = inspectConnection(
    proposed,
    plan(proposed, 0, computeVertexNormals, measureBody, scene),
    scene,
  );
  expect(checked.volume).toBeGreaterThan(r.volume);
  expect(checked.clearance[0].samples).not.toEqual(record.clearance[0].samples);
  expect(assess(checkpoint("Moved", checked), scene).changes).toEqual([]);
  const original = { id: "b", transform: { position: { x: 4, y: 0, z: 0 } } };
  expect(translate(original, move).transform.position.x).toBe(5);
  expect(original.transform.position.x).toBe(4);
  const other = { id: "other" };
  expect(translate(other, move)).toBe(other);
  expect(assess(record, [sources[0]]).error).toMatch(/Missing/);
  const obstacle = source("block", box, 2);
  const withObstacle = { ...input, obstacle: "block" };
  const checked3 = inspectConnection(withObstacle, r, [...sources, obstacle]);
  const saved = checkpoint("3 checks", { ...checked3, input: withObstacle });
  expect(saved.clearance.length).toBe(3);
  expect(assess(saved, [...sources, source("block", box, 7)]).changes).toEqual(["block clearance changed"]);
  record.clearance[0].samples.pop();
  expect(read(record)).toBeNull();
});

test("B41 reversed winding changes the normal and a flip restores the anchor", () => {
  const reverse = { ...box, indices: box.indices.map((_, i) => box.indices[i - (i % 3) + 2 - (i % 3)]) };
  const p = port(source("a", reverse), 9);
  expect(p.normal[2]).toBeCloseTo(-1);
  expect(anchor({ ...p, flip: true }).distanceTo(anchor(port(sources[0], 9)))).toBeLessThan(1e-8);
});
test("B42 straight connection preserves hollow volume and consistent wall orientation", () => {
  const input = setup();
  input.ports[1] = { ...input.ports[1], center: [0, 0, 6], normal: [0, 0, -1] };
  const r = plan(input, 0, computeVertexNormals, measureBody, sources);
  expect(r.route.path.length).toBeCloseTo(3.8, 8);
  expect(r.volume).toBeCloseTo(3.8 * r.route.profile.area, 6);
  const { positions, indices } = r.bodies[0].mesh;
  const dot = (i) => {
    const [a, b, c] = Array.from(indices.slice(i, i + 3), (j) => new Vector3().fromArray(positions, j * 3));
    return b
      .sub(a)
      .cross(c.sub(a))
      .dot(new Vector3(a.x, a.y, 0));
  };
  expect(dot(0)).toBeGreaterThan(0);
  expect(dot(12 * 6 * r.route.path.stations.length)).toBeLessThan(0);
});

import { handoff } from "./meshHandoff";
import { inspectPatch, refine } from "./meshRefinement";
test("B44–B46 port tube survives world handoff and a patch split",()=>{
 const tube=build({...setup(),waypoint:[2,1.3,3]});
 const s=handoff({id:"tube",name:"Port assembly",revision:2,dataset:true,mesh:tube.bodies[0].mesh});
 expect(s.metrics.signed).toBeCloseTo(tube.volume,6);
 const refined=refine(inspectPatch(s.mesh),45,true);
 expect(refined.metrics.signed).toBeCloseTo(tube.volume,5);
 expect(refined.metrics.area).toBeCloseTo(tube.area,5);
 expect(refined.inspection).toMatchObject({boundary:0,nonmanifold:0,winding:0,components:1});
});

import {describeRoute,analyzePreview} from "./flowAnalysis";
test("B48 traces outer and reverse inner bridges to centerline stations and separates caps",()=>{
 const input=setup(),result=build(input);
 const route=describeRoute(result.route,input.values[2]);
 const count=route.samples.length;
 expect(route.station[0]).toBe(0);
 expect(route.station.at(-25)).toBe(0);
 expect(route.station[24*count]).toBeNull();
 expect(route.station.at(-1)).toBeNull();
 expect(route.station[24*(count+1)]).toBe(count-1);
 const src=handoff({id:"tube",name:"Tube",mesh:result.bodies[0].mesh,revision:1,dataset:true,route});
 const preview=refine(inspectPatch(src.mesh),27,true);
 const report=analyzePreview(src,preview);
 const c=report.comparison;
 expect(c.byFace).toEqual(preview.parents.map(i=>route.station[i]));
 expect(route.samples[c.byFace[c.bend]].kappa).toBeCloseTo(1/input.values[2]);
 expect(route.samples[c.byFace[c.straight]].kappa).toBe(0);
 expect(c.error).toBeCloseTo(result.volume-result.route.profile.area*result.route.path.length,7);
 expect(report.peak).not.toBeNull();
 expect(report.mean[report.peak]).toBeGreaterThan(0);
 expect(report.refs.preview).not.toBe(report.refs.source);
 expect(()=>analyzePreview({...src,fingerprint:"changed"},preview)).toThrow(/changed/);
});

import {remapStation} from "./flowAnalysis";
import {checkSource,readFlow} from "./meshFlowProject";
test("B49 validate saved probe and dependencies, remap a changed fillet on the same wall",()=>{
 const input=setup(),result=build(input);
 const route=describeRoute(result.route,input.values[2]);
 const src=handoff({id:"tube",name:"Tube",mesh:result.bodies[0].mesh,revision:1,dataset:true,route});
 const preview=refine(inspectPatch(src.mesh),27,true);
 const report=analyzePreview(src,preview);
 const probe=report.comparison.bend,parent=preview.parents[probe];
 const analysis={previewId:report.refs.preview,probe,parent,station:route.station[parent],tube:true,camera:null};
 const saved={version:2,id:"tube",fingerprint:src.fingerprint,revision:1,face:27,ring:true,preview:true,step:"analysis",camera:null,meshCamera:null,analysis};
 const record=readFlow(JSON.parse(JSON.stringify({meshFlow:saved})));
 expect(record).toEqual(saved);
 checkSource(record,src);
 expect(()=>readFlow({meshFlow:{...saved,preview:false}})).toThrow();
 expect(()=>readFlow({meshFlow:{...saved,analysis:{...analysis,probe:-1}}})).toThrow();
 for(const delta of [{parent:parent+1},{probe:50000},{previewId:"changed"},{station:null},{tube:false}])
  expect(()=>checkSource({...record,analysis:{...analysis,...delta}},src)).toThrow();
 for(const delta of [{portError:"Moved"},{id:"x"},{revision:2},{route:null}])
  expect(()=>checkSource(record,{...src,...delta})).toThrow();
 const changed=build({...input,waypoint:[2,1.3,3]});
 const next=describeRoute(changed.route,input.values[2]);
 expect(next.samples.length).not.toBe(route.samples.length);
 for(let i=0;i<route.station.length;i+=7){
   const j=remapStation(route,next,i),a=route.station[i],b=next.station[j];
   expect(j%route.stride).toBe(i%route.stride);
   expect(route.samples[a]?.bend).toBe(next.samples[b]?.bend);
   expect(i<route.station.length/2).toBe(j<next.station.length/2);
 }
});
