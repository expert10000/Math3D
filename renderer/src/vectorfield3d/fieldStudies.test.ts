import { expect, it } from "vitest";
import { evaluateAdvancedTensorMeasures, vectorFieldDerivedShape, analyzeVectorField3DDifferential, integrateVectorField3DTrajectories, parseVectorField3DDocument,
  reviseVectorField3DDocument, serializeVectorField3DDocument, sampleVectorField3DProbe,
  vectorField3DExpression } from "@math3d/core";
import { activeFieldStudy, fieldStudies } from "./fieldStudies";

const study = (id: string) => fieldStudies.find(value => value.id === id)!;

it("integrates the analytic vortex as a time orbit and the magnetic case by arc length", () => {
  const vortex = study("vortex");
  const artifact = integrateVectorField3DTrajectories(vortex.document);
  expect(artifact.solver).toMatchObject({ method: "adaptive-rk45", parameterUnit: "s" });
  const path = artifact.trajectories[0]!;
  expect(path.stopReason).toBe("time-limit");
  for (const point of path.points) {
    expect(point.position[0]).toBeCloseTo(Math.cos(point.time), 6);
    expect(point.position[1]).toBeCloseTo(Math.sin(point.time), 6);
    expect(point.position[2]).toBe(0);
  }
  const magnetic = integrateVectorField3DTrajectories(study("magnetic").document);
  expect(magnetic.solver).toMatchObject({ mode: "normalized-field-line", parameterUnit: "m" });
  expect(magnetic.trajectories[0]?.stopReason).toBe("line-limit");
});

it("uses independent analytic electric and Lorenz Jacobian references", () => {
  const electric = analyzeVectorField3DDifferential(study("electric").document, [1, 2, 0]);
  expect(electric.divergence).toBeCloseTo(0, 9);
  expect(electric.curl?.every(value => Math.abs(value) < 1e-9)).toBe(true);
  expect(electric.jacobian?.[0]?.[0]).toBeCloseTo(-1, 9);
  expect(electric.jacobian?.[1]?.[1]).toBeCloseTo(1, 9);
  const lorenz = study("lorenz").document;
  const origin = analyzeVectorField3DDifferential(lorenz, [0, 0, 0]);
  expect(origin.divergence).toBeCloseTo(-41 / 3, 9);
  expect(origin.jacobian?.[1]?.[0]).toBeCloseTo(28, 9);
  expect(origin.eigenanalysis.eigenvalues?.some(value => value.real > 0)).toBe(true);
  expect(origin.eigenanalysis.eigenvalues?.some(value => value.real < 0)).toBe(true);
});

it("recovers a heat snapshot and checks the diffusion scaling and radial flux", () => {
  const initial = study("heat-0"), later = study("heat-3");
  expect(initial.reference([0, 0, 0])[0]).toMatchObject({ value: 100, unit: "K" });
  expect(later.reference([0, 0, 0])[0]).toMatchObject({ value: 12.5, unit: "K" });
  const restored = parseVectorField3DDocument(serializeVectorField3DDocument(later.document));
  expect(activeFieldStudy(restored)).toBe(later);
  expect(restored.workspace?.probe).toEqual([1, 0, 0]);
  const atRadius2 = later.reference([2, 0, 0]);
  const expected = 12.5 * Math.exp(-0.25);
  expect(atRadius2[0]?.value).toBeCloseTo(expected, 12);
  expect(atRadius2[1]?.value).toBeCloseTo(expected / 4, 12);
  expect(sampleVectorField3DProbe(restored, [2, 0, 0]).vector).toEqual([0.25, 0, 0]);
  const field = restored.source.field;
  if (field.kind !== "expressions") throw new Error("Expected an analytic study.");
  const edited = reviseVectorField3DDocument(restored, { ...restored.source, field: {
    ...field, components: [vectorField3DExpression("2*x", "m/s"), field.components[1], field.components[2]],
  } });
  expect(activeFieldStudy(edited)).toBeUndefined();
});

it("separates rotation from strain on independently specified unit-gradient fields", () => {
  for (const [id, q, lambda, strain] of [
    ["vortex", 1, -1, 0], ["electric", -1, 1, Math.SQRT2],
  ] as const) {
    const document = study(id).document;
    const gradient = analyzeVectorField3DDifferential(document, [1, 0, 0]);
    const measured = evaluateAdvancedTensorMeasures(gradient.jacobian!, vectorFieldDerivedShape(document));
    expect(measured.qCriterion.value).toBeCloseTo(q, 9);
    expect(measured.lambda2.value).toBeCloseTo(lambda, 9);
    expect(Math.hypot(...measured.strain.flat())).toBeCloseTo(strain, 9);
  }
});

it("checks helical transport and crossed-field guiding-center drift at accepted solver times", () => {
  for (const id of ["helical-vortex", "crossed-drift"]) {
    const studyCase = study(id);
    const path = integrateVectorField3DTrajectories(studyCase.document).trajectories[0]!;
    expect(path.points.length).toBeGreaterThan(2);
    for (const { time, position } of path.points) {
      const expected = id === "helical-vortex" ? [Math.cos(2 * time), Math.sin(2 * time), time / 2] : [1, -2 * time, 0];
      expected.forEach((value, i) => expect(position[i]).toBeCloseTo(value, 5));
    }
  }
  const growth = study("lorenz").reference([1, 2, 3]).find(m => m.label === "Instantaneous squared-radius growth");
  // d(x²+y²+z²)/dt at (1,2,3) = 2(10 + 2·23 + 3·(-6)).
  expect(growth?.value).toBe(76);
});
