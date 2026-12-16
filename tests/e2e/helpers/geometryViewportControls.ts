import { expect, type Locator, type Page } from "@playwright/test";

const viewportControls = (target: Locator | Page) => target.getByTestId("geometry-viewport-tools");

export async function openGeometryInspectorAdvancedTab(page: Page, tab: "selection" | "actions" | "diagnostics" | "geometry") {
  const advanced = page.getByTestId("geometry-inspector-advanced");
  // Focus the disclosure before activation, so any pending parameter edit is committed
  // before the Inspector opens. Use its native keyboard activation and assert the open state.
  const summary = advanced.locator("summary");
  await expect(summary).toBeVisible();
  await summary.focus();
  if ((await advanced.getAttribute("open")) === null) await summary.press("Enter");
  await expect(advanced).toHaveAttribute("open", "");
  const button = advanced.getByTestId(`geometry-right-panel-tab-${tab}`);
  await expect(button).toBeVisible();
  await button.click();
}

export async function chooseGeometryOrientation(target: Locator | Page, value: "xy" | "free" | "iso") {
  const toolbar = viewportControls(target);
  const direction = toolbar.getByLabel("Camera direction");
  const camera = toolbar.getByText("Camera", { exact: true });
  if (!(await direction.isVisible())) await camera.click();
  await direction.selectOption(value);
  await camera.click();
}

export async function setGeometryViewportQuality(target: Locator | Page, quality: "Draft" | "Auto" | "High" | "Publication") {
  const toolbar = viewportControls(target);
  const option = toolbar.getByRole("button", { name: quality, exact: true });
  const menu = toolbar.getByRole("button", { name: "Quality", exact: true });
  if (!(await option.isVisible())) await menu.click();
  await option.click();
  await menu.click();
}

export async function fitGeometryViewport(target: Locator | Page) {
  const toolbar = viewportControls(target);
  await toolbar.getByText("Framing", { exact: true }).click();
  await toolbar.getByRole("button", { name: "Fit all", exact: true }).click();
}


export async function expectGeometryWireframe(page: Page) {
  const toolbar = viewportControls(page);
  const display = toolbar.getByRole("button", { name: "Display", exact: true });
  const wireframe = toolbar.getByRole("button", { name: "Wireframe", exact: true });
  if (!(await wireframe.isVisible())) await display.click();
  await expect(wireframe).toHaveAttribute("aria-pressed", "true");
  if (await wireframe.isVisible()) await display.click();
}
