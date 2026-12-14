import type { Locator, Page } from "@playwright/test";

export async function geometryControl(page: Page, testId: string) {
  const control = page.getByTestId(testId);
  if (await control.isVisible()) return control;

  if (testId.startsWith("geometry-mode-") || testId.startsWith("geometry-workflow-step-") || testId === "geometry-journey-browse") {
    const journey = page.getByTestId("geometry-mode-workflow-expand");
    if (await journey.isVisible()) await journey.click();
  } else if (testId.startsWith("geometry-workflow-command-") || testId.startsWith("geometry-construct-panel-tab-") || testId.startsWith("geometry-workspace-tab-")) {
    const tools = page.getByTestId("geometry-context-tools-toggle");
    if (await tools.getAttribute("aria-expanded") === "false") await tools.click();
  } else if (testId === "geometry-object-quick-controls" || testId.startsWith("geometry-context-pick-")) {
    const selection = page.getByTestId("geometry-selection-options");
    if (await selection.isVisible() && !(await selection.evaluate(element => element.closest("details")?.open))) {
      await selection.click();
    }
  } else {
    const group = testId.startsWith("geometry-more-mode-") ? "mode"
      : /^(geometry-professional-panel-|geometry-open-|geometry-script-viewport-toggle)/.test(testId) ? "panels"
      : testId.startsWith("geometry-professional-tool-") ? "tools"
      : "actions";
    const toggle = page.getByTestId(`geometry-toolbar-${group}`);
    if (await toggle.getAttribute("aria-expanded") === "false") await toggle.click();
  }

  return control;
}

export async function clickGeometryControl(page: Page, testId: string, options?: Parameters<Locator["click"]>[0]) {
  const control = await geometryControl(page, testId);
  await control.click(options);
}
