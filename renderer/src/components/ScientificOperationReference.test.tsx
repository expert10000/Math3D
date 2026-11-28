import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { MATH3D_PLATFORM_DISCOVERY, scientificOperationMarkdown,
  type ScientificOperationDescriptor } from "@math3d/core";
import { ScientificOperationReference } from "./ScientificOperationReference";

const descriptor = MATH3D_PLATFORM_DISCOVERY.get("scientific-operations",
  "surface.curvature.parametric") as ScientificOperationDescriptor;

describe("scientific operation reference", () => {
  it("shows the registered input and output contract including defaults and validation fields", () => {
    const inputs = renderToStaticMarkup(<ScientificOperationReference descriptor={descriptor} tab="inputs" />);
    const outputs = renderToStaticMarkup(<ScientificOperationReference descriptor={descriptor} tab="outputs" />);
    expect(inputs).toContain("surface.expressions.x");
    expect(inputs).toContain("surface.domain.u.min");
    expect(inputs).toContain("default 128");
    expect(outputs).toContain("validation.referenceStatus");
    expect(outputs).toContain("validation.referenceRmse");
  });

  it("shows reviewed theory, precise reference limits, and recorded evidence without overstating maturity", () => {
    const theory = renderToStaticMarkup(<ScientificOperationReference descriptor={descriptor} tab="theory" />);
    const tests = renderToStaticMarkup(<ScientificOperationReference descriptor={descriptor} tab="tests" />);
    const history = renderToStaticMarkup(<ScientificOperationReference descriptor={descriptor} tab="history" />);
    expect(theory).toContain("class=\"katex");
    expect(theory).toContain("Differential geometry");
    expect(theory).toContain("matching exact preset");
    expect(tests).toContain("parametricCurvatureOperation.test.ts");
    expect(tests).toContain("does not prove scientific validation");
    expect(history).toContain("not recorded for this operation");
    expect(scientificOperationMarkdown(descriptor)).toContain("## Scientific reference");
  });
});
