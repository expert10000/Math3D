import { describe, expect, it } from "vitest";
import { SURFACE_ANALYSIS_PRESETS, getSurfaceAnalysisPreset, surfaceAnalysisPresetUnavailableReason, validateSurfaceAnalysisPresets } from "./presets";

describe("Surface Analysis layer presets", () => {
  it("provides a valid preset for each focused Surface workflow", () => {
    expect(validateSurfaceAnalysisPresets()).toEqual([]);
    expect(new Set(SURFACE_ANALYSIS_PRESETS.map((preset) => preset.focus))).toEqual(new Set([
      "curvature-field",
      "surface-probe",
      "surface-curves",
      "surface-features",
      "chart-diagnostics",
    ]));
  });

  it("qualifies the Gaussian chart preset only when both inputs are available", () => {
    const preset = getSurfaceAnalysisPreset("gaussian-chart")!;
    expect(preset).toMatchObject({
      focus: "chart-diagnostics", chart: true, curvature: { scalar: "K", rangeMode: "symmetric" },
      layers: ["curvature-field", "chart-grid", "seams", "orientation"],
    });
    expect(surfaceAnalysisPresetUnavailableReason(preset, { chart: true, curvature: true, linkedChart: true })).toBeNull();
    expect(surfaceAnalysisPresetUnavailableReason(preset, { chart: false, curvature: true, linkedChart: false })).toContain("parameter or graph chart");
    expect(surfaceAnalysisPresetUnavailableReason(preset, { chart: true, curvature: true, linkedChart: false })).toContain("parameter or graph chart");
    expect(surfaceAnalysisPresetUnavailableReason(preset, { chart: true, curvature: false, linkedChart: true })).toContain("curvature samples");
  });

  it("keeps every preset layered and retrievable by stable ID", () => {
    expect(SURFACE_ANALYSIS_PRESETS.every((preset) => preset.layers.length >= 2)).toBe(true);
    expect(getSurfaceAnalysisPreset("feature-map")?.layers).toEqual([
      "curvature-field",
      "ridges",
      "valleys",
      "umbilics",
      "parabolic-set",
    ]);
    expect(getSurfaceAnalysisPreset("missing")).toBeNull();
  });
});
