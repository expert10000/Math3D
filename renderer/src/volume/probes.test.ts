import { describe, expect, it } from "vitest";

import type { VolumeDataset } from "../scene/datasets";
import {
  adaptAnalyticVolume,
  adaptDenseGridVolume,
  comparePinnedVolumeProbes,
  compareCurrentVolumeProbes,
  createPinnedVolumeProbe,
  formatQualifiedVolumeProbeText,
  isPinnedVolumeProbeStale,
  readVolumeProbe,
  sampleVolumeLineProfile,
  restorePinnedVolumeProbes,
  type VolumeRevisionTracker,
  volumeGridIndexToWorld,
  volumeProbesToCsv,
  volumeLineProfileToCsv,
  volumeWorldToGridIndex,
} from ".";

const direction: [number, number, number, number, number, number, number, number, number] = [
  0, -1, 0,
  1, 0, 0,
  0, 0, 1,
];

const orientedLinearDataset = (): VolumeDataset => {
  const grid: VolumeDataset["grid"] = {
    dims: [4, 3, 5],
    origin: [10, -2, 5],
    spacing: [2, 3, 4],
    direction,
    scalars: new Float32Array(4 * 3 * 5),
  };
  for (let k = 0; k < grid.dims[2]; k += 1) {
    for (let j = 0; j < grid.dims[1]; j += 1) {
      for (let i = 0; i < grid.dims[0]; i += 1) {
        const world = volumeGridIndexToWorld(grid, [i, j, k]);
        grid.scalars[i + grid.dims[0] * (j + grid.dims[1] * k)] = 2 * world[0] + 3 * world[1] + 4 * world[2];
      }
    }
  }
  return { kind: "volume", grid };
};

describe("Volume line profiles", () => {
  function fixture(missing = false) {
    const values = [0, 1, missing ? NaN : 3, 1, 0];
    const dataset: VolumeDataset = { kind: "volume", grid: {
      dims: [5, 3, 3], origin: [10, 20, 30], spacing: [-2, 1, 1], direction,
      scalars: Float64Array.from({ length: 45 }, (_, i) => values[i % 5]),
    } };
    const volume = adaptDenseGridVolume({ id: "profile", label: "Profile", sourceLabel: "fixture",
      dataset, grid: dataset.grid, tracker: new Map(), positionUnits: "mm", valueUnits: "K", coordinateSystem: "lab" });
    const pin = (id: string, index: number) => createPinnedVolumeProbe({ id, name: id, volume,
      reading: readVolumeProbe(dataset, volume, volumeGridIndexToWorld(dataset.grid, [index, 1, 1]), true) });
    return { grid: dataset.grid, volume, first: pin("start", 0), second: pin("end", 4) };
  }

  it("samples both endpoints and the interior over physical distance on a rotated signed grid", () => {
    const { grid, volume, first, second } = fixture();
    const { profile } = sampleVolumeLineProfile(grid, volume, first, second, 5);
    expect(profile?.distance).toBe(8);
    expect(profile?.samples.map(sample => sample.distance)).toEqual([0, 2, 4, 6, 8]);
    expect(profile?.samples.map(sample => sample.value)).toEqual([0, 1, 3, 1, 0]);
    expect(profile?.samples.map(sample => sample.world)).toEqual([20, 18, 16, 14, 12].map(y => [9, y, 31]));
    const csv = volumeLineProfileToCsv(profile!);
    expect(csv).toContain('"volumeRevision","sampledGridRevision","sampledGridFingerprint"');
    expect(csv).toContain('"3","4","9","16","31","3","finite","mm","K","lab","profile","1","1"');
    expect(csv).toContain('"start","end","trilinear"');
    expect(sampleVolumeLineProfile(grid, volume, second, first, 2).profile?.samples[0].world).toEqual([9, 12, 31]);
  });

  it("keeps missing samples as gaps and exports an empty value with missing status", () => {
    const { grid, volume, first, second } = fixture(true);
    const { profile } = sampleVolumeLineProfile(grid, volume, first, second, 5);
    expect(profile?.samples.map(sample => sample.value)).toEqual([0, 1, null, 1, 0]);
    expect(volumeLineProfileToCsv(profile!)).toContain('"3","4","9","16","31","","missing","mm","K"');
  });

  it("withholds stale, outside, coincident and out-of-budget profiles", () => {
    const { grid, volume, first, second } = fixture();
    expect(sampleVolumeLineProfile(grid, volume, { ...first, sampledGridRevision: first.sampledGridRevision + 1 }, second, 5))
      .toMatchObject({ profile: null, reason: expect.stringContaining("revisions") });
    expect(sampleVolumeLineProfile(grid, volume, { ...first, insideDomain: false }, second, 5))
      .toMatchObject({ profile: null, reason: expect.stringContaining("inside") });
    expect(sampleVolumeLineProfile(grid, volume, { ...first, continuousIndex: [-1, 1, 1] }, second, 5))
      .toMatchObject({ profile: null, reason: expect.stringContaining("inside") });
    expect(sampleVolumeLineProfile(grid, volume, first, { ...first, id: "coincident" }, 5))
      .toMatchObject({ profile: null, reason: expect.stringContaining("same world position") });
    for (const count of [1, 257, 2.5, NaN]) expect(sampleVolumeLineProfile(grid, volume, first, second, count).profile).toBeNull();
    expect(sampleVolumeLineProfile(grid, volume, first, second, 256).profile?.samples).toHaveLength(256);
  });
});

describe("Volume navigation and probes", () => {
  it("round-trips anisotropic, translated, directed grids", () => {
    const dataset = orientedLinearDataset();
    const index: [number, number, number] = [1.25, 0.5, 3.75];
    const world = volumeGridIndexToWorld(dataset.grid, index);
    expect(world).toEqual([8.5, 0.5, 20]);
    expect(volumeWorldToGridIndex(dataset.grid, world)).toEqual(index);
  });

  it("reports direction-aware numerical values and world gradients", () => {
    const dataset = orientedLinearDataset();
    const tracker: VolumeRevisionTracker = new Map();
    const volume = adaptDenseGridVolume({
      id: "oriented-linear",
      label: "Oriented linear field",
      sourceLabel: "fixture",
      dataset,
      grid: dataset.grid,
      tracker,
      direction,
    });
    const world = volumeGridIndexToWorld(dataset.grid, [2, 1, 2]);
    const reading = readVolumeProbe(dataset, volume, world, true);
    expect(reading.insideDomain).toBe(true);
    expect(reading.voxelIndex).toEqual([2, 1, 2]);
    expect(reading.components[0]).toBeCloseTo(2 * world[0] + 3 * world[1] + 4 * world[2], 5);
    expect(reading.gradientMethod).toBe("central-difference");
    expect(reading.gradient[0]).toBeCloseTo(2, 5);
    expect(reading.gradient[1]).toBeCloseTo(3, 5);
    expect(reading.gradient[2]).toBeCloseTo(4, 5);
  });

  it("reads a snapped voxel exactly and withholds an interpolated value that needs a missing neighbor", () => {
    const dataset: VolumeDataset = { kind: "volume", grid: { dims: [2, 2, 2], direction, origin: [10, -2, 5], spacing: [-2, 3, 4],
      scalars: Float64Array.of(0, 1, 10, 11, 100, 101, 110, NaN) } };
    const volume = adaptDenseGridVolume({ id: "missing-corner", label: "Missing corner", sourceLabel: "fixture",
      dataset, grid: dataset.grid, tracker: new Map() });
    const nearVoxel = volumeGridIndexToWorld(dataset.grid, [0.25, 1, 1]);
    const snapped = readVolumeProbe(dataset, volume, nearVoxel, true);
    expect(snapped.voxelIndex).toEqual([0, 1, 1]);
    expect(snapped.components).toEqual([110]);
    expect(readVolumeProbe(dataset, volume, nearVoxel, false).components[0]).toBeNaN();
    expect(readVolumeProbe(dataset, volume, volumeGridIndexToWorld(dataset.grid, [1, 1, 1]), true).components[0]).toBeNaN();
  });

  it("labels analytic gradients and preserves probe revision records", () => {
    const dataset: VolumeDataset = {
      kind: "volume",
      grid: {
        dims: [3, 3, 3],
        origin: [-1, -1, -1],
        spacing: [1, 1, 1],
        scalars: new Float32Array(27),
      },
    };
    for (let k = 0; k < 3; k += 1) for (let j = 0; j < 3; j += 1) for (let i = 0; i < 3; i += 1) {
      const x = i - 1;
      const y = j - 1;
      const z = k - 1;
      dataset.grid.scalars[i + 3 * (j + 3 * k)] = x * x + y * y + z * z - 1;
    }
    const volume = adaptAnalyticVolume({
      id: "sphere",
      label: "Sphere",
      presetId: "sphere",
      expression: "x*x+y*y+z*z-1",
      parameters: { R: 1 },
      dataset,
      grid: dataset.grid,
      tracker: new Map(),
    });
    const firstReading = readVolumeProbe(dataset, volume, [1, 0, 0], true);
    const secondReading = readVolumeProbe(dataset, volume, [0, 1, 0], true);
    expect(firstReading.gradientMethod).toBe("analytic");
    expect(firstReading.gradient).toEqual([2, 0, 0]);

    const first = createPinnedVolumeProbe({ id: "p1", name: "Right", reading: firstReading, volume, now: 10 });
    const second = createPinnedVolumeProbe({ id: "p2", name: "Top", reading: secondReading, volume, now: 20 });
    const restored = restorePinnedVolumeProbes(JSON.parse(JSON.stringify([first, second])));
    expect(restored).toEqual([first, second]);
    expect(comparePinnedVolumeProbes(first, second).worldDistance).toBeCloseTo(Math.SQRT2);
    expect(volumeProbesToCsv(restored, volume)).toContain('"gradientMethod"');
    expect(volumeProbesToCsv(restored, volume)).toContain('"analytic"');
    expect(compareCurrentVolumeProbes(first, second, volume)?.worldDistance).toBeCloseTo(Math.SQRT2);

    const changedGrid = { ...volume, identity: { ...volume.identity, sampledGridRevision: volume.identity.sampledGridRevision + 1 } };
    expect(isPinnedVolumeProbeStale(first, changedGrid)).toBe(true);
    expect(compareCurrentVolumeProbes(first, second, changedGrid)).toBeNull();
    const csv = volumeProbesToCsv([{ ...first, name: '=SUM(1,2)' }, second], changedGrid);
    expect(csv).toContain('"withheld: source changed"');
    expect(csv).toContain('"\'=SUM(1,2)"');
    expect(csv).not.toContain('"analytic"');
    expect(formatQualifiedVolumeProbeText(first, changedGrid)).toContain("status=withheld: source changed");
    expect(formatQualifiedVolumeProbeText(first, changedGrid)).not.toContain("gradientMagnitude=");
  });
});
