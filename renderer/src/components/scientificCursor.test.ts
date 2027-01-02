import { describe, expect, it } from "vitest";
import { ScientificCursorBus, projectQwzCursor, projectSpatialCursor, projectTimeCursor } from "./scientificCursor";
import { importQuantumSceneBundle } from "../../../src/main/quantumScene/importer";
import { projectVerifiedQwzCursor } from "../../../src/main/quantumScene/cursorProjection";
import { fileURLToPath } from "node:url";

const hash = "a".repeat(64);
const projectSource = { documentId: `math3d:graph2d:${"b".repeat(32)}`,
  revision: 1, structuralHash: `sha256:${hash}`, generation: 1 } as const;
const projectFrame = { kind: "cartesian" as const, frameId: "graph-world",
  axes: [{ name: "x", dimension: "length", unit: "m" },
    { name: "y", dimension: "length", unit: "m" }] };

describe("Scientific Cursor", () => {
  it("rejects reentrant publications while delivering the original Project selection", () => {
    const bus = new ScientificCursorBus();
    const seen: number[] = [];
    const draft = { source: projectSource, sourceModule: "graph2d", frame: projectFrame,
      position: [1, 2], resourceSha256: null, mode: "locked", originViewId: "project-graph" } as const;
    bus.subscribe(cursor => {
      expect(() => bus.publishProject({ ...draft, originViewId: "projection" }, projectSource)).toThrow(/during delivery/);
      seen.push(cursor.sequence);
    });
    bus.subscribe(cursor => seen.push(cursor.sequence));
    const published = bus.publishProject(draft, projectSource);
    expect(seen).toEqual([1, 1]);
    expect(bus.snapshot()).toBe(published);
  });
  it("shares one ordered bus with a source-pinned Project point without republishing it", () => {
    const bus = new ScientificCursorBus(), seen: string[] = [];
    bus.subscribe(cursor => seen.push(`${cursor.kind}:${cursor.sequence}`));
    bus.publish({ runId: "qwz", resultSha256: hash, datasetId: "k-grid",
      reciprocalPoint: { k: [0, 0], basisId: "qwz:rad/a", sampleIndex: 0 }, originViewId: "bands" });
    const cursor = bus.publishProject({ source: projectSource, sourceModule: "graph2d", frame: projectFrame,
      position: [1, 2], resourceSha256: null, mode: "locked", originViewId: "project-graph" }, projectSource);
    expect(cursor.position).toEqual([1, 2]);
    expect(seen).toEqual(["quantum:1", "project:2"]);
    expect(bus.snapshot()).toEqual(cursor);
    expect(() => bus.publishProject({ source: projectSource, sourceModule: "graph2d", frame: projectFrame,
      position: [1, 2], resourceSha256: null, mode: "locked", originViewId: "project-graph" },
    { ...projectSource, generation: 2 })).toThrow(/current source/);
    expect(() => bus.publishProject({ source: projectSource, sourceModule: "graph2d", frame: projectFrame,
      position: [Infinity, 2], resourceSha256: null, mode: "locked", originViewId: "project-graph" },
    projectSource)).toThrow(/finite coordinates/);
    expect(bus.snapshot()).toEqual(cursor);
  });
  it("publishes one ordered event and replays it without subscriber feedback", () => {
    const bus = new ScientificCursorBus();
    const seen: number[] = [];
    const unsubscribe = bus.subscribe(cursor => seen.push(cursor.sequence));
    bus.publish({ runId: "qwz", resultSha256: hash, datasetId: "k-grid",
      reciprocalPoint: { k: [0, 0], basisId: "qwz:rad/a", sampleIndex: 0 }, originViewId: "bands" });
    unsubscribe();
    bus.subscribe(cursor => seen.push(cursor.sequence));
    expect(seen).toEqual([1, 1]);
    expect(bus.snapshot()?.originViewId).toBe("bands");
  });
  it("rejects incomplete Quantum identity and snapshots the published coordinates", () => {
    const bus = new ScientificCursorBus();
    const k: [number, number] = [0.2, -0.4];
    const draft = { runId: "qwz", resultSha256: hash, datasetId: "k-grid",
      reciprocalPoint: { k, basisId: "qwz:rad/a", sampleIndex: 12 }, originViewId: "bands" };
    const cursor = bus.publish(draft);
    k[0] = 99;
    expect(cursor.reciprocalPoint?.k).toEqual([0.2, -0.4]);
    expect(() => bus.publish({ ...draft, datasetId: "" })).toThrow();
    expect(() => bus.publish({ ...draft, reciprocalPoint: { ...draft.reciprocalPoint, basisId: "" } })).toThrow();
    expect(() => bus.publish({ ...draft, reciprocalPoint: { ...draft.reciprocalPoint, sampleIndex: -1 } })).toThrow();
    expect(() => bus.publish({ ...draft, reciprocalPoint: { ...draft.reciprocalPoint, sampleIndex: 1.5 } })).toThrow();
    expect(bus.snapshot()).toEqual(cursor);
  });
  it("requires aligned physical k coordinates and source identity", () => {
    const cursor = new ScientificCursorBus().publish({ runId: "qwz", resultSha256: hash, datasetId: "k-grid",
      reciprocalPoint: { k: [0.2, -0.4], basisId: "qwz:rad/a", sampleIndex: 12 }, originViewId: "bands" });
    const target = { runId: "qwz", resultSha256: hash, basisId: "qwz:rad/a", sampleCount: 441,
      sample: { index: 12, k: [0.2, -0.4] as [number, number] } };
    expect(projectQwzCursor(cursor, target)).toEqual({ status: "matched", value: 12 });
    expect(projectQwzCursor(cursor, { ...target, sample: { index: 12, k: [0.3, -0.4] } }).status).toBe("mismatched-grid");
    expect(projectQwzCursor(cursor, { ...target, basisId: "different" }).status).toBe("incompatible-source");
  });
  it("projects hydrogen coordinates to exact samples and exposes ambiguity", () => {
    const cursor = new ScientificCursorBus().publish({ runId: "hydrogen", resultSha256: hash, datasetId: "psi",
      spatialPoint: { xyz: [0, 1.6, 3.2], coordinateSystemId: "field-grid" }, originViewId: "slice-z" });
    const target = { runId: "hydrogen", resultSha256: hash, coordinateSystemId: "field-grid",
      shape: [21, 21, 21] as [number, number, number], origin: [-16, -16, -16] as [number, number, number],
      spacing: [1.6, 1.6, 1.6] as [number, number, number] };
    expect(projectSpatialCursor(cursor, target)).toEqual({ status: "matched", value: [10, 11, 12] });
    expect(projectSpatialCursor({ ...cursor, spatialPoint: { xyz: [0.8, 1.6, 3.2], coordinateSystemId: "field-grid" } }, target).status)
      .toBe("ambiguous");
    expect(projectSpatialCursor(cursor, { ...target, spacing: [2, 2, 2] }).status).toBe("mismatched-grid");
  });
  it("projects irregular physical time by exact frame identity or sample value", () => {
    const cursor = new ScientificCursorBus().publish({ runId: "evolve", resultSha256: hash, datasetId: "time",
      timePoint: { value: 0.3, unit: "fs", frameId: "f1", sampleIndex: 1 }, originViewId: "bloch" });
    const target = { runId: "evolve", resultSha256: hash, unit: "fs", frameIds: ["f0", "f1", "f2"], values: [0, 0.3, 1.1] };
    expect(projectTimeCursor(cursor, target)).toEqual({ status: "matched", value: 1 });
    expect(projectTimeCursor(cursor, { ...target, frameIds: ["a", "b", "c"] })).toEqual({ status: "matched", value: 1 });
    expect(projectTimeCursor(cursor, { ...target, values: [0, 0.4, 1.1] }).status).toBe("mismatched-grid");
    expect(projectTimeCursor(cursor, { ...target, unit: "ps" }).status).toBe("incompatible-source");
  });
  it("projects QWZ vertex k to the independently verified curvature cell grid", async () => {
    const bands = await importQuantumSceneBundle(fileURLToPath(new URL(
      "../../../tests/fixtures/quantum-scene/run-97a132d1d712414bb62bb8c9212f517e-bands.qscene", import.meta.url)));
    const curvature = await importQuantumSceneBundle(fileURLToPath(new URL(
      "../../../tests/fixtures/quantum-scene/run-97a132d1d712414bb62bb8c9212f517e.qscene", import.meta.url)));
    const vertex = bands.arrays.get(bands.source.bands!.coordinates)!;
    const projected = projectVerifiedQwzCursor(curvature, { fingerprint: "a".repeat(64),
      runId: bands.source.provenance.runId, resultSha256: bands.source.provenance.resultSha256,
      k: [vertex[0], vertex[1]], basisId: `qwz:${bands.source.coordinates.units[0]}` });
    expect(projected.target).toBe("curvature");
    expect(projected.candidateCount).toBeGreaterThanOrEqual(1);
    expect(projected.distance).toBeGreaterThan(0);
    expect(projected.strategy).toBe("nearest-lowest-index");
    expect(() => projectVerifiedQwzCursor(curvature, { fingerprint: "a".repeat(64),
      runId: "other", resultSha256: bands.source.provenance.resultSha256,
      k: [vertex[0], vertex[1]], basisId: `qwz:${bands.source.coordinates.units[0]}` })).toThrow();
  });
});
