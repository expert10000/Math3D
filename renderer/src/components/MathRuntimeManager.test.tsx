import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { MathRuntimeManager } from "./MathRuntimeManager";
import { ScientificServicesPanel } from "../features/scientificServices/ScientificServicesPanel";

it("exposes the shared execution policy in the scientific workbenches", () => {
  for (const context of ["graphs","cas","geometry","number_theory"] as const) {
    const html = renderToStaticMarkup(<ScientificServicesPanel context={context} onResult={() => {}} />);
    expect(html).toContain('data-testid="math-runtime-' + context + '"');
    expect(html).toContain("Compare two providers");
    expect(html).toContain('aria-label="Formula in x"');
    expect(html).toContain('aria-label="Formula in x tools"');
  }
  for (const workbench of ["quantum","workbook"]) {
    const html = renderToStaticMarkup(<MathRuntimeManager workbench={workbench} sourceExpression="x^3" />);
    expect(html).toContain('data-testid="math-runtime-' + workbench + '"');
    expect(html).toContain("Load current expression");
  }
});
