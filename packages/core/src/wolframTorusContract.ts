import type { WolframTorusInput, WolframTorusRequest, WolframTorusResult } from "./wolframTorusTypes";

export type {
  WolframTorusBridge, WolframTorusInput, WolframTorusReply, WolframTorusRequest, WolframTorusResult, WolframTorusRuntime,
} from "./wolframTorusTypes";

export const WOLFRAM_TORUS_OPERATION: WolframTorusResult["operation"] = "surface.differential-geometry.exact";
export const TORUS_MAX_RADIUS = 10;
export const TORUS_SAMPLE_COUNT: WolframTorusInput["sampleCount"] = 24;
export const WOLFRAM_TORUS_INPUT: WolframTorusInput = Object.freeze({ major: 3, minor: 1, sampleCount: TORUS_SAMPLE_COUNT });
export const WOLFRAM_TORUS_TOLERANCE = 1e-10;

const WOLFRAM_TORUS_FORMULAS = Object.keys({
  firstForm: true, secondForm: true, gaussian: true, mean: true, area: true,
} satisfies Record<keyof WolframTorusResult["formulas"], true>);
const WOLFRAM_TORUS_CHECKS = Object.keys({
  outer: true, inner: true, total: true,
} satisfies Record<keyof WolframTorusResult["checks"], true>);

const isObject = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === "object" && !Array.isArray(value);

function matchesKeys(value: unknown, keys: readonly string[]): value is Record<string, unknown> {
  return isObject(value) && Object.keys(value).length === keys.length && keys.every(key => Object.prototype.hasOwnProperty.call(value, key));
}

export function isWolframTorusInput(value: unknown): value is WolframTorusInput {
  if (!matchesKeys(value, ["major", "minor", "sampleCount"])) return false;
  const { major, minor, sampleCount } = value;
  return typeof major === "number" && typeof minor === "number" && Number.isInteger(major) &&
    Number.isInteger(minor) && minor >= 1 && major > minor && major <= TORUS_MAX_RADIUS && sampleCount === TORUS_SAMPLE_COUNT;
}

export const isWolframTorusJobId = (value: unknown): value is string =>
  typeof value === "string" && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(value);

export function isWolframTorusRequest(value: unknown): value is WolframTorusRequest {
  if (!matchesKeys(value, ["jobId", "source", "input"]) || !isWolframTorusJobId(value.jobId) ||
      !isWolframTorusInput(value.input) || !matchesKeys(value.source, ["documentId", "revision", "generation", "structuralHash"])) return false;
  const { documentId, revision, generation, structuralHash } = value.source;
  return typeof documentId === "string" && /^math3d:surface:[a-f0-9]{32}$/.test(documentId) &&
    typeof revision === "number" && Number.isSafeInteger(revision) && revision > 0 && generation === revision &&
    typeof structuralHash === "string" && /^sha256:[a-f0-9]{64}$/.test(structuralHash);
}

function formulas(value: unknown, keys: readonly string[]): boolean {
  return matchesKeys(value, keys) && keys.every(key => {
    const item = value[key];
    return matchesKeys(item, ["inputForm", "latex"]) && Object.values(item).every(text =>
      typeof text === "string" && text.trim().length > 0 && text.length <= 2048);
  });
}

function withinTolerance(value: unknown, expected: number): boolean {
  return typeof value === "number" && Number.isFinite(value) && Math.abs(value - expected) <= WOLFRAM_TORUS_TOLERANCE;
}

export function torusReferenceMeasurements({ major, minor }: WolframTorusInput) {
  return { outer: 1 / (minor * (major + minor)), inner: -1 / (minor * (major - minor)), total: 0,
    area: 4 * Math.PI ** 2 * major * minor };
}

export function torusReferenceCurvature({ major, minor }: WolframTorusInput, v: number) {
  const cosine = Math.cos(v);
  const denominator = minor * (major + minor * cosine);
  return { gaussian: cosine / denominator, mean: (major + 2 * minor * cosine) / (2 * denominator) };
}

export function isWolframTorusResult(value: unknown, input: WolframTorusInput): value is WolframTorusResult {
  if (!matchesKeys(value, ["schemaVersion", "operation", "provider", "version", "input", "formulas", "checks", "measurements", "samples"]) ||
      value.schemaVersion !== 2 || value.operation !== WOLFRAM_TORUS_OPERATION || value.provider !== "wolfram" ||
      typeof value.version !== "string" || !/^\d+\.\d+(?:\.\d+){0,2}$/.test(value.version) ||
      !isWolframTorusInput(value.input) || !matchesKeys(value.samples, ["gaussian", "mean"]) ||
      !formulas(value.formulas, WOLFRAM_TORUS_FORMULAS) || !formulas(value.checks, WOLFRAM_TORUS_CHECKS)) return false;

  const { major, minor, sampleCount } = input;
  if (value.input.major !== major || value.input.minor !== minor || value.input.sampleCount !== sampleCount) return false;
  const expected = torusReferenceMeasurements(input);
  const measurements = value.measurements;
  if (!matchesKeys(measurements, Object.keys(expected)) ||
      !Object.entries(expected).every(([key, reference]) => withinTolerance(measurements[key], reference))) return false;
  const { gaussian, mean } = value.samples;
  if (!Array.isArray(gaussian) || !Array.isArray(mean) || gaussian.length !== sampleCount || mean.length !== sampleCount) return false;

  // Independently check every ring against the submitted definition.
  for (let ring = 0; ring < sampleCount; ring++) {
    const reference = torusReferenceCurvature(input, 2 * Math.PI * ring / sampleCount);
    if (!withinTolerance(gaussian[ring], reference.gaussian) || !withinTolerance(mean[ring], reference.mean)) return false;
  }
  return true;
}
