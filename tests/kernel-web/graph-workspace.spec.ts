import { test, expect } from "@playwright/test";

test("GUX-02–06 author, inspect and reopen a project without WebGL 2", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    Object.defineProperty(HTMLCanvasElement.prototype, "getContext", {
      value: function (kind: string, ...args: unknown[]) {
        return kind.includes("webgl") ? null : Reflect.apply(original, this, [kind, ...args]);
      },
    });
  });
  await page.goto("/");
  await page.getByRole("button", { name: "Graph 2D", exact: true }).click();
  const graph = page.getByTestId("graphs-workspace");
  const input = graph.getByTestId("graph2d-math-input");
  await input.fill("f(x) = x^2");
  await input.press("Enter");
  const path = graph.getByTestId("graph2d-plot").locator("[data-graph2d-path]").first();
  await expect(path).toHaveAttribute("d", /M/i);
  const inspector = graph.getByLabel("Graph inspector", { exact: true });
  const jump = inspector.getByLabel("Inspect section");
  await jump.selectOption("Evaluate");
  const panel = inspector.getByTestId("graph2d-function-inspector");
  await expect(panel).toBeFocused();
  await panel.getByLabel("Point position x").fill("2");
  await panel.getByText("Set point", { exact: true }).click();
  await expect(panel.locator(".graph2d-function-inspector-metrics").first()).toContainText("4");
  await graph.getByLabel("Graph toolstrip").selectOption("Inline");
  await page.getByText("Save Graph project", { exact: true }).click();
  await expect(page.getByText("Graph project saved", { exact: true })).toBeVisible();
  await graph.getByLabel("Graph mode", { exact: true }).selectOption("3D Graph");
  await expect(graph).toContainText("WebGL 2 is unavailable");
  await graph.getByText("Dismiss", { exact: true }).click();
  await page.getByRole("button", { name: "Kernel Lab", exact: true }).click();
  await expect(page.getByRole("region", { name: "Kernel Lab workspace" })).toBeVisible();
  await page.reload();
  await page.getByRole("button", { name: "Graph 2D", exact: true }).click();
  await page.getByText("Reopen Graph project").click();
  await expect(path).toHaveAttribute("d", /M/i);
  await expect(graph.getByLabel("Graph toolstrip")).toHaveValue("Inline");
  await expect(page.getByText("Graph project reopened")).toBeVisible();
  expect(errors).toEqual([]);
});
test("GUX-03–06 change modes, return with Back and preserve the graph and keyboard focus", async ({
  page,
}) => {
  await page.addInitScript(() => localStorage.setItem("math3d.computeEngines.firstLaunchSeen", "1"));
  await page.goto("/");
  await page.getByTestId("workspace-nav-graphs").click();
  const graph = page.getByTestId("graphs-workspace");
  const input = graph.getByTestId("graph2d-math-input");
  await input.fill("g(x) = x^3");
  await input.press("Enter");
  await expect(graph.getByTestId("graph2d-plot").locator("[data-graph2d-path]").first()).toBeVisible();
  const mode = graph.getByLabel("Graph mode", { exact: true });
  await mode.selectOption("Dynamics");
  await expect(graph.getByTestId("graph2d-view-stack")).toHaveAttribute("data-science-lab-open", "true");
  await page.goBack();
  await expect(mode).toHaveValue("2D Graph");
  const actions = graph.getByLabel("Graph toolstrip");
  await actions.selectOption("Inline");
  await expect(graph.getByText("Analyze · Roots")).toBeVisible();
  await actions.selectOption("Panel");
  await graph.getByText("Create · Input").click();
  await expect(input).toBeFocused();
  await page.setViewportSize({ width: 412, height: 850 });
  await expect(mode).toBeVisible();
  await actions.selectOption("Panel");
  await graph.getByText("Hide actions").press("Escape");
  await expect(actions).toBeFocused();
  await expect(actions).toHaveValue("Hidden");
  await expect(graph.getByTestId("graph2d-plot").locator("[data-graph2d-path]").first()).toBeVisible();
});
