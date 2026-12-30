import { expect, test } from "@playwright/test";
import { graphEditor, openGraphType, saveGraphEditor } from "./helpers/graphAuthoring";
import { closeSurfaceApp, launchSurfaceApp, resetSurfaceAppState } from "./helpers/surfaceAppHarness";

test("links the cubic parameter slice to its real roots on both plots", async () => {
  const app = await launchSurfaceApp();
  try {
    const page = app.page;
    await resetSurfaceAppState(page);
    await page.setViewportSize({ width: 1500, height: 1000 });
    await page.getByTestId("workspace-nav-graphs").click();
    await page.getByTestId("graph2d-parameter-space-toggle").click();
    const explorer = page.getByTestId("graph2d-parameter-space");
    await explorer.getByRole("button", { name: "Load cubic family" }).click();
    const value = explorer.getByTestId("graph2d-parameter-space-value");
    const functionRoots = page.getByTestId("graph2d-parameter-function-root");
    const branchPoints = explorer.getByTestId("graph2d-parameter-branch-point");
    const table = explorer.getByRole("table", { name: "Roots at current parameter" });

    await expect(value).toHaveText("2");
    await expect(explorer.getByTestId("graph2d-parameter-root-count")).toContainText("3 distinct real roots");
    await expect(table.getByRole("button", { name: "1.41421", exact: true })).toBeVisible();
    await expect(functionRoots).toHaveCount(3);
    await expect(branchPoints).toHaveCount(3);

    await explorer.getByRole("button", { name: "a = 0", exact: true }).click();
    await expect(value).toHaveText("0");
    await expect(functionRoots).toHaveCount(1);
    await expect(functionRoots).toHaveAttribute("data-multiplicity", "3");
    await expect(branchPoints).toHaveCount(1);

    await explorer.getByRole("slider", { name: "a parameter-space slider" }).press("Home");
    await expect(value).toHaveText("-2");
    await expect(functionRoots).toHaveCount(1);
    await expect(functionRoots).toHaveAttribute("data-multiplicity", "1");
    await expect(branchPoints).toHaveCount(1);
    await explorer.getByRole("button", { name: "Close explorer" }).click();
    await expect(functionRoots).toHaveCount(0);
  } finally {
    await closeSurfaceApp(app);
  }
});

test("locates an off-grid quadratic fold and undoes its parameter and probe together", async ({}, info) => {
  const app = await launchSurfaceApp();
  try {
    const page = app.page;
    await resetSurfaceAppState(page);
    await page.setViewportSize({ width: 1500, height: 1000 });
    await page.getByTestId("workspace-nav-graphs").click();
    await page.locator("details.graph2d-toolbar-menu summary").click();
    await page.getByTestId("graph2d-parameters-open").click();
    const parameters = page.getByTestId("graph2d-parameters");
    await parameters.getByRole("button", { name: "Add parameter", exact: true }).click();
    for (const [field, value] of Object.entries({ name: "a", min: "-0.1", max: "0.1", step: "0.1", value: "0.1" }))
      await parameters.getByLabel(`Parameter ${field}`, { exact: true }).fill(value);
    await parameters.getByRole("button", { name: "Save parameter", exact: true }).click();
    await expect(parameters.getByLabel("Parameter a", { exact: true })).toContainText("a = 0.1");
    await page.getByTestId("graph2d-parameters-close").click();
    const more = page.locator("details.graph2d-toolbar-menu");
    if (await more.getAttribute("open") !== null) await more.locator("summary").click();

    await openGraphType(page, "Function");
    await graphEditor(page).getByLabel("Function name").fill("Quadratic fold");
    await graphEditor(page).getByLabel("Function expression").fill("x^2-a+0.035");
    await saveGraphEditor(page);
    await page.getByTestId("graph2d-parameter-space-toggle").click();
    const explorer = page.getByTestId("graph2d-parameter-space");
    const value = explorer.getByTestId("graph2d-parameter-space-value");
    const marker = explorer.getByTestId("graph2d-parameter-fold-marker");
    const roots = explorer.getByRole("table", { name: "Roots at current parameter" });
    const foldButton = explorer.getByRole("button", { name: "Locate fold at a ≈ 0.035", exact: true });
    const positiveRoot = roots.getByRole("button", { name: "0.254951", exact: true });
    await expect(value).toHaveText("0.1");
    await expect(marker).toBeVisible();
    await positiveRoot.click();
    await expect(positiveRoot).toHaveAttribute("aria-pressed", "true");
    await foldButton.focus();
    await page.keyboard.press("Enter");
    await expect(value).toHaveText("0.035");
    await expect(roots.getByRole("button", { name: "0", exact: true })).toHaveAttribute("aria-pressed", "true");
    await expect(roots.getByRole("cell", { name: "2", exact: true })).toBeVisible();
    await explorer.scrollIntoViewIfNeeded();
    await page.screenshot({ path: info.outputPath("quadratic-fold.png") });

    await page.getByTestId("main-viewer").focus();
    await page.keyboard.press("Control+z");
    await expect(value).toHaveText("0.1");
    await expect(positiveRoot).toHaveAttribute("aria-pressed", "true");
    await marker.click();
    await expect(value).toHaveText("0.035");
    await expect(roots.getByRole("button", { name: "0", exact: true })).toHaveAttribute("aria-pressed", "true");

    await explorer.getByLabel("Root x min").fill("0.1");
    await explorer.getByLabel("Root x max").fill("0.26");
    await explorer.getByRole("button", { name: "Apply interval", exact: true }).click();
    await expect(explorer.getByText("Root count 0 → 1 in the x interval")).toBeVisible();
    await expect(marker).toHaveCount(0);
  } finally {
    await closeSurfaceApp(app);
  }
});

test("an authored scalar ODE crosses its saddle-node and locates a falling event", async () => {
  const app = await launchSurfaceApp();
  try {
    const page = app.page;
    await resetSurfaceAppState(page);
    await page.setViewportSize({ width: 1500, height: 1000 });
    await page.getByTestId("workspace-nav-graphs").click();
    const toolbarMenu = page.locator("details.graph2d-toolbar-menu");
    await toolbarMenu.locator("summary").click();
    await page.getByTestId("graph2d-parameters-open").click();
    const parameters = page.getByTestId("graph2d-parameters");
    await parameters.getByRole("button", { name: "Add parameter", exact: true }).click();
    for (const [field, value] of Object.entries({ name: "r", min: "-0.25", max: "0.25", step: "0.25", value: "0.25" }))
      await parameters.getByLabel(`Parameter ${field}`, { exact: true }).fill(value);
    await parameters.getByRole("button", { name: "Save parameter", exact: true }).click();
    await page.getByTestId("graph2d-parameters-close").click();
    if (await toolbarMenu.getAttribute("open") !== null) await toolbarMenu.locator("summary").click();

    await openGraphType(page, "Time-dependent ODE");
    const editor = graphEditor(page);
    await editor.getByLabel("ODE name").fill("Saddle-node dynamics");
    await editor.getByLabel("ODE derivative f(t,x)", { exact: true }).fill("r-x^2");
    await editor.getByLabel("ODE time minimum").fill("0");
    await editor.getByLabel("ODE time maximum").fill("2");
    await editor.getByLabel("ODE initial time").fill("0");
    await editor.getByLabel("ODE initial value").fill("1");
    await saveGraphEditor(page);

    const odeButton = page.getByTestId("graph2d-ode-lab-shortcut");
    await odeButton.click();
    const lab = page.getByTestId("graph2d-ode-lab");
    await page.evaluate(() => {
      const post = Worker.prototype.postMessage;
      Worker.prototype.postMessage = function(this: Worker, message: unknown, options?: Transferable[] | StructuredSerializeOptions) {
        const request = (message as { request?: { parameterName?: string } } | null)?.request;
        if (request?.parameterName === "r") {
          Worker.prototype.postMessage = post;
          const receive = this.onmessage;
          this.onmessage = event => {
            window.addEventListener("deliver-old-parameter-sweep", () => receive?.call(this, event), { once: true });
            document.documentElement.dataset.heldParameterSweep = "true";
          };
        }
        Reflect.apply(post, this, options === undefined ? [message] : [message, options]);
      };
    });
    await lab.getByRole("button", { name: "Bifurcation diagrams", exact: true }).click();
    const explorer = page.getByTestId("graph2d-parameter-space");
    await expect(page.locator("html")).toHaveAttribute("data-held-parameter-sweep", "true");
    await explorer.getByLabel("Root x min").fill("-0.75");
    await explorer.getByLabel("Root x max").fill("0.75");
    await explorer.getByRole("button", { name: "Apply interval", exact: true }).click();
    await expect(explorer).toContainText("x in [-0.75, 0.75]");
    await page.evaluate(() => window.dispatchEvent(new Event("deliver-old-parameter-sweep")));
    await expect(explorer).toContainText("x in [-0.75, 0.75]");
    const roots = explorer.getByRole("table", { name: "Roots at current parameter" });
    const positive = roots.getByRole("row").filter({ has: page.getByRole("rowheader", { name: "0.5", exact: true }) });
    const negative = roots.getByRole("row").filter({ has: page.getByRole("rowheader", { name: "-0.5", exact: true }) });
    await expect(positive.getByRole("cell", { name: "Stable", exact: true })).toBeVisible();
    await expect(negative.getByRole("cell", { name: "Unstable", exact: true })).toBeVisible();
    const slider = explorer.getByRole("slider", { name: "r parameter-space slider" });
    await slider.press("Home");
    await expect(explorer.getByText("No real roots in the x interval.")).toBeVisible();
    await slider.press("ArrowRight");
    await expect(explorer.getByTestId("graph2d-parameter-space-value")).toHaveText("0");
    await expect(roots.getByRole("rowheader", { name: "0", exact: true })).toBeVisible();
    await expect(roots.getByRole("cell", { name: "2", exact: true })).toBeVisible();
    await expect(roots.getByRole("cell", { name: "Zero slope", exact: true })).toBeVisible();

    await odeButton.click();
    const event = lab.getByRole("table", { name: "ODE level events" }).getByRole("row").nth(1);
    await expect(event.getByRole("cell", { name: "falling", exact: true })).toBeVisible();
    expect(Number(await event.getByRole("button").innerText())).toBeCloseTo(1, 3);
    await page.evaluate(() => {
      const post = Worker.prototype.postMessage;
      Worker.prototype.postMessage = function(this: Worker, message: unknown, options?: Transferable[] | StructuredSerializeOptions) {
        const request = (message as { request?: { maxEvaluations?: number } } | null)?.request;
        if (request?.maxEvaluations === 512) {
          Worker.prototype.postMessage = post;
          const receive = this.onmessage;
          this.onmessage = event => {
            window.addEventListener("deliver-cancelled-ode", () => receive?.call(this, event), { once: true });
            document.documentElement.dataset.heldOde = "true";
          };
        }
        Reflect.apply(post, this, options === undefined ? [message] : [message, options]);
      };
    });
    await lab.getByLabel("Evaluation budget").selectOption("512");
    await lab.getByRole("button", { name: "Run analysis", exact: true }).click();
    await expect(page.locator("html")).toHaveAttribute("data-held-ode", "true");
    await lab.getByRole("button", { name: "Cancel calculation" }).click();
    await page.evaluate(() => window.dispatchEvent(new Event("deliver-cancelled-ode")));
    await expect(lab.getByRole("status")).toHaveText("Calculation cancelled.");
    await expect(lab.getByRole("table", { name: "ODE level events" })).toHaveCount(0);
    await lab.getByLabel("Crossing direction").selectOption("rising");
    await lab.getByRole("button", { name: "Run analysis", exact: true }).click();
    await expect(lab.getByText(/No matching sampled crossings/)).toBeVisible();
    const work = lab.getByTestId("graph2d-ode-lab-work");
    await expect(work).toContainText("/512 evaluations total");
    expect(Number((await work.innerText()).split("/")[0])).toBeLessThanOrEqual(512);
  } finally {
    await closeSurfaceApp(app);
  }
});
