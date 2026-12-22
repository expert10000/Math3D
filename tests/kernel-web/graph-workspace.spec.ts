import { test, expect } from "@playwright/test";

test("GUX-02–06 author, inspect and reopen a project without WebGL 2", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    Object.defineProperty(HTMLCanvasElement.prototype, "getContext", {
      value: function (kind: string, ...args: unknown[]) {
        return kind.includes("webgl")
          ? null
          : Reflect.apply(original, this, [kind, ...args]);
      },
    });
  });
  await page.goto("/");
  await page.getByRole("button", { name: "Graph 2D", exact: true }).click();
  const graph = page.getByTestId("graphs-workspace");
  const input = graph.getByTestId("graph2d-math-input");
  await input.fill("f(x) = x^2");
  await input.press("Enter");
  const path = graph
    .getByTestId("graph2d-plot")
    .locator("[data-graph2d-path]")
    .first();
  await expect(path).toHaveAttribute("d", /M/i);
  const inspector = graph.getByLabel("Graph inspector", { exact: true });
  const jump = inspector.getByLabel("Inspect section");
  await jump.selectOption("Evaluate");
  const panel = inspector.getByTestId("graph2d-function-inspector");
  await expect(panel).toBeFocused();
  await panel.getByLabel("Point position x").fill("2");
  await panel.getByText("Set point", { exact: true }).click();
  await expect(
    panel.locator(".graph2d-function-inspector-metrics").first(),
  ).toContainText("4");
  await graph.getByLabel("Graph toolstrip").selectOption("Inline");
  await page.getByText("Save Graph project", { exact: true }).click();
  await expect(
    page.getByText("Graph project saved", { exact: true }),
  ).toBeVisible();
  await graph
    .getByLabel("Graph mode", { exact: true })
    .selectOption("3D Graph");
  await expect(graph).toContainText("WebGL 2 is unavailable");
  await graph.getByText("Dismiss", { exact: true }).click();
  await page.getByRole("button", { name: "Kernel Lab", exact: true }).click();
  await expect(
    page.getByRole("region", { name: "Kernel Lab workspace" }),
  ).toBeVisible();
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
  await page.addInitScript(() =>
    localStorage.setItem("math3d.computeEngines.firstLaunchSeen", "1"),
  );
  await page.goto("/");
  await page.getByTestId("workspace-nav-graphs").click();
  const graph = page.getByTestId("graphs-workspace");
  const input = graph.getByTestId("graph2d-math-input");
  await input.fill("g(x) = x^3");
  await input.press("Enter");
  await expect(
    graph.getByTestId("graph2d-plot").locator("[data-graph2d-path]").first(),
  ).toBeVisible();
  const mode = graph.getByLabel("Graph mode", { exact: true });
  await mode.selectOption("Dynamics");
  await expect(graph.getByTestId("graph2d-view-stack")).toHaveAttribute(
    "data-science-lab-open",
    "true",
  );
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
  await expect(
    graph.getByTestId("graph2d-plot").locator("[data-graph2d-path]").first(),
  ).toBeVisible();
});

test("GUX-07–08 use analytic Fields without WebGL, probe, edit and return", async ({
  page,
}) => {
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    Object.defineProperty(HTMLCanvasElement.prototype, "getContext", {
      value: function (kind: string, ...args: unknown[]) {
        return kind.includes("webgl")
          ? null
          : Reflect.apply(original, this, [kind, ...args]);
      },
    });
  });
  await page.goto("/?lab=graph");
  const g = page.getByTestId("graphs-workspace"),
    mode = g.getByLabel("Graph mode", { exact: true });
  await mode.selectOption("Fields");
  const panel = g.getByLabel("Linked Graph lab");
  await expect(panel).toContainText("speed 1");
  await panel.getByLabel("Streamline sample").press("End");
  await expect(panel).not.toContainText("Distance 0 ·");
  await panel.getByLabel("P(x,y)").fill("1/");
  await expect(panel.getByRole("alert")).toBeVisible();
  await expect(panel.getByLabel("Planar streamlines")).toHaveCount(0);
  await panel.getByLabel("P(x,y)").fill("-y");
  await panel.getByText("Add phase portrait to Graph").click();
  await expect(panel).toContainText("Phase portrait added");
  await mode.selectOption("Explorer");
  await expect(g).toContainText("requires desktop data services");
  await g.getByText("Dismiss", { exact: true }).click();
  await mode.selectOption("2D Graph");
  await expect(g.getByTestId("graph2d-plot")).toBeVisible();
});
test("GUX-09–12 inspect a surface, link a section and reopen the saved layout", async ({
  page,
}) => {
  await page.addInitScript(() =>
    localStorage.setItem("math3d.computeEngines.firstLaunchSeen", "1"),
  );
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.goto("/");
  await page.getByTestId("workspace-nav-graphs").click();
  const g = page.getByTestId("graphs-workspace"),
    mode = g.getByLabel("Graph mode", { exact: true });
  await mode.selectOption("3D Graph");
  const lab = g.getByLabel("Linked Graph lab");
  await expect(lab.getByLabel("Surface location")).toContainText("K -4");
  await lab.getByText("Parametric torus", { exact: true }).click();
  await expect(
    lab.getByLabel("Rotatable surface").locator("polygon"),
  ).toHaveCount(400);
  await lab.getByLabel("Camera azimuth").press("Home");
  await lab.getByText("Paraboloid", { exact: true }).click();
  await lab.getByLabel("Linked layout").selectOption("4");
  await lab.getByLabel("Section height").fill("0");
  await expect(lab).toContainText("Point at the origin");
  await lab.getByLabel("Section height").fill("-1");
  await expect(lab).toContainText("No real section");
  await lab.getByLabel("Section height").fill("2");
  await expect(lab).toContainText("Circle · radius 1.4142");
  await lab.getByLabel("Section point").fill("24");
  await expect(lab.getByLabel("Physical selection")).toContainText("1.4142, 2");
  await lab.getByText("View recipe", { exact: true }).click();
  await lab.getByText("Capture view").click();
  await lab.getByText("Saddle", { exact: true }).click();
  await lab.getByText("Restore view").click();
  await expect(lab.getByLabel("Section point")).toHaveValue("24");
  await lab.getByLabel("View JSON").fill("{}");
  await lab.getByText("Restore view").click();
  await expect(lab).toContainText("Invalid settings");
  await mode.selectOption("2D Graph");
  await page.getByTestId("kernel-workspace-toggle").click();
  await page.getByTestId("kernel-workspace-save").click();
  await page.getByTestId("kernel-workspace-toggle").click();
  await page.reload();
  await page.getByTestId("workspace-nav-graphs").click();
  await page.getByTestId("kernel-workspace-toggle").click();
  await page.getByTestId("kernel-workspace-reopen").click();
  await page.getByTestId("kernel-workspace-toggle").click();
  await mode.selectOption("3D Graph");
  await expect(lab.getByLabel("Linked layout")).toHaveValue("4");
  await expect(lab.getByLabel("Camera azimuth")).toHaveValue("-180");
  await expect(lab.getByLabel("Section point")).toHaveValue("24");
  await page.setViewportSize({ width: 412, height: 850 });
  await expect(lab.getByLabel("Rotatable surface")).toBeVisible();
  expect(errors).toEqual([]);
});

test("GUX-13–18 compare, check a receipt and project a verified derivative",async({page})=>{
  await page.addInitScript(()=>localStorage.setItem("math3d.computeEngines.firstLaunchSeen","1"));
  await page.goto("/");
  await page.getByTestId("workspace-nav-graphs").click();
  const graph=page.getByTestId("graphs-workspace");
  const input=graph.getByTestId("graph2d-math-input");
  await input.fill("f(x) = x^3-3*x+1");
  await input.press("Enter");
  await expect(graph.getByTestId("graph2d-plot").locator("[data-graph2d-path]").first()).toBeVisible();
  const open=async(name:string)=>{
    await graph.getByLabel("Graph toolstrip").selectOption("Panel");
    await graph.getByRole("button",{name,exact:true}).click();
  };
  await open("Calculate · Compare engines");
  const calc=page.getByRole("dialog",{name:"Scientific computation"});
  await calc.getByLabel("Plot command").fill("Plot[x^3-3*x+1,{x,-2,2}]");
  await calc.getByRole("button",{name:/Compare Native/}).click();
  const evidence=calc.getByTestId("graph-evidence");
  await expect(evidence).toContainText("3*x^2-3");
  await expect(evidence).toContainText("1/3 live checks proven");
  await calc.getByText(/Portable evidence/).click();
  await calc.getByText("Show native receipt").click();
  await calc.getByText("Check receipt",{exact:true}).click();
  await expect(evidence).toContainText("(imported)");
  await calc.getByText("Close computation").click();
  await open("Project · Report");
  const report=page.getByTestId("graph2d-report");
  await expect(report.getByTestId("graph-evidence")).toContainText("3*x^2-3");
  await report.getByText("Close Graph Report").click();
  await open("Calculate · Compare engines");
  await calc.getByLabel("Plot command").fill("Plot[x^3-3*x+1,{x,-2,2}]");
  await calc.getByRole("button",{name:"Calculate",exact:true}).click();
  await calc.getByRole("button",{name:"Add editable derivative"}).click();
  await expect(calc).toHaveCount(0);
  await expect(graph.getByLabel("Graph inspector",{exact:true}).getByTestId("graph-evidence")).toContainText("Stale");
});
