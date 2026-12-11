export const WOLFRAM_TORUS_OPERATION = "surface.differential-geometry.exact";
export const WOLFRAM_TORUS_INPUT = { major: 3, minor: 1, sampleCount: 24 } as const;

export const WOLFRAM_TORUS_FORMULAS = ["firstForm", "secondForm", "gaussian", "mean", "area"] as const;
export const WOLFRAM_TORUS_CHECKS = ["outer", "inner", "total"] as const;
type Formula = { inputForm: string; latex: string };

export type WolframTorusResult = {
  schemaVersion: 1;
  operation: typeof WOLFRAM_TORUS_OPERATION;
  provider: "wolfram";
  version: string;
  input: typeof WOLFRAM_TORUS_INPUT;
  formulas: Record<(typeof WOLFRAM_TORUS_FORMULAS)[number], Formula>;
  checks: Record<(typeof WOLFRAM_TORUS_CHECKS)[number], Formula>;
  samples: { gaussian: number[]; mean: number[] };
};

export type WolframTorusReply = { ok: true; result: WolframTorusResult } | { ok: false; message: string };

export type WolframTorusBridge = {
  status(): Promise<{ available: boolean; message: string }>;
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

export function isWolframTorusResult(value: unknown): value is WolframTorusResult {
  if (!matchesKeys(value, ["schemaVersion", "operation", "provider", "version", "input", "formulas", "checks", "samples"]) ||
      value.schemaVersion !== 1 || value.operation !== WOLFRAM_TORUS_OPERATION || value.provider !== "wolfram" ||
      typeof value.version !== "string" || !/^\d+\.\d+(?:\.\d+){0,2}$/.test(value.version) ||
      !matchesKeys(value.input, ["major", "minor", "sampleCount"]) || !matchesKeys(value.samples, ["gaussian", "mean"]) ||
      !formulas(value.formulas, WOLFRAM_TORUS_FORMULAS) || !formulas(value.checks, WOLFRAM_TORUS_CHECKS)) return false;

  const { major, minor, sampleCount } = WOLFRAM_TORUS_INPUT;
  if (value.input.major !== major || value.input.minor !== minor || value.input.sampleCount !== sampleCount) return false;
  const { gaussian, mean } = value.samples;
  if (!Array.isArray(gaussian) || !Array.isArray(mean) || gaussian.length !== sampleCount || mean.length !== sampleCount) return false;

  // Independently check every ring on the known fixture before it reaches the native scene.
  for (let ring = 0; ring < sampleCount; ring++) {
    const cos = Math.cos(2 * Math.PI * ring / sampleCount);
    const denominator = minor * (major + minor * cos);
    const expectedK = cos / denominator;
    const expectedH = (major + 2 * minor * cos) / (2 * denominator);
    if (typeof gaussian[ring] !== "number" || !Number.isFinite(gaussian[ring]) || Math.abs(gaussian[ring] - expectedK) > 1e-10 ||
        typeof mean[ring] !== "number" || !Number.isFinite(mean[ring]) || Math.abs(mean[ring] - expectedH) > 1e-10) return false;
  }
  return true;
}
