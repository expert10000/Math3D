import { describe, expect, it } from "vitest";
import type { VolumeGrid } from "../scene/datasets";
import { adaptDenseGridVolume } from "./infrastructure";
import { analyzeVolumeIsosurface } from "./isosurface";
import { MAX_LABEL_BOUNDARY_CELLS, volumeLabelBoundaryObj } from "./labelBoundary";
import { connectedComponentsLabelMap, thresholdVolumeMask } from "./segmentation";

const shearedGrid: VolumeGrid = {
  dims: [2, 1, 1], scalars: Float64Array.of(5, 5), centering: "cell",
  origin: [10, 20, 30], spacing: [-1, 2, 3], direction: [2, 1, 0, 0, 1, 0, 0, 0, 1],
};

function fixture(grid: VolumeGrid = shearedGrid) {
  const source = adaptDenseGridVolume({ id: "label-fixture", label: "Label fixture", sourceLabel: "fixture",
    dataset: { kind: "volume", grid }, grid, tracker: new Map(), positionUnits: "mm", coordinateSystem: "lab" });
  const threshold = 1;
  const mask = thresholdVolumeMask(grid, threshold, Infinity, {
    sourceVolumeId: source.identity.volumeId, sourceVolumeRevision: source.identity.volumeRevision,
    sourceSampledGridRevision: source.identity.sampledGridRevision,
  });
  return { map: connectedComponentsLabelMap(mask), source, threshold, preview: false, labelId: 1 };
}

function readObj(text: string) {
  const lines = text.split("\n");
  const positions = lines.filter(line => line.startsWith("v ")).map(line => line.slice(2).split(" ").map(Number));
  const faces = lines.filter(line => line.startsWith("f ")).map(line => line.slice(2).split(" ").map(value => Number(value) - 1));
  return { positions, faces };
}

describe("Volume label boundary OBJ", () => {
  it("exports the closed physical shape of a reflected and sheared two-cell label", () => {
    const request = fixture();
    const result = volumeLabelBoundaryObj(request);
    expect(result).toMatchObject({ vertexCount: 12, triangleCount: 20 });
    const { positions, faces } = readObj(result.text);
    expect(positions).toHaveLength(12);
    expect(new Set(positions.map(point => point.join(","))).size).toBe(12);
    expect(faces).toHaveLength(20);
    const metrics = analyzeVolumeIsosurface({ positions: Float32Array.from(positions.flat()), indices: Uint32Array.from(faces.flat()) });
    expect(metrics).toMatchObject({
      watertight: true, boundaryEdgeCount: 0, nonManifoldEdgeCount: 0, enclosedVolume: 24,
      bounds: { min: [6, 19, 28.5], max: [12, 21, 31.5] },
    });
    expect(metrics.surfaceArea).toBeCloseTo(40 + 12 * Math.sqrt(2), 12);
    const signedVolume = faces.reduce((sum, [i, j, k]) => {
      const [[a, b, c], [d, e, f], [g, h, l]] = [positions[i], positions[j], positions[k]];
      return sum + (a * (e * l - f * h) + b * (f * g - d * l) + c * (d * h - e * g)) / 6;
    }, 0);
    expect(signedVolume).toBeCloseTo(24, 12);
    const provenance = JSON.parse(result.text.split("\n")[1].slice("# provenance ".length));
    expect(provenance).toMatchObject({
      method: "exposed-cell-faces", scope: "loaded-grid", positionUnits: "mm", coordinateSystem: "lab",
      sourceVolumeId: request.source.identity.volumeId, sourceVolumeRevision: request.source.identity.volumeRevision,
      sourceSampledGridRevision: request.source.identity.sampledGridRevision, labelId: 1, threshold: 1,
      grid: { centering: "cell", dimensions: [2, 1, 1], origin: [10, 20, 30], spacing: [-1, 2, 3] },
    });
  });

  it("exports one corner label with the same exact cell bounds as a singleton grid", () => {
    const grid: VolumeGrid = { dims: [2, 2, 2], scalars: Float64Array.of(5, 0, 0, 0, 0, 0, 0, 0),
      centering: "cell", origin: [16_777_217, 0, 0] };
    const corner = volumeLabelBoundaryObj(fixture(grid));
    const singleton = volumeLabelBoundaryObj(fixture({ ...grid, dims: [1, 1, 1], scalars: Float64Array.of(5) }));
    expect(corner).toMatchObject({ vertexCount: 8, triangleCount: 12 });
    expect(readObj(corner.text)).toEqual(readObj(singleton.text));
    expect(new Set(readObj(corner.text).positions.map(([x]) => x))).toEqual(new Set([16_777_216.5, 16_777_217.5]));
  });

  it("withholds previews, stale inputs, invalid transforms and ineligible labels", () => {
    const current = fixture();
    expect(() => volumeLabelBoundaryObj({ ...current, preview: true })).toThrow(/apply to retain/);
    expect(() => volumeLabelBoundaryObj({ ...current, threshold: 2 })).toThrow(/grid or threshold changed/);
    const changed = { ...current.source, identity: { ...current.source.identity,
      sampledGridRevision: current.source.identity.sampledGridRevision + 1 } };
    expect(() => volumeLabelBoundaryObj({ ...current, source: changed })).toThrow(/grid or threshold changed/);
    expect(() => volumeLabelBoundaryObj({ ...current, labelId: 31 })).toThrow(/foreground label/);
    expect(() => volumeLabelBoundaryObj(fixture({ ...shearedGrid, centering: "point" }))).toThrow(/cell-centered/);
    expect(() => volumeLabelBoundaryObj(fixture({ ...shearedGrid, direction: [1, 1, 0, 0, 0, 0, 0, 0, 1] }))).toThrow(/nondegenerate/);
    expect(() => volumeLabelBoundaryObj(fixture({ ...shearedGrid, origin: [1e30, 1e30, 1e30] }))).toThrow(/cannot be represented/);
  });

  it("refuses grids and exposed-face counts above the admission limits", () => {
    const current = fixture();
    const dimensions: [number, number, number] = [MAX_LABEL_BOUNDARY_CELLS + 1, 1, 1];
    expect(() => volumeLabelBoundaryObj({
      ...current, map: { ...current.map, dimensions, data: new Uint32Array(dimensions[0]) },
      source: { ...current.source, spatial: { ...current.source.spatial, dimensions } },
    })).toThrow(/2,097,152 cells/);

    const dims: [number, number, number] = [64, 64, 32];
    const scalars = Float32Array.from({ length: 64 * 64 * 32 }, (_, i) =>
      Math.floor(i / (64 * 64)) % 2 === 0 || i % 64 === 0 ? 5 : 0);
    expect(() => volumeLabelBoundaryObj(fixture({ dims, scalars, centering: "cell" }))).toThrow(/100,000 exposed cell faces/);
  });
});
