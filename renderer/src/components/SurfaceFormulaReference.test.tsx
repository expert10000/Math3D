import { afterEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { SurfaceFormulaReference } from "./SurfaceFormulaReference";

afterEach(() => vi.unstubAllEnvs());

describe("Surface report formula reference", () => {
  it.each([["K", "F-GEO-006-01"], ["H", "F-GEO-006-02"], ["k1", "F-GEO-006-03"], ["k2", "F-GEO-006-03"]] as const)(
    "matches %s to a bundled formula offline", (field, id) => {
      vi.stubEnv("VITE_SURFACE_HANDBOOK_URL", "");
      const html = renderToStaticMarkup(<SurfaceFormulaReference field={field} representation="parametric" />);
      expect(html).toContain(id);
      expect(html).toContain("class=\"katex\"");
      expect(html).toContain("Handbook of Mathematics");
      expect(html).not.toContain("Read the handbook derivation");
    },
  );

  it("uses the level-set derivation when an HTTPS handbook is configured", () => {
    vi.stubEnv("VITE_SURFACE_HANDBOOK_URL", "https://expert10000.github.io/math3d-reference");
    const html = renderToStaticMarkup(<SurfaceFormulaReference field="H" representation="implicit" />);
    expect(html).toContain("F-GEO-006-04");
    expect(html).toContain('href="https://expert10000.github.io/math3d-reference/surfaces/curvature/implicit/"');
  });

  it("omits reference formulas for other scalar fields", () => {
    expect(renderToStaticMarkup(<SurfaceFormulaReference field="shapeIndex" representation="parametric" />)).toBe("");
  });

  it("does not present a smooth formula for mesh-backed data", () => {
    expect(renderToStaticMarkup(<SurfaceFormulaReference field="K" representation="mesh-backed" />)).toBe("");
  });
});
