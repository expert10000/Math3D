import { describe, expect, it } from "vitest";

import type { VolumeDataset } from "../scene/datasets";
import {
  adaptAnalyticVolume,
  adaptDenseGridVolume,
  captureVolumeProjectProbes,
  comparePinnedVolumeProbes,
  compareCurrentVolumeProbes,
  createPinnedVolumeProbe,
  formatQualifiedVolumeProbeText,
  isPinnedVolumeProbeStale,
  readVolumeProbe,
  sampleVolumeLineProfile,
  restorePinnedVolumeProbes,
  restoreVolumeProjectProbes,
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
  function fixture(values = [0, 1, 3, 1, 0], lineOnly = false) {
    const dataset: VolumeDataset = { kind: "volume", grid: {
      dims: [5, 3, 3], origin: [10, 20, 30], spacing: [-2, 1, 1], direction,
      scalars: Float64Array.from({ length: 45 }, (_, i) =>
        !lineOnly || (i >= 20 && i < 25) ? values[i % 5] : NaN),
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
    const { grid, volume, first, second } = fixture([0, 1, NaN, 1, 0]);
    const { profile } = sampleVolumeLineProfile(grid, volume, first, second, 5);
    expect(profile?.samples.map(sample => sample.value)).toEqual([0, 1, null, 1, 0]);
    expect(profile?.integral).toMatchObject({ coveredDistance: 4, missingDistance: 4, status: "missing", value: null });
    const csv = volumeLineProfileToCsv(profile!);
    expect(csv).toContain('"3","4","9","16","31","","missing","mm","K"');
    expect(csv).toContain('"trilinear","","K·mm","4","4","missing","trilinear-cell-gauss-legendre-2"');
    const sparse = sampleVolumeLineProfile(grid, volume, first, second, 2).profile;
    expect(sparse?.samples.map(sample => sample.value)).toEqual([0, 0]);
    expect(sparse?.integral).toEqual(profile?.integral);
  });

  it("integrates the rotated line independently of plot resolution and orientation", () => {
    // This line lies on lattice planes. Missing samples off the line have zero weight.
    const { grid, volume, first, second } = fixture(undefined, true);
    const sparse = sampleVolumeLineProfile(grid, volume, first, second, 2).profile;
    const dense = sampleVolumeLineProfile(grid, volume, first, second, 5).profile;
    const reversed = sampleVolumeLineProfile(grid, volume, second, first, 5).profile;
    expect(sparse?.samples.map(sample => sample.value)).toEqual([0, 0]);
    expect(sparse?.integral).toMatchObject({ coveredDistance: 8, missingDistance: 0, status: "complete" });
    expect(sparse?.integral.value).toBeCloseTo(10, 12);
    expect(dense?.integral).toEqual(sparse?.integral);
    expect(reversed?.integral).toEqual(sparse?.integral);
    expect(volumeLineProfileToCsv(dense!).split("\n")[0]).toContain('"lineIntegral","lineIntegralUnits","coveredDistance","missingDistance","integralStatus","integrationMethod"');
  });

  it("integrates a fractional diagonal cubic across simultaneous cell crossings", () => {
    const dataset: VolumeDataset = { kind: "volume", grid: {
      dims: [3, 3, 3], spacing: [1, -2, 2], direction,
      scalars: Float64Array.from({ length: 27 }, (_, i) => (i % 3) * (Math.floor(i / 3) % 3) * Math.floor(i / 9)),
    } };
    const { grid } = dataset;
    const volume = adaptDenseGridVolume({ id: "cubic-profile", label: "Cubic profile", sourceLabel: "fixture",
      dataset, grid, tracker: new Map(), positionUnits: "mm", valueUnits: "K" });
    const pin = (id: string, index: number) => createPinnedVolumeProbe({ id, name: id, volume,
      reading: readVolumeProbe(dataset, volume, volumeGridIndexToWorld(grid, [index, index, index]), false) });
    const { profile } = sampleVolumeLineProfile(grid, volume, pin("start", 0.25), pin("end", 1.75), 2);
    expect(profile?.integral.coveredDistance).toBeCloseTo(4.5, 12);
    // Along x = y = z the sample is x³ and arclength is 3 dx.
    expect(profile?.integral.value).toBeCloseTo(3 * (1.75 ** 4 - 0.25 ** 4) / 4, 12);
  });

  it("distinguishes nonrepresentable totals from missing coverage", () => {
    const { grid, volume, first, second } = fixture(Array(5).fill(1e308));
    const { profile } = sampleVolumeLineProfile(grid, volume, first, second, 2);
    expect(profile?.integral).toMatchObject({ coveredDistance: 8, missingDistance: 0, status: "unrepresentable", value: null });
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
    expect(reading.gradient).toEqual([2, 3, 4]);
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
    expect(snapped).toMatchObject({ gradient: null, gradientMagnitude: null, gradientStatus: "missing-neighbor" });
    expect(readVolumeProbe(dataset, volume, nearVoxel, false).components[0]).toBeNaN();
    expect(readVolumeProbe(dataset, volume, volumeGridIndexToWorld(dataset.grid, [1, 1, 1]), true).components[0]).toBeNaN();
  });

  it("preserves scalar evidence through comparison, restore and CSV when a gradient is unavailable", () => {
    const grid: VolumeDataset["grid"] = { dims: [5, 3, 3], origin: [10, 20, 30], spacing: [-2, 1, 1], direction,
      scalars: new Float64Array(45) };
    for (let offset = 0; offset < grid.scalars.length; offset++) {
      const [x, y, z] = volumeGridIndexToWorld(grid, [offset % 5, Math.floor(offset / 5) % 3, Math.floor(offset / 15)]);
      grid.scalars[offset] = 2 * x + 3 * y + 4 * z;
    }
    const dataset: VolumeDataset = { kind: "volume", grid };
    const volume = adaptDenseGridVolume({ id: "gradient-fixture", label: "Gradient", sourceLabel: "fixture",
      dataset, grid, tracker: new Map(), positionUnits: "mm", valueUnits: "K" });
    const read = (i: number) => readVolumeProbe(dataset, volume, volumeGridIndexToWorld(grid, [i, 1, 1]), true);
    const intact = read(2);
    expect(intact).toMatchObject({ components: [190], gradient: [2, 3, 4], gradientStatus: "available" });
    expect(intact.gradientMagnitude).toBeCloseTo(Math.sqrt(29), 12);

    grid.scalars[23] = NaN;
    const reading = read(2);
    expect(reading).toMatchObject({ components: [190], gradient: null, gradientMagnitude: null, gradientStatus: "missing-neighbor" });
    const pin = (id: string, value: typeof reading) => createPinnedVolumeProbe({ id, name: id, volume, reading: value, now: 0 });
    const missing = pin("missing", reading);
    const finite = pin("finite", read(0));
    const restored = restorePinnedVolumeProbes(JSON.parse(JSON.stringify([missing, finite])));
    expect(restored).toEqual([missing, finite]);
    expect(compareCurrentVolumeProbes(restored[0], restored[1], volume))
      .toMatchObject({ worldDistance: 4, valueDelta: 12, gradientMagnitudeDelta: null });
    expect(volumeProbesToCsv(restored, volume)).toContain('"190","","","","","central-difference","true","1970-01-01T00:00:00.000Z","missing-neighbor"');
    expect(formatQualifiedVolumeProbeText(restored[0], volume)).toContain("gradientStatus=missing-neighbor");
    const snapshot = captureVolumeProjectProbes([missing, finite, { ...missing, sampledGridRevision: 7 }], volume);
    const projectVolume = { ...volume, identity: { ...volume.identity, volumeId: "native-volume", volumeRevision: 3 } };
    const projectProbes = restoreVolumeProjectProbes(JSON.parse(JSON.stringify(snapshot)), projectVolume);
    expect(projectProbes).toMatchObject([
      { volumeId: "native-volume", volumeRevision: 3, components: [190], gradientStatus: "missing-neighbor" },
      { volumeId: "native-volume", volumeRevision: 3, components: [202], gradientStatus: "available" },
    ]);
    expect(restoreVolumeProjectProbes({ ...snapshot, sampledGridFingerprint: "different-grid" }, projectVolume)).toEqual([]);

    grid.scalars.fill(190);
    const constant = pin("constant", read(2));
    expect(constant).toMatchObject({ gradient: [0, 0, 0], gradientMagnitude: 0, gradientStatus: "available" });
    const { gradientStatus: _status, ...legacyZero } = constant;
    expect(restorePinnedVolumeProbes([legacyZero, constant])).toMatchObject([
      { components: [190], gradient: null, gradientMagnitude: null, gradientStatus: "legacy-unverified" },
      constant,
    ]);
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
