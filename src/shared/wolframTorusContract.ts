export const WOLFRAM_TORUS_OPERATION = "surface.differential-geometry.exact";
export const WOLFRAM_TORUS_INPUT = { major: 3, minor: 1, sampleCount: 24 } as const;
export const WOLFRAM_TORUS_TOLERANCE = 1e-10;

export const WOLFRAM_TORUS_FORMULAS = ["firstForm", "secondForm", "gaussian", "mean", "area"] as const;
export const WOLFRAM_TORUS_CHECKS = ["outer", "inner", "total"] as const;
type Formula = { inputForm: string; latex: string };

export type WolframTorusResult = {
  schemaVersion: 2;
  operation: typeof WOLFRAM_TORUS_OPERATION;
  provider: "wolfram";
  version: string;
  input: typeof WOLFRAM_TORUS_INPUT;
  formulas: Record<(typeof WOLFRAM_TORUS_FORMULAS)[number], Formula>;
  checks: Record<(typeof WOLFRAM_TORUS_CHECKS)[number], Formula>;
  measurements: { outer: number; inner: number; total: number; area: number };
  samples: { gaussian: number[]; mean: number[] };
};

export type WolframTorusReply = { ok: true; result: WolframTorusResult } | { ok: false; message: string };

export type WolframTorusRuntime = {
  available: boolean;
  message: string;
};

export type WolframTorusBridge = {
  status(probe?: boolean): Promise<WolframTorusRuntime>;
  openSetup(): Promise<void>;
  run(jobId: string): Promise<WolframTorusReply>;
  cancel(jobId: string): Promise<void>;
};

const isObject = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === "object" && !Array.isArray(value);

function matchesKeys(value: unknown, keys: readonly string[]): value is Record<string, unknown> {
  return isObject(value) && Object.keys(value).length === keys.length && keys.every(key => Object.prototype.hasOwnProperty.call(value, key));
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

export function torusReferenceMeasurements() {
  const { major, minor } = WOLFRAM_TORUS_INPUT;
  return { outer: 1 / (minor * (major + minor)), inner: -1 / (minor * (major - minor)), total: 0,
    area: 4 * Math.PI ** 2 * major * minor };
}

export function torusReferenceCurvature(v: number) {
  const { major, minor } = WOLFRAM_TORUS_INPUT;
  const cosine = Math.cos(v);
  const denominator = minor * (major + minor * cosine);
  return { gaussian: cosine / denominator, mean: (major + 2 * minor * cosine) / (2 * denominator) };
}

export function isWolframTorusResult(value: unknown): value is WolframTorusResult {
  if (!matchesKeys(value, ["schemaVersion", "operation", "provider", "version", "input", "formulas", "checks", "measurements", "samples"]) ||
      value.schemaVersion !== 2 || value.operation !== WOLFRAM_TORUS_OPERATION || value.provider !== "wolfram" ||
      typeof value.version !== "string" || !/^\d+\.\d+(?:\.\d+){0,2}$/.test(value.version) ||
      !matchesKeys(value.input, ["major", "minor", "sampleCount"]) || !matchesKeys(value.samples, ["gaussian", "mean"]) ||
      !formulas(value.formulas, WOLFRAM_TORUS_FORMULAS) || !formulas(value.checks, WOLFRAM_TORUS_CHECKS)) return false;

  const { major, minor, sampleCount } = WOLFRAM_TORUS_INPUT;
  if (value.input.major !== major || value.input.minor !== minor || value.input.sampleCount !== sampleCount) return false;
  const expected = torusReferenceMeasurements();
  const measurements = value.measurements;
  if (!matchesKeys(measurements, Object.keys(expected)) ||
      !Object.entries(expected).every(([key, reference]) => withinTolerance(measurements[key], reference))) return false;
  const { gaussian, mean } = value.samples;
  if (!Array.isArray(gaussian) || !Array.isArray(mean) || gaussian.length !== sampleCount || mean.length !== sampleCount) return false;

  // Independently check every ring on the known fixture before it reaches the native scene.
  for (let ring = 0; ring < sampleCount; ring++) {
    const reference = torusReferenceCurvature(2 * Math.PI * ring / sampleCount);
    if (!withinTolerance(gaussian[ring], reference.gaussian) || !withinTolerance(mean[ring], reference.mean)) return false;
  }
  return true;
}
