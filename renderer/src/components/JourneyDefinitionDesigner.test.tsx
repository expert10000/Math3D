import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import catenoid from "../journeys/definitions/catenoid.v1.json";
import { JourneyDefinitionDesigner, validateJourneyDraft } from "./JourneyDefinitionDesigner";

describe("Journey definition designer", () => {
  it("shows a visual path, focused settings, import, export, and renderer preview", () => {
    const markup = renderToStaticMarkup(<JourneyDefinitionDesigner onOpenRoute={() => {}} />);
    expect(markup).toContain('data-testid="journey-definition-designer"');
    expect(markup).toContain('aria-label="Journey path"');
    expect(markup).toContain('aria-label="Selected item settings"');
    expect(markup).toContain('data-testid="journey-designer-step-0"');
    expect(markup).not.toContain("Definition JSON");
    expect(markup).toContain("Import definition");
    expect(markup).toContain("Export definition");
    expect(markup).toContain('aria-label="Journey preview"');
    expect(markup).toContain('aria-label="Main viewer link"');
    expect(markup).toContain("Open in main workspace");
    expect(markup).toContain('data-testid="new-journey-document-step-first-step"');
  });

  it("validates edited and imported JSON through the versioned loader", () => {
    const valid = validateJourneyDraft(JSON.stringify(catenoid));
    expect(valid.definition?.steps[1].subflow?.steps[3].flowRef).toBe("curvature");
    expect(valid.error).toBeNull();
    expect(validateJourneyDraft("{").error).toBeTruthy();
    const incompatible = structuredClone(catenoid);
    incompatible.steps[0].flowRef = "curvature";
    expect(validateJourneyDraft(incompatible).error).toMatch(/incompatible route or capability/);
    const missingPrompt = structuredClone(catenoid);
    missingPrompt.steps[2].decision = { kind: "approval" } as typeof missingPrompt.steps[2]["decision"];
    expect(validateJourneyDraft(missingPrompt).error).toMatch(/prompt/);
  });
});
