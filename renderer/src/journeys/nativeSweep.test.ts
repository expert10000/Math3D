import { expect, test } from "vitest";
import type { Curve3D } from "@math3d/core";
import { adaptCoreCurveDefinition } from "../curveAnalysis/adapters";
import { MeshDocumentAdapter } from "../mesh/meshDocumentAdapter";
import { buildGuidedCurveSweep, curveStudyProbe } from "../studies/curveStudy";
import { runMeshStudy } from "../studies/meshStudyModel";
import { prepareSweepJourney } from "./nativeSweep";
import { captureSweepGroup, readSweepGroup } from "../studies/sweepSyncProject";

test("a reopened 96 × 12 circle sweep retains both seam choices, rejects edited geometry and rebinds only its source", () => {
  const circle: Curve3D = {
    id: "circle", name: "Circle", kind: "parametric", family: "parametric", dimension: 3,
    domain: { tMin: 0, tMax: 2 * Math.PI, closed: true, periodic: true },
    eval: t => ({ x: Math.cos(t), y: Math.sin(t), z: 0 }),
    derivative: t => ({ x: -Math.sin(t), y: Math.cos(t), z: 0 }),
    secondDerivative: t => ({ x: -Math.cos(t), y: -Math.sin(t), z: 0 }),
  };
  const definition = adaptCoreCurveDefinition(circle, { revision: 4, formulas: { x: "cos(t)", y: "sin(t)", z: "0" } });
  const { mesh, payload } = buildGuidedCurveSweep(circle, definition, {
    longitudinalResolution: 96, radialResolution: 12, tubeRadius: .1, outputMode: "tube",
  });
  const owner = MeshDocumentAdapter.fromMesh(mesh);
  const document = JSON.parse(JSON.stringify(owner.document()));
  const copy = MeshDocumentAdapter.restore({ document, resourceBytes: owner.resources.bytes(document.source.resource)! }).mesh();
  const route = prepareSweepJourney(copy, definition);
  const report = runMeshStudy(route.request);
  const face = payload.faceCount - 1;
  const choices = route.choices(report, face);
  const rows = route.profileStations(report);
  const savedGroup=captureSweepGroup("project-7",copy,definition,rows);
  const reopened=readSweepGroup(savedGroup,"project-7",definition);
  expect(reopened.revision).toBe(route.revision);
  expect(reopened.mesh.positions).toEqual(copy.positions);
  expect(reopened.stations(face).map(s=>s.parameter)).toEqual(choices.map(s=>s.parameter));
  expect(()=>readSweepGroup(savedGroup,"project-8",definition)).toThrow("another Project");
  expect(()=>readSweepGroup(savedGroup,"project-7",{...definition,fingerprint:"old"})).toThrow("Curve revision");
  expect(rows).toHaveLength(96);
  expect(rows[95].parameter).toBeCloseTo(95*2*Math.PI/96,12);
  for (const row of rows) expect(route.choices(report,row.face).some(c=>c.parameter===row.parameter)).toBe(true);
  expect(choices).toHaveLength(2);
  expect(choices[0].parameter).toBe(0);
  expect(choices[1].fraction).toBeCloseTo(95 / 96, 12);
  const pick = route.returnToSource(copy, definition, face, choices[1].parameter);
  expect(curveStudyProbe(circle, pick.fraction)?.curvature).toBeCloseTo(1, 5);
  expect(() => route.returnToSource(copy, definition, face, 1)).toThrow("exact");
  expect(() => route.returnToSource(copy, { ...definition, fingerprint: "changed" }, face, 0)).toThrow("revision");
  const edited = { ...copy, positions: copy.positions.slice() };
  edited.positions[0] += .125;
  expect(() => route.returnToSource(edited, definition, face, 0)).toThrow("correspondence");
  copy.positions[0] += .125;
  expect(() => route.returnToSource(copy, definition, face, 0)).toThrow("verified");
});
