import { describe, expect, it } from "vitest";
import { analyzeVectorField3DDifferential, captureFieldPresetView, captureProjectResources, createMath3DProject,
  createMixedWorkspaceDocument, createTemporalFieldSourceDocument, computeTemporalPathline,
  createVectorField3DDocument, defaultFieldStudio, exportProjectPackage, integrateVectorField3DTrajectories,
  normalizeVectorField3DDocument, parseProjectPackage, parseVectorField3DDocument, readPackagedScientificField,
  reviseVectorField3DWorkspace, sampleTemporalFieldProbe, searchVectorField3DEquilibria,
  serializeVectorField3DDocument, structuralHash, vectorField3DExpression, type VectorField3DDocument } from "@math3d/core";
import { fieldStudies } from "./fieldStudies";
import { calculateFieldEnsemble, summarizeFieldRuns } from "./fieldEnsemble";
import { volumeRaySteps } from "./FieldGpuReadout";
import { packRayVolume } from "./fieldVolumeModel";
import { temporalPathResidence } from "./fieldTimelineModel";
import { saddleConnectionCandidates, trajectoryKnot } from "./fieldTrajectoryMetrics";
import { importLegacyVtkSeries } from "./fieldVtk";
import { fieldHandoffDestinations, prepareFieldWorkspaceHandoff, restoreFieldWorkspaceHandoff } from "./fieldWorkspaceHandoff";

const base = fieldStudies[0]!.document;
const encode = (raw: string) => new TextEncoder().encode(raw);
const makeField = (id: string, components: readonly [string, string, string], seed: readonly [number, number, number] = [0, 0, 0]) =>
  createVectorField3DDocument({ ...base.source, seeds: [{ id: "seed", position: seed }],
    field: { kind: "expressions", components: components.map(text => vectorField3DExpression(text, "m/s")) as
      [ReturnType<typeof vectorField3DExpression>, ReturnType<typeof vectorField3DExpression>,
        ReturnType<typeof vectorField3DExpression>] },
  }, { stableKey: id });
const makeProject = (sources: readonly VectorField3DDocument[]) => createMath3DProject(createMixedWorkspaceDocument({
  entries: sources.map(checkpoint => ({ module: "vector3d", expected: checkpoint.identity, checkpoint, replay: null })),
  activeDocumentIds: [sources[0]!.identity.id], results: [], artifacts: [], relations: [], constructions: [],
  committedSelection: null,
}), { stableKey: "studio-reference" });

describe("FEX scientific studio", () => {
  it("cold reopens an exact preset and restores a checked cross-module selection", () => {
    const probe = [1.25, -.5, .125] as const;
    const view = { ...base.workspace!, layout: "quad" as const, probe, sliceCoordinates: probe,
      clipBounds: [[-2, 2], [-1, 1], [0, 1]] as const };
    const appearance = { ...defaultFieldStudio.presentation, palette: "viridis" as const, opacity: .4, paths: false };
    const preset = { name: "Vortex cut", source: base.identity, view: captureFieldPresetView(view),
      cursor: null, presentation: appearance };
    const saved = reviseVectorField3DWorkspace(base, { ...view, studio: { ...defaultFieldStudio, presets: [preset] } });
    const project = makeProject([saved]);
    const reopened = parseProjectPackage(exportProjectPackage(project,
      captureProjectResources(project, () => null))).project.workspace.entries[0]!.checkpoint as VectorField3DDocument;
    expect(reopened.identity).toEqual(base.identity);
    expect(reopened.workspace?.studio?.presets[0]).toEqual(preset);
    expect(normalizeVectorField3DDocument({ ...saved, workspace: { ...saved.workspace, studio: {
      ...saved.workspace!.studio, presets: [{ ...preset, view: { ...preset.view, probe: [300, 0, 0] } }],
    } } }).ok).toBe(false);
    const context = { projectId: project.identity.id, scalar: null };
    for (const destination of fieldHandoffDestinations) {
      const request = prepareFieldWorkspaceHandoff(saved, destination, context);
      expect(restoreFieldWorkspaceHandoff(base, JSON.parse(JSON.stringify(request)), context)).toEqual(saved);
      expect(() => restoreFieldWorkspaceHandoff(base, { ...request, workspaceHash: structuralHash({}) }, context)).toThrow(/checksum/i);
      expect(() => restoreFieldWorkspaceHandoff(base, request, { ...context, projectId: null })).toThrow(/matching Project/i);
    }
  });

  it("uses adaptive view quality without altering quantization or scientific samples", () => {
    expect(volumeRaySteps(128, "adaptive", true)).toBe(42);
    expect(volumeRaySteps(128, "adaptive", false)).toBe(128);
    expect(volumeRaySteps(128, "full", true)).toBe(128);
    expect(volumeRaySteps(128, "draft", false)).toBe(32);
    for (const n of [8, 17, 32, 64]) {
      const samples = Float64Array.from({ length: n ** 3 }, (_, i) => i / (n ** 3 - 1));
      const before = performance.now();
      const packed = packRayVolume({ values: samples, sampleShape: [n, n, n] });
      console.info(`FEX pack ${n}³ ${(performance.now() - before).toFixed(2)} ms · ${samples.byteLength} input bytes · ${packed.bytes.length} texture bytes`);
      let maxError = 0;
      for (let x = 0; x < n; x++) for (let y = 0; y < n; y++) for (let z = 0; z < n; z++)
        maxError = Math.max(maxError, Math.abs(packed.bytes[(z * n + y) * n + x]! / 255 - samples[(x * n + y) * n + z]!));
      expect(maxError).toBeLessThanOrEqual(.5 / 255 + Number.EPSILON);
      expect(samples.at(-1)).toBe(1);
    }
  });

  it("validates manufactured curl, divergence and the softened dipole symmetry", () => {
    const study = (id: string) => fieldStudies.find(f => f.id === id)!.document;
    const abc = analyzeVectorField3DDifferential(study("abc-2"), [0, 0, 0]);
    expect(abc.divergence).toBeCloseTo(0, 8);
    abc.curl!.forEach(component => expect(component).toBeCloseTo(2, 3));
    const gyre = analyzeVectorField3DDifferential(study("double-gyre-1"), [.8, .4, 0]);
    expect(Math.abs(gyre.divergence!)).toBeLessThan(.003);
    const dipole = analyzeVectorField3DDifferential(study("dipole-1"), [0, 0, 0]);
    expect(Math.hypot(...dipole.curl!)).toBeLessThan(1e-8);
    const rates = summarizeFieldRuns([1, 3, 5, 7])!;
    expect([rates.mean, rates.q25, rates.median, rates.q75]).toEqual([4, 2.5, 4, 5.5]);
    expect(rates.variance).toBeCloseTo(20 / 3, 14);
    expect(summarizeFieldRuns([3])?.standardDeviation).toBeNull();
    expect(summarizeFieldRuns([])).toBeNull();
  });

  it("screens a manufactured separatrix by endpoint proximity and reports physical segment speed", () => {
    const both = makeField("two-saddles", ["1-x^2", "y", "-z"], [-.999, 0, 0]);
    const search = searchVectorField3DEquilibria(both, undefined, { seedResolution: 5 });
    const artifact = integrateVectorField3DTrajectories(both);
    const path = artifact.trajectories[0]!;
    const knot = trajectoryKnot(path, 1, true)!;
    expect(knot.segmentMeanSpeed).toBeGreaterThan(0);
    expect(trajectoryKnot(path, 1, false)?.segmentMeanSpeed).toBeNull();
    const matches = saddleConnectionCandidates(artifact, search, .01);
    expect(matches).toEqual([expect.objectContaining({ seedId: "seed",
      from: expect.objectContaining({ position: [expect.closeTo(-1, 6), 0, 0] }),
      to: expect.objectContaining({ position: [expect.closeTo(1, 6), 0, 0] }) })]);
    expect(saddleConnectionCandidates(artifact, search, .0001)).toEqual([]);
    expect(saddleConnectionCandidates(artifact, { ...search, sourceHash: "changed" }, .01)).toEqual([]);
  });

  it("reports partial coverage separately from the ensemble intersection", () => {
    const reference = makeField("constant-reference", ["1", "0", "0"]);
    const restricted = makeField("half-plane", ["sqrt(x)", "0", "0"]);
    const report = calculateFieldEnsemble([reference, restricted], new Map(), 2, 0);
    expect([report.sampled, report.valid]).toEqual([256, 128]);
    expect(report.runs.map(run => [run.covered, run.paired])).toEqual([[256, 256], [128, 128]]);
    const gap = report.rows.find(row => row.position[0] < 0)!;
    expect(gap.values).toEqual([1, null]);
    expect(gap.available).toMatchObject({ mean: 1, count: 1, variance: null });
    expect(gap.statistics).toBeNull();
  });

  it("uses stored time intervals for residence along an exact constant-velocity path", async () => {
    const one = makeField("time-a", ["1", "0", "0"]), two = makeField("time-b", ["1", "0", "0"]);
    const project = makeProject([one, two]);
    const temporal = createTemporalFieldSourceDocument(project, [{ time: 0, documentId: one.identity.id },
      { time: 4, documentId: two.identity.id }], { stableKey: "flow-time", timeUnit: "s", interpolation: "linear" });
    const curve = await computeTemporalPathline(project, temporal,
      { seed: [-2, 0, 0], startTime: 0, endTime: 4, maxSteps: 16, method: "fixed-rk4" });
    const clip = [[-1, 1], [-1, 1], [-1, 1]] as const;
    expect(temporalPathResidence(curve, clip, .5)).toBe(0);
    expect(temporalPathResidence(curve, clip, 2)).toBeCloseTo(1, 12);
    expect(temporalPathResidence(curve, clip, 4)).toBeCloseTo(2, 12);
    expect(temporalPathResidence(curve, clip, 5)).toBeNull();
    const cursor = { source: temporal.identity, time: 2, path: curve.identity };
    const revised = reviseVectorField3DWorkspace(base, { ...base.workspace!, studio: { ...defaultFieldStudio, cursor } });
    expect(parseVectorField3DDocument(serializeVectorField3DDocument(revised)).workspace?.studio?.cursor).toEqual(cursor);
  });

  it("round-trips an exact uniform VTK series and interpolates its explicitly authored frame times", () => {
    const frame = (speed: number, x = "10 12 14") => encode("# vtk DataFile Version 3.0\nAdvection\nASCII\n" +
      "DATASET RECTILINEAR_GRID\nDIMENSIONS 3 2 2\nX_COORDINATES 3 double\n" + x +
      "\nY_COORDINATES 2 float\n20 22\nZ_COORDINATES 2 double\n30 32\n" +
      "POINT_DATA 12\nVECTORS drift double\n" + `${speed} 0 0\n`.repeat(12));
    const frames = [{ time: 1, raw: frame(1) }, { time: 5, raw: frame(5) }];
    const converted = importLegacyVtkSeries(frames, "cm");
    const { project, resources } = parseProjectPackage(converted.serialized);
    const temporal = project.workspace.timeSources![0]!;
    expect(temporal.source.frames.map(f => f.time)).toEqual([1, 5]);
    const transfers = new Map(project.workspace.entries.map(({ expected, checkpoint }) => [
      expected.id, readPackagedScientificField(checkpoint as VectorField3DDocument, item => resources.bytes(item)),
    ]));
    const first = project.workspace.entries[0]!.checkpoint;
    if (first.format !== "math3d.vector-field3d-document") throw new Error("Missing VTK vector checkpoint.");
    expect(first.metadata.title).toBe("Advection");
    expect(sampleTemporalFieldProbe(project, temporal, 3, [12, 21, 31], transfers).vector).toEqual([3, 0, 0]);
    expect(() => importLegacyVtkSeries([frames[0]!, { time: 5, raw: frame(5, "10 12 15") }], "cm"))
      .toThrow(/uniform lattice exactly/);
    expect(() => importLegacyVtkSeries([frames[1]!, frames[0]!], "cm")).toThrow(/increasing/);
  });
});
