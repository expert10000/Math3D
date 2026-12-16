import type { VolumeDataset } from "../scene/datasets";
import { sampleVolumeGradientAt, type SampledVolumeGradient } from "../scene/volume/sliceVolume";
import { sampleVolumeGridAtIndex } from "../scene/volume/volumeSampling";
import type { VolumeObject } from "./contracts";
import {
  clampVolumeIndex,
  nearestVolumeVoxel,
  volumeGridIndexToWorld,
  volumeIndexInside,
  volumeWorldToGridIndex,
  type VolumePoint3,
} from "./spatial";

export type VolumeOrientationConvention = "scientific" | "radiological";
export type VolumeProbeGradientMethod = "analytic" | "central-difference";
export type VolumeProbeGradientStatus = SampledVolumeGradient["gradientStatus"] | "legacy-unverified";

export const volumeProbeGradientLabel: Record<VolumeProbeGradientStatus, string> = {
  available: "Available",
  "missing-neighbor": "Unavailable (missing neighbor)",
  "non-finite": "Unavailable (non-finite gradient or grid transform)",
  "legacy-unverified": "Unavailable (re-pin to verify)",
};

export type VolumeProbeReading = {
  continuousIndex: VolumePoint3;
  voxelIndex: VolumePoint3;
  world: VolumePoint3;
  components: number[];
  gradient: VolumePoint3 | null;
  gradientMagnitude: number | null;
  gradientMethod: VolumeProbeGradientMethod;
  gradientStatus: VolumeProbeGradientStatus;
  insideDomain: boolean;
};

export type PinnedVolumeProbe = VolumeProbeReading & {
  id: string;
  name: string;
  volumeId: string;
  volumeRevision: number;
  sampledGridRevision: number;
  pinnedAt: number;
};

export type VolumeProbeComparison = {
  first: PinnedVolumeProbe;
  second: PinnedVolumeProbe;
  worldDistance: number;
  valueDelta: number;
  gradientMagnitudeDelta: number | null;
};

const signPowDerivative = (value: number, power: number): number => {
  if (value === 0) return 0;
  return power * Math.sign(value) * Math.pow(Math.abs(value), power - 1);
};

export const analyticVolumeGradientAt = (volume: VolumeObject, world: VolumePoint3): VolumePoint3 | null => {
  if (volume.source.kind !== "analytic-preset") return null;
  const [x, y, z] = world;
  const p = volume.source.parameters;
  switch (volume.source.presetId) {
    case "sphere":
      return [2 * x, 2 * y, 2 * z];
    case "ellipsoid": {
      const a = p.a ?? 1.3;
      const b = p.b ?? 1;
      const c = p.c ?? 0.75;
      return [2 * x / (a * a), 2 * y / (b * b), 2 * z / (c * c)];
    }
    case "torus": {
      const q = x * x + y * y - (p.R ?? 1);
      return [4 * x * q, 4 * y * q, 2 * z];
    }
    case "cylinder": {
      const radiusBranch = x * x + y * y - Math.pow(p.R ?? 0.9, 2);
      const capBranch = Math.abs(z) - (p.h ?? 1.1);
      return radiusBranch >= capBranch ? [2 * x, 2 * y, 0] : [0, 0, Math.sign(z)];
    }
    case "superquadric": {
      const power = p.p ?? 3.2;
      return [signPowDerivative(x, power), signPowDerivative(y, power), signPowDerivative(z, power)];
    }
    case "gyroid": {
      const k = p.k ?? 1;
      return [
        k * Math.cos(k * x) * Math.cos(k * y) - k * Math.sin(k * z) * Math.sin(k * x),
        -k * Math.sin(k * x) * Math.sin(k * y) + k * Math.cos(k * y) * Math.cos(k * z),
        -k * Math.sin(k * y) * Math.sin(k * z) + k * Math.cos(k * z) * Math.cos(k * x),
      ];
    }
    case "metaballs": {
      const falloff = p.k ?? 4.2;
      const balls = [
        { x: -0.6, y: 0, z: 0, w: 1 },
        { x: 0.6, y: 0, z: 0, w: 1 },
        { x: 0, y: 0.7, z: 0.4, w: 0.85 },
      ];
      const gradient: VolumePoint3 = [0, 0, 0];
      for (const ball of balls) {
        const dx = x - ball.x;
        const dy = y - ball.y;
        const dz = z - ball.z;
        const factor = -2 * falloff * ball.w * Math.exp(-falloff * (dx * dx + dy * dy + dz * dz));
        gradient[0] += factor * dx;
        gradient[1] += factor * dy;
        gradient[2] += factor * dz;
      }
      return gradient;
    }
    default:
      return null;
  }
};

export const readVolumeProbe = (
  dataset: VolumeDataset,
  volume: VolumeObject,
  world: VolumePoint3,
  snapToVoxelCenter: boolean
): VolumeProbeReading => {
  const grid = dataset.grid;
  const rawIndex = volumeWorldToGridIndex(grid, world);
  const insideDomain = volumeIndexInside(grid.dims, rawIndex);
  const clamped = clampVolumeIndex(grid.dims, rawIndex);
  const sampleIndex = snapToVoxelCenter ? nearestVolumeVoxel(grid.dims, clamped) : clamped;
  const sampleWorld = volumeGridIndexToWorld(grid, sampleIndex);
  const exactGradient = analyticVolumeGradientAt(volume, sampleWorld);
  const { gradient, gradientStatus } = exactGradient ? { gradient: exactGradient, gradientStatus: "available" as const }
    : sampleVolumeGradientAt(grid, sampleWorld);
  const magnitude = gradient ? Math.hypot(...gradient) : null;
  const representable = magnitude === null || Number.isFinite(magnitude);
  return {
    continuousIndex: sampleIndex,
    voxelIndex: nearestVolumeVoxel(grid.dims, sampleIndex),
    world: sampleWorld,
    components: [sampleVolumeGridAtIndex(grid, sampleIndex, "linear", "clamp")],
    gradient: representable ? gradient : null,
    gradientMagnitude: representable ? magnitude : null,
    gradientMethod: exactGradient ? "analytic" : "central-difference",
    gradientStatus: representable ? gradientStatus : "non-finite",
    insideDomain,
  };
};

export const createPinnedVolumeProbe = (args: {
  id: string;
  name: string;
  reading: VolumeProbeReading;
  volume: VolumeObject;
  now?: number;
}): PinnedVolumeProbe => {
  const reading = args.reading;
  return {
    continuousIndex: [...reading.continuousIndex] as VolumePoint3,
    voxelIndex: [...reading.voxelIndex] as VolumePoint3,
    world: [...reading.world] as VolumePoint3,
    components: [...reading.components],
    gradient: reading.gradient ? [...reading.gradient] : null,
    gradientMagnitude: reading.gradientMagnitude,
    gradientMethod: reading.gradientMethod,
    gradientStatus: reading.gradientStatus,
    insideDomain: reading.insideDomain,
    id: args.id,
    name: args.name.trim() || "Probe",
    volumeId: args.volume.identity.volumeId,
    volumeRevision: args.volume.identity.volumeRevision,
    sampledGridRevision: args.volume.identity.sampledGridRevision,
    pinnedAt: args.now ?? Date.now(),
  };
};

export const isPinnedVolumeProbeStale = (probe: PinnedVolumeProbe, volume: VolumeObject): boolean =>
  probe.volumeId !== volume.identity.volumeId ||
  probe.volumeRevision !== volume.identity.volumeRevision ||
  probe.sampledGridRevision !== volume.identity.sampledGridRevision;

export const compareCurrentVolumeProbes = (
  first: PinnedVolumeProbe,
  second: PinnedVolumeProbe,
  volume: VolumeObject,
): VolumeProbeComparison | null =>
  isPinnedVolumeProbeStale(first, volume) || isPinnedVolumeProbeStale(second, volume)
    ? null
    : comparePinnedVolumeProbes(first, second);

export const comparePinnedVolumeProbes = (
  first: PinnedVolumeProbe,
  second: PinnedVolumeProbe
): VolumeProbeComparison => ({
  first,
  second,
  worldDistance: Math.hypot(
    second.world[0] - first.world[0],
    second.world[1] - first.world[1],
    second.world[2] - first.world[2]
  ),
  valueDelta: (second.components[0] ?? Number.NaN) - (first.components[0] ?? Number.NaN),
  gradientMagnitudeDelta: first.gradientMagnitude === null || second.gradientMagnitude === null
    ? null : second.gradientMagnitude - first.gradientMagnitude,
});

export const VOLUME_LINE_PROFILE_MIN_SAMPLES = 2;
export const VOLUME_LINE_PROFILE_MAX_SAMPLES = 256;

type VolumeLineIntegral = {
  value: number | null;
  coveredDistance: number;
  missingDistance: number;
  status: "complete" | "missing" | "unrepresentable";
  method: "trilinear-cell-gauss-legendre-2";
};

export type VolumeLineProfile = {
  first: PinnedVolumeProbe;
  second: PinnedVolumeProbe;
  sourceFingerprint: string;
  coordinateSystem: string;
  positionUnits: string;
  valueUnits: string;
  distance: number;
  integral: VolumeLineIntegral;
  samples: { distance: number; world: VolumePoint3; value: number | null }[];
};

function integrateVolumeProfile(grid: VolumeDataset["grid"], first: VolumePoint3, second: VolumePoint3, distance: number): VolumeLineIntegral {
  // Traverse in the same order if the user swaps the two pins.
  const firstDifference = first.findIndex((value, axis) => value !== second[axis]);
  const [start, end] = first[firstDifference] < second[firstDifference] ? [first, second] : [second, first];
  const delta = end.map((value, axis) => value - start[axis]);
  const step = delta.map(Math.sign);
  const plane = start.map((value, axis) => step[axis] > 0 ? Math.floor(value) + 1 : Math.ceil(value) - 1);
  const nextCrossing = (axis: number) => step[axis] === 0 ? Infinity : (plane[axis] - start[axis]) / delta[axis];
  const crossings = step.map((_, axis) => nextCrossing(axis));
  const sample = (fraction: number) => sampleVolumeGridAtIndex(grid,
    start.map((value, axis) => value + delta[axis] * fraction) as VolumePoint3, "linear", "clamp");

  let from = 0, covered = 0, missing = 0, scale = 0, weightedMean = 0;
  while (from < 1) {
    const to = Math.min(1, ...crossings);
    const span = to - from;
    // Inside one cell the restriction of the trilinear field is at most cubic.
    // Two interior Gauss–Legendre samples integrate that cubic exactly in real arithmetic.
    const midpoint = from + span / 2;
    const offset = span / (2 * Math.sqrt(3));
    const lower = sample(midpoint - offset), upper = sample(midpoint + offset);
    if (Number.isFinite(lower) && Number.isFinite(upper)) {
      covered += span;
      const sum = lower + upper;
      const mean = Number.isFinite(sum) ? sum / 2 : lower / 2 + upper / 2;
      const magnitude = Math.abs(mean);
      if (magnitude > scale) {
        weightedMean *= scale / magnitude;
        scale = magnitude;
      }
      if (scale > 0) weightedMean += (mean / scale) * span;
    } else {
      missing += span;
    }
    for (let axis = 0; axis < crossings.length; axis++) {
      if (crossings[axis] !== to) continue;
      plane[axis] += step[axis];
      crossings[axis] = nextCrossing(axis);
    }
    from = to;
  }
  const scaleDistance = scale * distance;
  const value = Number.isFinite(scaleDistance) && scaleDistance > 0
    ? weightedMean * scaleDistance : (weightedMean * scale) * distance;
  return {
    value: missing === 0 && Number.isFinite(value) ? value : null,
    coveredDistance: missing === 0 ? distance : Math.min(1, covered) * distance,
    missingDistance: Math.min(1, missing) * distance,
    status: missing > 0 ? "missing" : Number.isFinite(value) ? "complete" : "unrepresentable",
    method: "trilinear-cell-gauss-legendre-2",
  };
}

export function sampleVolumeLineProfile(
  grid: VolumeDataset["grid"], volume: VolumeObject, first: PinnedVolumeProbe, second: PinnedVolumeProbe, count: number,
): { profile: VolumeLineProfile; reason: null } | { profile: null; reason: string } {
  if (volume.state !== "current" || isPinnedVolumeProbeStale(first, volume) || isPinnedVolumeProbeStale(second, volume)) {
    return { profile: null, reason: "Both probes must match the current Volume and sampled grid revisions." };
  }
  if (![first, second].every(probe => probe.insideDomain && volumeIndexInside(grid.dims, probe.continuousIndex, 0))) {
    return { profile: null, reason: "Both probes must lie inside the sampled grid." };
  }
  if (!Number.isInteger(count) || count < VOLUME_LINE_PROFILE_MIN_SAMPLES || count > VOLUME_LINE_PROFILE_MAX_SAMPLES) {
    return { profile: null, reason: "Choose an integer sample count from 2 to 256." };
  }
  const start = first.continuousIndex, end = second.continuousIndex;
  const startWorld = volumeGridIndexToWorld(grid, start), endWorld = volumeGridIndexToWorld(grid, end);
  const distance = Math.hypot(endWorld[0] - startWorld[0], endWorld[1] - startWorld[1], endWorld[2] - startWorld[2]);
  if (distance === 0) return { profile: null, reason: "The probes share the same world position." };
  if (!Number.isFinite(distance)) return { profile: null, reason: "The profile distance exceeds the finite coordinate range." };

  const samples: VolumeLineProfile["samples"] = [];
  for (let i = 0; i < count; i++) {
    const fraction = i / (count - 1);
    // Affine grids preserve straight segments. Use the pinned indices directly to keep exact lattice samples.
    const index = i === 0 ? start : i === count - 1 ? end
      : clampVolumeIndex(grid.dims, start.map((value, axis) => value + (end[axis] - value) * fraction) as VolumePoint3);
    const world = volumeGridIndexToWorld(grid, index);
    if (!world.every(Number.isFinite)) return { profile: null, reason: "The profile exceeds the finite coordinate range." };
    const value = sampleVolumeGridAtIndex(grid, index, "linear", "clamp");
    samples.push({ distance: distance * fraction, world, value: Number.isFinite(value) ? value : null });
  }
  const { coordinateSystem, positionUnits, valueUnits } = volume.spatial;
  const integral = integrateVolumeProfile(grid, start, end, distance);
  return { profile: { first, second, sourceFingerprint: volume.provenance.sampledGridFingerprint,
    coordinateSystem, positionUnits, valueUnits, distance, integral, samples }, reason: null };
}

export const formatVolumeProbeText = (probe: VolumeProbeReading | PinnedVolumeProbe): string =>
  [
    "name" in probe ? probe.name : "Current Volume probe",
    `index=(${probe.continuousIndex.map((value) => Number(value.toFixed(4))).join(", ")})`,
    `voxel=(${probe.voxelIndex.join(", ")})`,
    `world=(${probe.world.map((value) => Number(value.toFixed(6))).join(", ")})`,
    `components=(${probe.components.map((value) => Number(value.toFixed(6))).join(", ")})`,
    ...(probe.gradient && probe.gradientMagnitude !== null ? [
      `gradient=(${probe.gradient.map((value) => Number(value.toFixed(6))).join(", ")})`,
      `gradientMagnitude=${Number(probe.gradientMagnitude.toFixed(6))}`,
    ] : []),
    `gradientMethod=${probe.gradientMethod}`,
    `gradientStatus=${probe.gradientStatus}`,
    `insideDomain=${probe.insideDomain}`,
  ].join("\n");

export const formatQualifiedVolumeProbeText = (probe: PinnedVolumeProbe, volume: VolumeObject): string =>
  isPinnedVolumeProbeStale(probe, volume)
    ? [probe.name, "status=withheld: source changed", `volumeId=${probe.volumeId}`,
      `volumeRevision=${probe.volumeRevision}`, `gridRevision=${probe.sampledGridRevision}`,
      `world=(${probe.world.join(", ")})`].join("\n")
    : formatVolumeProbeText(probe);

const csvCell = (value: unknown): string => {
  const text = String(value);
  const safe = /^[\s\u0000-\u001f]*[=+@-]/u.test(text) && typeof value === "string" ? `'${text}` : text;
  return `"${safe.replaceAll('"', '""')}"`;
};

export function volumeLineProfileToCsv(profile: VolumeLineProfile): string {
  const { first, second, samples, integral } = profile;
  const header = ["sample", "distance", "worldX", "worldY", "worldZ", "value", "status", "positionUnits", "valueUnits",
    "coordinateSystem", "volumeId", "volumeRevision", "sampledGridRevision", "sampledGridFingerprint", "startProbeId", "endProbeId", "interpolation",
    "lineIntegral", "lineIntegralUnits", "coveredDistance", "missingDistance", "integralStatus", "integrationMethod"];
  const rows = samples.map(({ distance, world, value }, i) => [
    i + 1, distance, ...world, value ?? "", value === null ? "missing" : "finite", profile.positionUnits, profile.valueUnits,
    profile.coordinateSystem, first.volumeId, first.volumeRevision, first.sampledGridRevision, profile.sourceFingerprint,
    first.id, second.id, "trilinear",
    integral.value ?? "", `${profile.valueUnits}·${profile.positionUnits}`, integral.coveredDistance, integral.missingDistance, integral.status, integral.method,
  ]);
  return [header, ...rows].map(row => row.map(csvCell).join(",")).join("\n") + "\n";
}

export const volumeProbesToCsv = (probes: readonly PinnedVolumeProbe[], volume: VolumeObject): string => {
  const header = [
    "id", "name", "status", "volumeId", "volumeRevision", "gridRevision", "i", "j", "k", "x", "y", "z",
    "value", "gradientX", "gradientY", "gradientZ", "gradientMagnitude", "gradientMethod", "insideDomain", "pinnedAt",
    "gradientStatus",
  ];
  const rows = probes.map((probe) => {
    const stale = isPinnedVolumeProbeStale(probe, volume);
    return [
      probe.id, probe.name, stale ? "withheld: source changed" : "current", probe.volumeId, probe.volumeRevision, probe.sampledGridRevision,
      ...probe.continuousIndex, ...probe.world, stale ? "" : probe.components[0] ?? "",
      ...(!stale && probe.gradient ? probe.gradient : ["", "", ""]), stale ? "" : probe.gradientMagnitude ?? "",
      stale ? "" : probe.gradientMethod, stale ? "" : probe.insideDomain, new Date(probe.pinnedAt).toISOString(),
      stale ? "" : probe.gradientStatus,
    ];
  });
  return [header, ...rows].map((row) => row.map(csvCell).join(",")).join("\n");
};

export const restorePinnedVolumeProbes = (value: unknown): PinnedVolumeProbe[] => {
  if (!Array.isArray(value)) return [];
  type StoredProbe = Omit<PinnedVolumeProbe, "gradientStatus"> & { gradientStatus?: VolumeProbeGradientStatus };
  return value.filter((entry): entry is StoredProbe => {
    if (!entry || typeof entry !== "object") return false;
    const probe = entry as Partial<StoredProbe>;
    const validGradient = (probe.gradientStatus === undefined || probe.gradientStatus === "available")
      ? Array.isArray(probe.gradient) && probe.gradient.length === 3 && probe.gradient.every(Number.isFinite) &&
        Number.isFinite(probe.gradientMagnitude)
      : (probe.gradientStatus === "missing-neighbor" || probe.gradientStatus === "non-finite" ||
        probe.gradientStatus === "legacy-unverified") && probe.gradient === null && probe.gradientMagnitude === null;
    return typeof probe.id === "string" && typeof probe.name === "string" && typeof probe.volumeId === "string" &&
      Number.isFinite(probe.volumeRevision) && Number.isFinite(probe.sampledGridRevision) && Number.isFinite(probe.pinnedAt) &&
      Array.isArray(probe.continuousIndex) && probe.continuousIndex.length === 3 && probe.continuousIndex.every(Number.isFinite) &&
      Array.isArray(probe.voxelIndex) && probe.voxelIndex.length === 3 && probe.voxelIndex.every(Number.isFinite) &&
      Array.isArray(probe.world) && probe.world.length === 3 && probe.world.every(Number.isFinite) &&
      Array.isArray(probe.components) && probe.components.every(Number.isFinite) &&
      validGradient &&
      (probe.gradientMethod === "analytic" || probe.gradientMethod === "central-difference") &&
      typeof probe.insideDomain === "boolean";
  }).map((probe): PinnedVolumeProbe => {
    // Older sampled zero vectors could be the fallback for a missing stencil.
    const legacyZero = probe.gradientStatus === undefined && probe.gradientMethod === "central-difference" &&
      probe.gradientMagnitude === 0;
    return {
      ...probe,
      continuousIndex: [...probe.continuousIndex],
      voxelIndex: [...probe.voxelIndex],
      world: [...probe.world],
      components: [...probe.components],
      gradient: !legacyZero && probe.gradient ? [...probe.gradient] : null,
      gradientMagnitude: legacyZero ? null : probe.gradientMagnitude,
      gradientStatus: legacyZero ? "legacy-unverified" : probe.gradientStatus ?? "available",
    };
  });
};

export function captureVolumeProjectProbes(probes: readonly PinnedVolumeProbe[], volume: VolumeObject) {
  return {
    sampledGridFingerprint: volume.provenance.sampledGridFingerprint,
    probes: probes.filter(probe => !isPinnedVolumeProbeStale(probe, volume) && probe.components.every(Number.isFinite)),
  };
}

export function restoreVolumeProjectProbes(snapshot: unknown, volume: VolumeObject): PinnedVolumeProbe[] {
  if (!snapshot || typeof snapshot !== "object" || !("sampledGridFingerprint" in snapshot) ||
      snapshot.sampledGridFingerprint !== volume.provenance.sampledGridFingerprint || !("probes" in snapshot)) return [];
  const { volumeId, volumeRevision, sampledGridRevision } = volume.identity;
  // The saved grid has been verified, but a newly saved source gains a native Project identity.
  return restorePinnedVolumeProbes(snapshot.probes).map(probe => ({ ...probe, volumeId, volumeRevision, sampledGridRevision }));
}
