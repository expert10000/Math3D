import type { VolumeGrid } from "../datasets";
import type { Image2D, PolylineSet } from "../renderPrimitives";
import { marchingSquares } from "../../math/marchingSquares";
import { sampleVolumeGridAtIndex } from "./volumeSampling";
import {
  volumeDirectionColumns,
  volumeGridIndexToWorld,
  volumeLocalGradientToWorld,
  volumeWorldToGridIndex,
} from "../../volume/spatial";

export type SliceAxis = "x" | "y" | "z";

export type SlicePlane = {
  center: [number, number, number];
  normal: [number, number, number];
  u: [number, number, number];
  v: [number, number, number];
  width: number;
  height: number;
};

export type SliceInfo = {
  axis: SliceAxis;
  sliceIndex: number;
  width: number;
  height: number;
  plane: SlicePlane;
};

export type VolumeSliceStats = {
  min: number;
  max: number;
  mean: number;
  std: number;
  finiteCount: number;
  histogram: Uint32Array;
  histMin: number;
  histMax: number;
  p02: number;
  p98: number;
};

export type VolumeSliceData = {
  axis: SliceAxis;
  sliceIndex: number;
  width: number;
  height: number;
  values: Float32Array | Float64Array;
  stats: VolumeSliceStats;
  plane: SlicePlane;
};

export type VolumeSliceWindow = {
  low: number;
  high: number;
  mode: "auto" | "minmax";
};

export type VolumeSliceReport = VolumeSliceStats & {
  width: number;
  height: number;
  window: VolumeSliceWindow;
};

export type VolumeSliceHover = {
  world: [number, number, number];
  value: number;
  gradMag?: number | null;
};

type AxisMap = {
  axis: SliceAxis;
  axisIndex: number;
  widthIndex: number;
  heightIndex: number;
  widthAxis: [number, number, number];
  heightAxis: [number, number, number];
  normal: [number, number, number];
};

const axisMaps: Record<SliceAxis, AxisMap> = {
  x: {
    axis: "x",
    axisIndex: 0,
    widthIndex: 1,
    heightIndex: 2,
    widthAxis: [0, 1, 0],
    heightAxis: [0, 0, 1],
    normal: [1, 0, 0],
  },
  y: {
    axis: "y",
    axisIndex: 1,
    widthIndex: 0,
    heightIndex: 2,
    widthAxis: [1, 0, 0],
    heightAxis: [0, 0, 1],
    normal: [0, 1, 0],
  },
  z: {
    axis: "z",
    axisIndex: 2,
    widthIndex: 0,
    heightIndex: 1,
    widthAxis: [1, 0, 0],
    heightAxis: [0, 1, 0],
    normal: [0, 0, 1],
  },
};

const clampIndex = (value: number, max: number) => {
  if (!Number.isFinite(value)) return 0;
  return Math.min(max, Math.max(0, Math.round(value)));
};

const sliceSampleDirection = ([x, y, z]: [number, number, number], spacing: number): [number, number, number] =>
  spacing < 0 ? [-x, -y, -z] : [x, y, z];

export function getSliceInfo(grid: VolumeGrid, axis: SliceAxis, index: number): SliceInfo {
  const { dims } = grid;
  const spacing = grid.spacing ?? [1, 1, 1];
  const map = axisMaps[axis];
  const [nx, ny, nz] = dims;
  const axisDims = [nx, ny, nz];
  const sliceIndex = clampIndex(index, Math.max(0, axisDims[map.axisIndex] - 1));

  const width = axisDims[map.widthIndex];
  const height = axisDims[map.heightIndex];

  const widthSpacing = spacing[map.widthIndex];
  const heightSpacing = spacing[map.heightIndex];
  const widthWorld = Math.max(0, width - 1) * Math.abs(widthSpacing);
  const heightWorld = Math.max(0, height - 1) * Math.abs(heightSpacing);

  const centerIndex: [number, number, number] = [(nx - 1) * 0.5, (ny - 1) * 0.5, (nz - 1) * 0.5];
  centerIndex[map.axisIndex] = sliceIndex;
  const center = volumeGridIndexToWorld(grid, centerIndex);
  const columns = volumeDirectionColumns(grid);

  return {
    axis,
    sliceIndex,
    width,
    height,
    plane: {
      center,
      normal: columns[map.axisIndex],
      u: sliceSampleDirection(columns[map.widthIndex], widthSpacing),
      v: sliceSampleDirection(columns[map.heightIndex], heightSpacing),
      width: widthWorld,
      height: heightWorld,
    },
  };
}

const HIST_BINS = 128;

const clamp01 = (value: number) => Math.min(1, Math.max(0, value));

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

function percentileFromHist(hist: Uint32Array, min: number, max: number, pct: number): number {
  const total = hist.reduce((sum, v) => sum + v, 0);
  if (!total || !Number.isFinite(min) || !Number.isFinite(max) || max <= min) return min;
  const target = Math.max(0, Math.min(1, pct)) * total;
  let acc = 0;
  for (let i = 0; i < hist.length; i++) {
    acc += hist[i];
    if (acc >= target) {
      const t = hist.length > 1 ? i / (hist.length - 1) : 0;
      return lerp(min, max, t);
    }
  }
  return max;
}

export function sliceVolumeData(grid: VolumeGrid, axis: SliceAxis, index: number): VolumeSliceData {
  const { dims, scalars } = grid;
  const [nx, ny, nz] = dims;
  const info = getSliceInfo(grid, axis, index);
  const { width, height, sliceIndex, plane } = info;
  const sliceCount = Math.max(0, width * height);
  const values = scalars instanceof Float64Array ? new Float64Array(sliceCount) : new Float32Array(sliceCount);

  let min = Infinity;
  let max = -Infinity;
  let sum = 0;
  let sum2 = 0;
  let finiteCount = 0;

  if (sliceCount > 0 && scalars.length >= nx * ny * nz) {
    for (let h = 0; h < height; h++) {
      for (let w = 0; w < width; w++) {
        let x = sliceIndex;
        let y = w;
        let z = h;
        if (axis === "y") {
          x = w;
          y = sliceIndex;
          z = h;
        } else if (axis === "z") {
          x = w;
          y = h;
          z = sliceIndex;
        }
        const idx = x + nx * (y + ny * z);
        const val = scalars[idx] ?? 0;
        const offset = h * width + w;
        values[offset] = val;
        if (Number.isFinite(val)) {
          if (val < min) min = val;
          if (val > max) max = val;
          sum += val;
          sum2 += val * val;
          finiteCount += 1;
        }
      }
    }
  }

  if (!finiteCount) {
    min = 0;
    max = 0;
  }

  const mean = finiteCount ? sum / finiteCount : 0;
  const variance = finiteCount ? Math.max(0, sum2 / finiteCount - mean * mean) : 0;
  const std = variance > 0 ? Math.sqrt(variance) : 0;

  const hist = new Uint32Array(HIST_BINS);
  if (finiteCount && max > min) {
    const inv = 1 / (max - min);
    for (let i = 0; i < values.length; i++) {
      const val = values[i];
      if (!Number.isFinite(val)) continue;
      const t = clamp01((val - min) * inv);
      const bin = Math.max(0, Math.min(HIST_BINS - 1, Math.floor(t * (HIST_BINS - 1))));
      hist[bin] += 1;
    }
  }

  const p02 = percentileFromHist(hist, min, max, 0.02);
  const p98 = percentileFromHist(hist, min, max, 0.98);

  return {
    axis,
    sliceIndex,
    width,
    height,
    values,
    stats: {
      min,
      max,
      mean,
      std,
      finiteCount,
      histogram: hist,
      histMin: min,
      histMax: max,
      p02,
      p98,
    },
    plane,
  };
}

export function buildSliceImage(data: VolumeSliceData, window?: { low: number; high: number }): Image2D {
  const { width, height, values, plane } = data;
  const sliceCount = Math.max(0, width * height);
  const out = new Uint8Array(sliceCount * 4);
  const low = window?.low ?? data.stats.min;
  const high = window?.high ?? data.stats.max;
  const range = high - low;
  const inv = range > 1e-8 ? 1 / range : 0;

  for (let i = 0; i < sliceCount; i++) {
    const val = values[i];
    const t = Number.isFinite(val) && inv ? clamp01((val - low) * inv) : 0;
    const g = Math.round(t * 255);
    const offset = i * 4;
    out[offset] = g;
    out[offset + 1] = g;
    out[offset + 2] = g;
    out[offset + 3] = 255;
  }

  return {
    width,
    height,
    format: "rgba8",
    data: out,
    worldPlane: plane,
  };
}

export function sliceVolumeCpu(
  grid: VolumeGrid,
  axis: SliceAxis,
  index: number,
  window?: { low: number; high: number }
): Image2D {
  const data = sliceVolumeData(grid, axis, index);
  return buildSliceImage(data, window);
}

export function sliceVolume(grid: VolumeGrid, axis: SliceAxis, index: number): Image2D {
  return sliceVolumeCpu(grid, axis, index);
}

export function volumeSliceContours(data: VolumeSliceData, isoValues: number[]): PolylineSet {
  if (!isoValues.length) return [];
  const { width, height, values, plane } = data;
  if (width < 2 || height < 2) return [];

  const xMin = -plane.width * 0.5;
  const xMax = plane.width * 0.5;
  const yMin = -plane.height * 0.5;
  const yMax = plane.height * 0.5;

  const u = plane.u;
  const v = plane.v;
  const c = plane.center;

  const polylines: PolylineSet = [];

  for (const iso of isoValues) {
    const lines = marchingSquares({
      nx: width,
      ny: height,
      xMin,
      xMax,
      yMin,
      yMax,
      level: iso,
      sample: (i, j) => values[j * width + i] ?? 0,
    });

    for (const line of lines) {
      if (line.length < 2) continue;
      const outLine = line.map((pt) => ({
        x: c[0] + u[0] * pt.x + v[0] * pt.y,
        y: c[1] + u[1] * pt.x + v[1] * pt.y,
        z: c[2] + u[2] * pt.x + v[2] * pt.y,
      }));
      if (outLine.length >= 2) polylines.push(outLine);
    }
  }

  return polylines;
}

function gridIndex(grid: VolumeGrid, ix: number, iy: number, iz: number): number {
  const [nx, ny, nz] = grid.dims;
  const x = Math.max(0, Math.min(nx - 1, ix));
  const y = Math.max(0, Math.min(ny - 1, iy));
  const z = Math.max(0, Math.min(nz - 1, iz));
  return x + nx * (y + ny * z);
}

export function worldToGridIndex(
  grid: VolumeGrid,
  world: [number, number, number]
): [number, number, number] {
  return volumeWorldToGridIndex(grid, world);
}

export function gridIndexToWorld(
  grid: VolumeGrid,
  index: [number, number, number]
): [number, number, number] {
  return volumeGridIndexToWorld(grid, index);
}

export function sampleGridTrilinear(grid: VolumeGrid, world: [number, number, number]): number {
  return sampleVolumeGridAtIndex(grid, worldToGridIndex(grid, world), "linear", "clamp");
}

export type SampledVolumeGradient =
  | { gradient: [number, number, number]; gradientStatus: "available" }
  | { gradient: null; gradientStatus: "missing-neighbor" | "non-finite" };

export function sampleVolumeGradientAt(grid: VolumeGrid, world: [number, number, number]): SampledVolumeGradient {
  const spacing = grid.spacing ?? [1, 1, 1];
  const index = worldToGridIndex(grid, world);
  if (!index.every(Number.isFinite) || !spacing.every(value => Number.isFinite(value) && value !== 0)) {
    return { gradient: null, gradientStatus: "non-finite" };
  }
  const coord: [number, number, number] = [
    clampIndex(index[0], grid.dims[0] - 1),
    clampIndex(index[1], grid.dims[1] - 1),
    clampIndex(index[2], grid.dims[2] - 1),
  ];
  const localGradient: [number, number, number] = [0, 0, 0];
  for (const axis of [0, 1, 2] as const) {
    const max = grid.dims[axis] - 1;
    if (max <= 0) continue;
    const lower: [number, number, number] = [...coord];
    const upper: [number, number, number] = [...coord];
    lower[axis] = Math.max(0, coord[axis] - 1);
    upper[axis] = Math.min(max, coord[axis] + 1);
    const lowerValue = grid.scalars[gridIndex(grid, ...lower)];
    const upperValue = grid.scalars[gridIndex(grid, ...upper)];
    if (!Number.isFinite(lowerValue) || !Number.isFinite(upperValue)) {
      return { gradient: null, gradientStatus: "missing-neighbor" };
    }
    const physicalDelta = (upper[axis] - lower[axis]) * spacing[axis];
    localGradient[axis] = Number.isFinite(physicalDelta) ? (upperValue - lowerValue) / physicalDelta : Number.NaN;
  }
  const gradient = volumeLocalGradientToWorld(grid, localGradient);
  return gradient.every(Number.isFinite) ? { gradient, gradientStatus: "available" }
    : { gradient: null, gradientStatus: "non-finite" };
}

export function gradientVectorAt(grid: VolumeGrid, world: [number, number, number]): [number, number, number] {
  // Isosurface normal construction uses a zero vector to request its geometric fallback.
  return sampleVolumeGradientAt(grid, world).gradient ?? [0, 0, 0];
}

export function gradientMagnitudeAt(grid: VolumeGrid, world: [number, number, number]): number | null {
  const { gradient } = sampleVolumeGradientAt(grid, world);
  const magnitude = gradient ? Math.hypot(...gradient) : Number.NaN;
  return Number.isFinite(magnitude) ? magnitude : null;
}
