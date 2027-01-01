import { clickGeometryControl } from "../helpers/geometryControl";
import { test, expect, type Page } from "@playwright/test";
import assert from "node:assert/strict";

async function start(p: Page) {
  await p.addInitScript(() => localStorage.setItem("math3d.computeEngines.firstLaunchSeen", "1"));
  const errors: string[] = [];
  p.on("pageerror", (error) => {
    errors.push(error.message);
    console.error(error.message.slice(0, 200));
  });
  await p.goto("/", { waitUntil: "domcontentloaded", timeout: 90000 });
  const id = (s: string) => p.getByTestId(s),
    next = id("study-next");
  await id("workspace-nav-geometry").click({ timeout: 60000 });
  const count = async (n: number) =>
    expect(id("geometry-viewer-panel").getByTestId("surface-viewer-canvas-host").first()).toHaveAttribute(
      "data-rendered-mesh-count",
      String(n),
    );
  const advance = async (label?: string) => {
    if (label) await expect(next).toContainText(label);
    await expect(next).toBeEnabled();
    await next.click();
  };
  return {
    id,
    next,
    advance,
    count,
    errors,
    open: () => id("geometry-viewer-studies").click(),
    btn: (s: string) => p.getByRole("button", { name: s, exact: true }),
  };
}
test("B29 Box and Sleeve keep the Next action fixed through Measure and Undo", async ({ page }) => {
  const { id, next, advance, count, errors } = await start(page);
  for (const [tool, path, n] of [
    ["box-study", ["Create & split", "Split & mirror", "Apply mirror"], 4],
    ["sleeve", ["Arrange ring", "Review", "Apply study"], 7],
  ] as const) {
    await id("geometry-viewer-" + tool).click();
    let x: number | undefined;
    for (const action of [...path, "Inspect mathematics", "Undo study"]) {
      await expect(next).toContainText(action);
      if (action === "Split & mirror") {
        const panel = id("geometry-viewport-split-panel");
        await panel.getByRole("button", { name: "¼" }).click();
        await panel.getByLabel("Half to mirror").selectOption("negative");
      }
      if (tool === "box-study" && action === "Undo study") {
        await expect(id("geometry-mirror-difference")).toBeVisible();
        expect(parseFloat(await id("geometry-body-volume").innerText())).toBeCloseTo(0.48, 4);
      }
      if (action === "Inspect mathematics") await count(n);
      const pos = (await next.boundingBox())!.x;
      if (x !== undefined) expect(Math.abs(x - pos)).toBeLessThan(2);
      x = pos;
      await advance(action);
    }
    await count(1);
    await expect(id("geometry-viewer-measurements")).toHaveCount(0);
    await id("geometry-viewer-redo").click();
    await count(n);
    await id("geometry-viewer-undo").click();
    await count(1);
  }
  expect(errors).toEqual([]);
});
test("B29 find a study through Geometry Journey and cancel its preview", async ({ page }) => {
  const { id, count, errors } = await start(page);
  await clickGeometryControl(page, "geometry-journey-browse");
  await page.getByLabel("Find a Geometry task").fill("bent tube");
  await id("geometry-journey")
    .getByRole("button", { name: /Bent tube/ })
    .click();
  await expect(id("study-strip")).toContainText("Bent tube");
  await count(2);
  await id("viewer-study-panel").getByRole("button", { name: "Cancel" }).click();
  await count(1);
  expect(errors).toEqual([]);
});
test("B30 apply, inspect and undo all twenty studies in the main viewer", async ({ page }) => {
  test.setTimeout(360000);
  const { id, advance, count, errors, open } = await start(page);
  await open();
  const choices = page.locator('[data-testid^="study-open-"]');
  await expect(choices).toHaveCount(20);
  const ids = await choices.evaluateAll((buttons) => buttons.map((b) => b.getAttribute("data-testid")!));
  for (const [i, key] of ids.entries())
    await test.step(key, async () => {
      if (i) await open();
      await id(key).click();
      for (let n = 0; n < (key === "study-open-bend" ? 4 : 3); n++) await advance();
      await advance("Apply study");
      await expect(id("geometry-body-area")).toContainText("u²");
      await advance("Inspect mathematics");
      await expect(id("geometry-viewer-measurements").locator("details")).toHaveAttribute("open", "");
      await advance("Undo study");
      await count(1);
    });
  expect(errors).toEqual([]);
});
test("B31 replay a saved bent tube after reload, replace it and undo", async ({ page: p }) => {
  const { id, next, open, advance, count, btn, errors } = await start(p);
  await open();
  const panel = id("viewer-study-panel"),
    browser = id("study-browser");
  const label = (n: string) => panel.getByLabel(n, { exact: true });
  const local = (n: string) => panel.getByRole("button", { name: n, exact: true });
  await id("study-open-bend").click();
  await label("Closed").uncheck();
  assert(await next.isDisabled());
  await label("Closed").check();
  await label("Vertex 1").press("ArrowRight");
  await panel.getByText(/0\.461/).waitFor();
  await advance("Path");
  await advance("Bend");
  await label("Bend angle").fill("");
  assert(await next.isDisabled());
  await btn("Return to Path").click();
  await advance("Bend");
  const dial = id("bend-dial");
  await dial.scrollIntoViewIfNeeded();
  const rect = (await dial.boundingBox())!;
  await p.mouse.move(rect.x + 96, rect.y + 14);
  await p.mouse.down();
  await p.mouse.move(rect.x + 150, rect.y + 36, { steps: 5 });
  await p.mouse.up();
  assert.equal(await label("Bend angle").inputValue(), "45");
  await label("Bend angle").fill("75");
  await panel.getByText("Project checkpoint", { exact: true }).click();
  await label("Checkpoint name").fill("Elbow");
  await local("Save checkpoint").click();
  await advance("Compare");
  await advance("Review");
  await advance("Apply study");
  await count(2);
  const original = await id("geometry-body-volume").innerText();
  await btn("Exit focus").click();
  await id("projects-toggle").click();
  const projects = id("project-explorer-panel"),
    project = (n: string) => projects.getByTestId("project-" + n);
  await project("new-geometry-mesh").click();
  await project("title").fill("B31 elbow");
  await project("save").click();
  await project("message").filter({ hasText: "Saved" }).waitFor({ timeout: 30000 });
  await p.reload();
  if (await btn("Exit focus").isVisible()) await btn("Exit focus").click();
  await id("projects-toggle").click();
  await project("view-saved").click();
  await project("restore-saved").click();
  await project("import-open").click();
  await id("project-geometry-editor").waitFor();
  await id("workspace-nav-geometry").click();
  await count(2);
  await open();
  await browser.getByRole("button", { name: /Replay Elbow/ }).click();
  assert.equal(await label("Bend angle").inputValue(), "75");
  await count(3);
  await local("Cancel").click();
  await count(2);
  await open();
  await browser.getByRole("button", { name: "Edit result" }).click();
  await label("Wall").fill("0.15");
  for (let s of ["Path", "Bend", "Compare", "Review", "Replace result"]) await advance(s);
  await count(2);
  assert.notEqual(await id("geometry-body-volume").innerText(), original);
  await advance("Inspect mathematics");
  await advance("Undo study");
  await count(2);
  await open();
  await browser.getByRole("button", { name: "Edit result" }).click();
  assert.equal(await label("Wall").inputValue(), "0.1");
  expect(errors).toEqual([]);
});
test("B32–B34 drag the path, inspect first contact, plot and restore a linked pair", async ({ page }) => {
  test.setTimeout(240000);
  const { id, next, open, advance, count, btn, errors } = await start(page);
  const panel = id("viewer-study-panel"),
    label = (name: string) => panel.getByLabel(name, { exact: true });
  await open();
  await id("study-open-bend").click();
  await advance("Path");
  await label("Inlet length handle").press("ArrowRight");
  await expect(label("Inlet length")).toHaveValue("1.05");
  const handle = label("Outlet length handle");
  await handle.scrollIntoViewIfNeeded();
  const box = (await handle.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2 + 13, { steps: 3 });
  await page.mouse.up();
  expect(Number(await label("Outlet length").inputValue())).toBeGreaterThan(1);
  await label("Outlet length").fill("1");
  await label("Bend radius").fill("0.2");
  await expect(next).toBeDisabled();
  await label("Bend radius").fill("1.3");
  await advance("Bend");
  await label("Stop distance").fill("2");
  await expect(id("section-minimum")).toContainText("-0.3");
  await panel.getByRole("button", { name: /First contact/ }).click();
  await expect(id("section-reading")).toContainText("minimum wall 0.1");
  await advance("Compare");
  await btn("Keep A and edit B").click();
  await count(3);
  await label("Wall B").fill("0.15");
  await label("Bend radius B").fill("1.6");
  await expect(id("tube-a-wall")).toHaveText("0.1");
  await expect(id("tube-b-wall")).toHaveText("0.15");
  await label("Link Bend radius").check();
  await expect(id("tube-a-radius")).toHaveText("1.6");
  const threshold = panel.getByRole("button", { name: /Locate A threshold/ });
  await expect(threshold).toBeVisible();
  await threshold.click();
  await expect(id("tube-station")).toContainText(/Section (?!50%)\d/);
  await expect(id("tube-comparison-station-reading")).toContainText(/A .* u · B .* u/);
  await btn("Plot both in Graph").click();
  await expect(panel).toContainText("Added A and B to Graph.");
  await label("Comparison metric").selectOption("volume");
  await btn("Plot both in Graph").click();
  await expect(panel).toContainText("Added A and B to Graph.");
  const old = await id("tube-b-volume").innerText();
  await advance("Review");
  await advance("Apply study");
  await count(3);
  await btn("Exit focus").click();
  await id("projects-toggle").click();
  const project = (n: string) => id("project-explorer-panel").getByTestId("project-" + n);
  await project("new-geometry-mesh").click();
  await project("title").fill("Linked bends");
  await project("save").click();
  await project("message").filter({ hasText: "Saved" }).waitFor();
  await page.reload();
  await id("projects-toggle").click();
  await project("view-saved").click();
  await project("restore-saved").click();
  await project("import-open").click();
  await id("project-geometry-editor").waitFor();
  await id("workspace-nav-geometry").click();
  await count(3);
  const edit = async () => {
    await open();
    await id("study-browser").getByRole("button", { name: "Edit result" }).click();
    for (const action of ["Path", "Bend", "Compare"]) await advance(action);
    await expect(label("Link Bend radius")).toBeChecked();
    await expect(id("tube-b-volume")).toHaveText(old);
    await expect(threshold).toBeVisible();
    await expect(label("Comparison metric")).toHaveValue("volume");
    await expect(id("tube-comparison-station-reading")).toContainText("B − A");
  };
  await edit();
  await label("Bend radius B").fill("1.9");
  await expect(id("tube-a-radius")).toHaveText("1.9");
  await advance("Review");
  await advance("Replace result");
  await count(3);
  await advance("Inspect mathematics");
  await advance("Undo study");
  await count(3);
  await edit();
  await expect(id("tube-a-radius")).toHaveText("1.6");
  expect(errors).toEqual([]);
});

test("B35–B37 route past a box, refresh a linked pair and return from Graph after reload", async ({
  page,
}) => {
  test.setTimeout(280000);
  const { id, open, advance, btn, errors, count } = await start(page);
  const panel = id("viewer-study-panel"),
    label = (s: string) => panel.getByLabel(s, { exact: true });
  await open();
  await id("study-open-bend").click();
  await advance("Path");
  await btn("Add second bend").click();
  await label("Connector handle").press("ArrowRight");
  await expect(label("Connector")).toHaveValue("1.05");
  await label("First join handle").press("ArrowRight");
  await btn("Lock outlet").click();
  await label("Bend radius").fill("1.45");
  await expect(label("Connector")).toHaveValue("0.95");
  await btn("Unlock outlet").click();
  await advance("Bend");
  await label("Obstacle").selectOption({ index: 1 });
  await label("Required gap").fill("2");
  await expect(id("scene-gap")).toContainText("Gap reached");
  await panel.getByRole("button", { name: /First gap threshold/ }).click();
  await label("Origin X").fill("7");
  await label("Required gap").fill("0.2");
  await expect(id("scene-gap")).toContainText("Verified lower bound");
  await advance("Compare");
  await btn("Keep A and edit B").click();
  await btn("Plot both in Graph").click();
  await expect(id("tube-link-state")).toContainText("current");
  await label("Bend radius B").fill("1.8");
  await expect(id("tube-link-state")).toContainText("Stale");
  await btn("Refresh both in Graph").click();
  await expect(id("tube-link-state")).toContainText("current");
  const chart = label("A and B against normalized path distance");
  await chart.press("Home");
  await btn("Open station in Graph").click();
  await expect(id("tube-graph-link").getByRole("slider")).toHaveValue("0");
  await btn("Show section in Geometry").click();
  await chart.scrollIntoViewIfNeeded();
  const interpolated = await chart.evaluate((element) => {
    const svg = element as SVGSVGElement;
    const point = svg.createSVGPoint();
    point.x = 56 + 214 * .5185;
    point.y = 50;
    const screen = point.matrixTransform(svg.getScreenCTM()!);
    return { x: screen.x, y: screen.y };
  });
  await page.mouse.click(interpolated.x, interpolated.y);
  await expect(id("tube-station")).toContainText(/Section 5[01]/);
  await chart.press("ArrowRight");
  await expect(id("tube-comparison-station-reading")).toContainText("interpolated");
  await btn("Open nearest sampled station in Graph").click();
  await id("tube-graph-link").getByRole("slider").fill("12");
  await btn("Show section in Geometry").click();
  await expect(id("tube-station")).toContainText("30%");
  await advance("Review");
  await advance("Apply study");
  await count(3);
  await btn("Exit focus").click();
  await id("projects-toggle").click();
  const project = (n: string) => id("project-explorer-panel").getByTestId("project-" + n);
  await project("new").click();
  await project("title").fill("Routed tube");
  await project("save").click();
  await project("message").filter({ hasText: "Saved" }).waitFor();
  await page.reload();
  await id("projects-toggle").click();
  await project("view-saved").click();
  await project("restore-saved").click();
  await project("import-open").click();
  await id("project-geometry-editor").waitFor();
  await id("workspace-nav-geometry").click();
  await open();
  await id("study-browser").getByRole("button", { name: "Edit result" }).click();
  await advance("Path");
  await expect(label("Second angle (°)")).toHaveValue("90");
  await advance("Bend");
  await expect(label("Origin X")).toHaveValue("7");
  await advance("Compare");
  await expect(id("tube-link-state")).toContainText("current");
  await expect(id("tube-station")).toContainText("30%");
  await label("Wall B").fill("0.15");
  await advance("Review");
  await advance("Replace result");
  await advance("Inspect mathematics");
  await advance("Undo study");
  await count(3);
  expect(errors).toEqual([]);
});

test("B38–B40 multi-object routing, evidence export, stale scene and offline recheck", async ({ page }) => {
  test.setTimeout(300000);
  const { id, open, advance, count, btn, errors } = await start(page);
  const panel = id("viewer-study-panel"),
    label = (s: string) => panel.getByLabel(s, { exact: true });
  await open();
  await id("study-open-vase").click();
  for (let i = 0; i < 3; i++) await advance();
  await advance("Apply study");
  await count(2);
  await open();
  await id("study-open-bend").click();
  await advance("Path");
  await btn("Add second bend").click();
  await advance("Bend");
  await label("Obstacle").selectOption({ index: 1 });
  await label("Add obstacle").selectOption({ index: 1 });
  await label("Required gap 2").fill("25");
  await id("route-obstacle-1").click();
  await expect(label("Section station")).toHaveValue("0");
  await label("Required gap 2").fill("0.3");
  await label("Origin X").fill("6.4");
  await label("Origin Z").fill("0.6");
  await expect(id("scene-gap")).toContainText("Gap reached");
  await expect(id("route-obstacle-1")).toContainText("4.368");
  await panel.getByText("Find alternate routes", { exact: true }).click();
  await btn("Find two routes").click();
  const choices = id("route-options");
  await choices.waitFor({ timeout: 90000 });
  const first = choices.getByRole("button", { name: /Shortest checked route/ });
  await expect(first).toContainText("6.458");
  await expect(choices).toContainText("7.041");
  await first.click();
  await expect(id("scene-gap")).toContainText("Verified lower bound");
  await expect(first).toHaveAttribute("aria-pressed", "true");
  await btn("Restore original route").click();
  await expect(id("scene-gap")).toContainText("Gap reached");
  await expect(label("Bend angle")).toHaveValue("90");
  await choices.getByRole("button", { name: /Most spare clearance/ }).click();
  await advance("Compare");
  await advance("Review");
  const report = id("route-review");
  await expect(report).toContainText("Clearance verified");
  await expect(report.getByRole("img")).toHaveCount(3);
  for (const [name, file] of [
    ["Export stations CSV", "route-stations.csv"],
    ["Export review JSON", "route-review.json"],
  ]) {
    const ready = page.waitForEvent("download");
    await btn(name).click();
    const download = await ready;
    expect(download.suggestedFilename()).toBe(file);
    const stream = await download.createReadStream();
    let text = "";
    for await (const chunk of stream) text += chunk.toString();
    if (file.endsWith(".csv")) expect(text.trim().split("\n")).toHaveLength(83);
    else expect(JSON.parse(text).review.checks).toHaveLength(2);
  }
  await panel.getByText("Project checkpoint", { exact: true }).click();
  await label("Checkpoint name").fill("Checked route");
  await btn("Save checkpoint").click();
  await advance("Apply study");
  await count(3);
  await advance("Inspect mathematics");
  await advance("Undo study");
  await count(2);
  await btn("Exit focus").click();
  await id("projects-toggle").click();
  const project = (n: string) => id("project-explorer-panel").getByTestId("project-" + n);
  await project("new-geometry-mesh").click();
  await project("title").fill("Assembly checks");
  await project("save").click();
  await project("message").filter({ hasText: "Saved" }).waitFor();
  await page.reload();
  await id("projects-toggle").click();
  await project("view-saved").click();
  await project("restore-saved").click();
  await project("import-open").click();
  await id("project-geometry-editor").waitFor();
  await id("project-geometry-object").selectOption({ index: 0 });
  await id("project-geometry-param-width").fill("1.73");
  await id("workspace-nav-geometry").click();
  await open();
  await expect(id("saved-route")).toContainText("Stale");
  await btn("Recheck route").click();
  await expect(id("previous-review")).toContainText("Rechecked as a copy");
  await panel.getByRole("button", { name: "All studies", exact: true }).click();
  await expect(id("saved-route")).toContainText("Stale");
  expect(errors).toEqual([]);
});

test("B41–B43 connect two boxes, inspect a spatial bend, move and undo after offline reopen", async ({
  page,
}) => {
  test.setTimeout(300000);
  const { id, open, advance, count, btn, errors, next } = await start(page);
  const panel = id("viewer-study-panel"),
    browser = id("study-browser");
  await id("geometry-viewer-box-study").click();
  await advance("Create & split");
  await btn("Close Split body").click();
  await count(2);
  await open();
  await id("route-ports").click();
  await expect(next).toBeDisabled();
  for (const [i, name] of ["Inlet", "Outlet"].entries()) {
    await panel.getByText("By triangle ID").nth(i).click();
    await panel.getByLabel(name + " part").selectOption({ index: i });
    await panel.getByLabel(name + " triangle").fill("8");
    await btn("Use " + name.toLowerCase()).click();
  }
  await advance("Waypoint");
  const section = panel.getByLabel("XY waypoint");
  await panel.getByRole("button", { name: "XY", exact: true }).click();
  await section.scrollIntoViewIfNeeded();
  const box = (await section.boundingBox())!;
  await page.mouse.move(box.x + box.width * 0.5, box.y + box.height * 0.5);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.5, box.y + box.height * 0.32, { steps: 3 });
  await page.mouse.up();
  await expect(panel.getByLabel("Waypoint Y")).not.toHaveValue("0");
  await advance("Section");
  await panel.getByLabel(/Section station/).fill("0.7");
  await advance("Review");
  await expect(panel.getByRole("img")).toHaveCount(2);
  await advance("Apply study");
  await count(3);
  const original = await id("geometry-body-volume").innerText();
  await btn("Exit focus").click();
  await id("projects-toggle").click();
  const project = (n: string) => id("project-explorer-panel").getByTestId("project-" + n);
  await project("new-geometry-mesh").click();
  await project("title").fill("Connected boxes");
  await project("save").click();
  await project("message").filter({ hasText: "Saved" }).waitFor();
  await page.reload();
  await id("projects-toggle").click();
  await project("view-saved").click();
  await project("restore-saved").click();
  await project("import-open").click();
  await id("project-geometry-editor").waitFor();
  await id("workspace-nav-geometry").click();
  await count(3);
  await open();
  await expect(browser).toContainText("Port references current");
  const preview = async () => {
    await browser.getByText("Move connected part").click();
    await browser.getByLabel("Move Y").fill("0.4");
    await btn("Preview move and repair").click();
    await expect(panel.locator("svg polyline")).toHaveCount(4);
  };
  await preview();
  await panel.getByRole("button", { name: "Cancel" }).click();
  await count(3);
  await open();
  await preview();
  await advance("Replace result");
  await count(3);
  expect(await id("geometry-body-volume").innerText()).not.toBe(original);
  await advance("Inspect mathematics");
  await advance("Undo study");
  await count(3);
  await open();
  await expect(browser).toContainText("Port references current");
  await btn("Close Geometry studies").click();
  await id("geometry-viewer-redo").click();
  await count(3);
  await open();
  await expect(browser).toContainText("Port references current");
  expect(errors).toEqual([]);
});

test("B41 pick a face directly on the rendered part and reverse its normal", async ({ page }) => {
  const { id, open, btn, errors } = await start(page);
  await open();
  await id("route-ports").click();
  const panel = id("viewer-study-panel");
  await btn("Pick inlet").click();
  const host = id("geometry-viewer-panel").getByTestId("surface-viewer-canvas-host").first();
  const box = (await host.boundingBox())!;
  await host.click({ position: { x: box.width * 0.52, y: box.height * 0.52 } });
  const normal = panel.getByText(/Normal \(/).first();
  await expect(normal).toBeVisible();
  const original = await normal.innerText();
  await btn("Flip normal").click();
  expect(await normal.innerText()).not.toBe(original);
  expect(errors).toEqual([]);
});

test("B44 Geometry and Mesh share a body and return to the original view", async ({ page }) => {
  const { id, errors, count } = await start(page);
  const strip = id("mesh-flow");
  await id("geometry-mesh-flow").click();
  await expect(strip).toBeVisible();
  await expect(id("flow-summary")).toContainText("12 triangles");
  const before = await id("flow-summary").innerText();
  await strip.getByRole("button", { name: "Mesh", exact: true }).click();
  await expect(strip).toHaveAttribute("data-step", "mesh");
  await expect(
    id("surface-primary-viewer").getByTestId("surface-viewer-canvas-host").first(),
  ).toHaveAttribute("data-rendered-mesh-count", "1");
  expect(await id("flow-summary").innerText()).toBe(before);
  await strip.getByRole("button", { name: "Geometry", exact: true }).click();
  await count(1);
  await expect(strip).toHaveAttribute("data-step", "geometry");
  expect(errors).toEqual([]);
});
test("B45 inspect a patch, preview and cancel a local refinement", async ({ page }) => {
  // Check the actual wireframe draw. A stale GPU index can survive even
  // when the CPU face count, pick results and selection overlay are correct.
  await page.addInitScript(() => {
    const proto = WebGL2RenderingContext.prototype;
    const draw = proto.drawElements;
    proto.drawElements = function (mode, count, type, offset) {
      if (
        mode === this.LINES &&
        this.canvas instanceof HTMLCanvasElement &&
        (count === 72 || count === 180)
      ) {
        this.canvas.dataset.wireIndices = String(count);
      }
      return draw.call(this, mode, count, type, offset);
    };
  });
  const wire = (faces: number) =>
    expect(
      page
        .getByTestId("surface-primary-viewer")
        .locator(`canvas[data-wire-indices="${faces * 6}"]`)
        .first(),
    ).toBeVisible();
  const { id, errors, count } = await start(page);
  await id("geometry-mesh-flow").click();
  await id("flow-next").click();
  const panel = id("flow-patch");
  await expect(panel).toContainText("0 boundary edges");
  await wire(12);
  await panel.getByLabel("Source triangle").fill("3");
  await panel.getByLabel("Include edge neighbors").check();
  await id("flow-next").click();
  await expect(id("flow-delta")).toContainText("12 → 30");
  await wire(30);
  await panel.getByRole("button", { name: "Cancel refinement" }).click();
  await expect(id("flow-delta")).toHaveCount(0);
  await wire(12);
  await expect(panel.getByLabel("Source triangle")).toHaveValue("3");
  await page.getByRole("button", { name: "Close workflow" }).click();
  await count(1);
  expect(errors).toEqual([]);
});

test("B46 save from Mesh, reopen the patch, compare, apply one linked copy and undo / redo", async ({
  page,
}) => {
  test.setTimeout(240000);
  const { id, count, errors, btn } = await start(page);
  await id("geometry-mesh-flow").click();
  await id("flow-next").click();
  const panel = id("flow-patch");
  await panel.getByLabel("Source triangle").fill("5");
  await id("flow-next").click();
  await expect(id("flow-delta")).toContainText("12 → 18");
  await expect(id("app-status-bar")).toContainText("18 faces");
  await id("projects-toggle").click();
  const project = (n: string) => id("project-explorer-panel").getByTestId("project-" + n);
  await project("new-geometry-mesh").click();
  await project("title").fill("B46 refined box");
  await project("save").click();
  await project("message").filter({ hasText: "Saved" }).waitFor();
  await page.reload();
  await id("projects-toggle").click();
  await project("view-saved").click();
  await project("restore-saved").click();
  await project("import-open").click();
  await id("project-geometry-editor").waitFor();
  await count(1);
  await expect(id("flow-next")).toContainText("Resume in Mesh");
  await id("flow-next").click();
  await expect(id("flow-delta")).toContainText("12 → 18");
  await expect(id("app-status-bar")).toContainText("18 faces");
  await btn("Cancel refinement").click();
  await expect(panel.getByLabel("Source triangle")).toHaveValue("5");
  await id("flow-next").click();
  await id("flow-next").click();
  await expect(id("flow-compare")).toContainText("18 triangles");
  await count(1);
  await id("flow-compare").getByLabel("Show refined edges").uncheck();
  await btn("Apply linked copy").click();
  await count(2);
  await id("geometry-viewer-undo").click();
  await count(1);
  await id("geometry-viewer-redo").click();
  await count(2);
  expect(errors).toEqual([]);
});

test("B47 Analysis inspects the visible refinement and returns without committing it", async ({ page }) => {
  const { id, errors, count } = await start(page);
  await id("geometry-mesh-flow").click();
  const step = (name: string) => id("mesh-flow").getByRole("button", { name, exact: true });
  await expect(step("Analysis")).toBeDisabled();
  await step("Mesh").click();
  await id("flow-patch").getByLabel("Source triangle").fill("5");
  await id("flow-next").click();
  await step("Analysis").click();
  const report = id("flow-analysis");
  await expect(report).toContainText("18 triangles");
  await expect(report).toContainText("0 physical boundary edges");
  await expect(report).toContainText("9.44");
  await expect(report).toContainText("1.92");
  await expect(id("analysis-parent")).toContainText("source 5");
  await report.getByRole("button", { name: "Find smallest angle" }).click();
  const triangle = await id("analysis-parent").innerText();
  await step("Mesh").click();
  await expect(id("flow-delta")).toContainText(triangle);
  await step("Analysis").click();
  await id("flow-next").click();
  await expect(id("flow-compare")).toContainText("18 triangles");
  await count(1);
  expect(errors).toEqual([]);
});

test("B48–B49 trace a tube bend, reopen Analysis offline and refresh only the repaired connection", async ({
  page,
}) => {
  test.setTimeout(300000);
  const { id, open, advance, count, btn, errors } = await start(page);
  const panel = id("viewer-study-panel");
  await id("geometry-viewer-box-study").click();
  await advance("Create & split");
  await btn("Close Split body").click();
  await open();
  await id("route-ports").click();
  for (const [i, name] of ["Inlet", "Outlet"].entries()) {
    await panel.getByText("By triangle ID").nth(i).click();
    await panel.getByLabel(name + " part").selectOption({ index: i });
    await panel.getByLabel(name + " triangle").fill("8");
    await btn("Use " + name.toLowerCase()).click();
  }
  await advance("Waypoint");
  await advance("Section");
  await advance("Review");
  await advance("Apply study");
  await count(3);
  await id("geometry-mesh-flow").click();
  await id("flow-next").click();
  await id("flow-patch").getByLabel("Source triangle").fill("27");
  await id("flow-next").click();
  await id("mesh-flow").getByRole("button", { name: "Analysis", exact: true }).click();
  const analysis = id("route-analysis");
  await expect(analysis).toContainText("Mesh − ideal");
  await analysis.getByRole("button", { name: /Straight/ }).click();
  await expect(id("route-station")).toContainText("Centerline κ = 0 ");
  await analysis.getByRole("button", { name: /Bend/ }).click();
  await expect(id("route-station")).toContainText("Bend");
  const parent = await id("analysis-parent").innerText();
  const length = async () => Number((await analysis.getByText(/^Length \d+(?:\.\d+)?(?:e[+-]?\d+)? u$/).innerText()).split(" ")[1]);
  const initialLength = await length();
  const section = await id("route-station").innerText();
  await page.setViewportSize({ width: 1550, height: 1120 });
  await id("mesh-flow").getByLabel("Wireframe").uncheck();
  await page.mouse.move(20, 25);
  await page.screenshot({ path: test.info().outputPath("bend49.png") });
  const distance = async () =>
    Number((await id("surface-primary-viewer").getAttribute("data-camera-distance")) ?? NaN);
  await expect.poll(distance).toBeGreaterThan(1);
  await btn("Focus section").click();
  await expect.poll(distance).toBeLessThan(1);
  const closeup = await distance();
  await page.screenshot({ path: test.info().outputPath("closeup49.png") });
  await id("projects-toggle").click();
  const project = (n: string) => id("project-explorer-panel").getByTestId("project-" + n);
  await project("new-geometry-mesh").click();
  await project("title").fill("B49 Tube analysis");
  await project("save").click();
  await project("message").filter({ hasText: "Saved" }).waitFor();
  await page.reload();
  await page.context().setOffline(true);
  await id("projects-toggle").click();
  await project("view-saved").click();
  await project("restore-saved").click();
  await project("import-open").click();
  await id("project-geometry-editor").waitFor();
  await expect(id("flow-next")).toContainText("Resume Analysis");
  await id("flow-next").click();
  await expect(id("analysis-parent")).toHaveText(parent);
  await expect(id("mesh-flow").getByLabel("Wireframe")).not.toBeChecked();
  await expect.poll(distance).toBeCloseTo(closeup, 4);
  await expect(id("route-station")).toHaveText(section, { useInnerText: true });
  await id("mesh-flow").getByRole("button", { name: "Mesh", exact: true }).click();
  await expect(id("flow-delta")).toContainText(parent);
  await id("flow-next").click();
  await open();
  const browser = id("study-browser");
  await browser.getByText("Move connected part").click();
  await browser.getByLabel("Move Y").fill("0.4");
  await btn("Preview move and repair").click();
  await advance("Replace result");
  await count(3);
  await page.keyboard.press("Escape");
  await expect(id("mesh-flow")).toContainText("stale");
  await expect(btn("Keep preview as separate branch")).toBeVisible();
  await id("refresh-analysis").click();
  await expect(id("route-station")).toContainText("Bend");
  // Translating the parallel ports sideways changes the straight span. The
  // first quarter circle and its station keep their original arc lengths.
  const span = initialLength - 2 * 0.5 - (Math.PI - 4) * 0.18;
  expect(await length()).toBeCloseTo(initialLength + Math.hypot(span, 0.4) - span, 4);
  await expect(id("route-station")).toHaveText(section, { useInnerText: true });
  await id("flow-next").click();
  await count(3);
  await page.context().setOffline(false);
  expect(errors).toEqual([]);
});

async function openNativePatch(page: Page) {
  await page.setViewportSize({ width: 1600, height: 992 });
  const study = await start(page);
  const { id } = study,
    flow = id("mesh-flow"),
    viewport = id("surface-primary-viewer");
  const nav = (name: string) => flow.getByRole("button", { name, exact: true }).click();
  await id("geometry-mesh-flow").click();
  await id("flow-next").click();
  await flow.getByLabel("Source triangle").fill("5");
  await id("flow-next").click();
  await expect(id("flow-delta")).toContainText("18 triangles");
  await nav("Full workspace");
  await expect(viewport).toHaveAttribute("data-study-document", /^math3d:mesh:/);
  await expect(viewport).toHaveAttribute("data-study-count", "18");
  await expect(viewport).toHaveAttribute("data-study-face", "7");
  await expect(id("mesh-workspace-left-tab-operations")).toHaveAttribute("aria-pressed", "true");
  return { ...study, nav, flow, viewport };
}
test("B51 switch viewers, discard a native edit, then keep a separate Geometry body and undo", async ({
  page,
}) => {
  const { id, nav, flow, viewport, btn, count, errors } = await openNativePatch(page);
  await btn("Apply").click();
  await expect(id("mesh-edit-choice")).toContainText("20 triangles");
  await nav("Discard Mesh edits");
  await expect(flow).toHaveAttribute("data-viewer", "guided");
  await expect(id("flow-delta")).toContainText("12 → 18 triangles");
  await nav("Full workspace");
  await expect(viewport).toHaveAttribute("data-study-face", "7");
  await btn("Apply").click();
  await expect(id("mesh-edit-choice")).toContainText("20 triangles");
  await nav("Continue with copy");
  await expect(flow).toHaveAttribute("data-viewer", "guided");
  await expect(flow).toContainText("Mesh edit");
  await nav("Geometry");
  await count(2);
  await id("geometry-viewer-undo").click();
  await count(1);
  expect(errors).toEqual([]);
});
test("B52 Analyze the active preview in Mesh, share results and preserve the inspection across viewers", async ({
  page,
}) => {
  const { id, nav, flow, viewport, errors } = await openNativePatch(page);
  await nav("Analysis");
  await expect(viewport).toHaveAttribute("data-study-tab", "analyze");
  await expect(page.getByRole("button", { name: /^Differential geometry Derivatives/ })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(page.getByText("Mean curvature H", { exact: true }).first()).toBeVisible();
  await expect(id("flow-native-results")).toHaveText("Results synced", { timeout: 30000 });
  await page.mouse.move(30, 40);
  await page.screenshot({ path: test.info().outputPath("analysis52.png") });
  await id("surface-analysis-legacy-tools").locator("summary").first().click();
  await expect(id("mesh-analyze-taxonomy")).toBeVisible();
  await expect(id("mesh-analysis-nav-mesh-quality")).toBeVisible();
  await nav("Guided");
  await expect(id("analysis-origin")).toHaveText("Full workspace results");
  await expect(id("flow-analysis")).toContainText("9.44");
  await expect(id("analysis-parent")).toContainText("Triangle 7 → source 5");
  await flow.getByLabel("Inspect triangle").fill("3");
  await nav("Full workspace");
  await expect(viewport).toHaveAttribute("data-study-face", "3");
  await id("mesh-workspace-left-tab-operations").click();
  await expect(flow).toHaveAttribute("data-step", "mesh");
  await id("mesh-workspace-left-tab-analyze").click();
  await expect(flow).toHaveAttribute("data-step", "analysis");
  await nav("Guided");
  await expect(id("analysis-parent")).toContainText("Triangle 3 → source");
  expect(errors).toEqual([]);
});
test("B51 restore the previous Mesh document and carry native face IDs into Guided", async ({ page }) => {
  const { id, errors } = await start(page);
  await id("workspace-nav-mesh").click();
  await page.getByRole("button", { name: "Mesh tools", exact: true }).first().click();
  await id("mesh-workspace-left-tab-operations").click();
  const summary = id("mesh-workspace-source-summary");
  await expect(summary).toContainText("faces");
  const prior = await summary.innerText();
  await id("workspace-nav-geometry").click();
  await id("geometry-mesh-flow").click();
  await id("flow-next").click();
  const flow = id("mesh-flow"),
    nav = (name: string) => flow.getByRole("button", { name, exact: true }).click();
  await nav("Full workspace");
  await expect(id("surface-primary-viewer")).toHaveAttribute("data-study-count", "12");
  await id("mesh-workspace-left-tab-topology").click();
  await page.getByText("Advanced IDs", { exact: true }).first().click();
  await page.getByLabel("Advanced face id", { exact: true }).first().fill("5");
  await nav("Guided");
  await expect(flow.getByLabel("Source triangle")).toHaveValue("5");
  await nav("Full workspace");
  await id("flow-next").click();
  await expect(id("surface-primary-viewer")).toHaveAttribute("data-study-count", "18");
  await expect(id("surface-primary-viewer")).toHaveAttribute("data-study-face", "7");
  await nav("Geometry");
  await nav("Close workflow");
  await page.getByRole("button", { name: "Exit focus", exact: true }).click();
  await id("workspace-nav-mesh").click();
  await page.getByRole("button", { name: "Mesh tools", exact: true }).first().click();
  await id("mesh-workspace-left-tab-operations").click();
  await expect(summary).toHaveText(prior, { useInnerText: true });
  expect(errors).toEqual([]);
});

test("B53 switch Geometry layouts during box, split and mirror without an extra edit", async ({ page }) => {
  await page.setViewportSize({ width: 1720, height: 1040 });
  const { id, errors, count, advance } = await start(page);
  const view = id("geometry-study-viewer");
  const swap = async (full: boolean) => {
    await view.getByRole("button", { name: full ? "Full workspace" : "Guided", exact: true }).click();
    await expect(view).toHaveAttribute("data-viewer", full ? "full" : "guided");
    await expect(id("geometry-left-panel")).toBeVisible({ visible: full });
    await expect(id("geometry-right-panel")).toBeVisible({ visible: full });
  };
  await id("geometry-viewer-box-study").click();
  const width = id("geometry-box-study").getByLabel("Width");
  await width.fill("2");
  await swap(true);
  await expect(width).toHaveValue("2");
  await advance("Create & split");
  const panel = id("geometry-viewport-split-panel");
  await panel.getByRole("button", { name: "¼" }).click();
  await panel.getByLabel("Half to mirror").selectOption("negative");
  await swap(false);
  await expect(panel.getByLabel("Half to mirror")).toHaveValue("negative");
  await page.mouse.move(10, 10);
  await page.screenshot({ path: test.info().outputPath("geometry-guided.png") });
  await swap(true);
  await expect(panel.getByLabel("Half to mirror")).toHaveValue("negative");
  await page.mouse.move(10, 10);
  await page.screenshot({ path: test.info().outputPath("geometry-full.png") });
  await advance("Split & mirror");
  await swap(false);
  await advance("Apply mirror");
  await count(4);
  await advance("Inspect mathematics");
  expect(parseFloat(await id("geometry-body-volume").innerText())).toBeCloseTo(0.6, 4);
  await advance("Undo study");
  await count(1);
  expect(errors).toEqual([]);
});

test("B54 revise a Geometry dimension, keep an independent branch and refresh the selected patch", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1720, height: 1040 });
  const { id, errors, count } = await start(page);
  await id("geometry-mesh-flow").click();
  const panel = id("mesh-flow"),
    nav = (name: string) => panel.getByRole("button", { name, exact: true }).click();
  await nav("Full workspace");
  await id("flow-next").click();
  await panel.getByLabel("Source triangle").fill("5");
  await id("flow-next").click();
  await nav("Analysis");
  await expect(id("analysis-parent")).toHaveText("Triangle 7 → source 5");
  await nav("Geometry");
  await expect(panel).toHaveAttribute("data-viewer", "full");
  await clickGeometryControl(page, "geometry-professional-panel-object");
  const width = id("geometry-object-param-width");
  await width.fill("2");
  await width.press("Tab");
  await expect(id("flow-revision")).toContainText("Mesh and Analysis are stale");
  await expect(id("flow-next")).toBeDisabled();
  await expect(id("flow-compare")).toHaveCount(0);
  await nav("Keep branch and refresh");
  await expect(id("flow-compare")).toContainText("9.44 → 11.2");
  await count(2);
  await nav("Analysis");
  await expect(id("analysis-parent")).toHaveText("Triangle 7 → source 5");
  await expect(id("flow-analysis")).toContainText("11.2");
  await nav("Geometry");
  await nav("Apply linked copy");
  await count(3);
  await id("geometry-viewer-undo").click();
  await count(2);
  expect(errors).toEqual([]);
});

async function reopenOffline(page: Page, title: string) {
  const id = (s: string) => page.getByTestId(s);
  const project = (n: string) => id("project-explorer-panel").getByTestId("project-" + n);
  await id("projects-toggle").click();
  await project("new-geometry-mesh").click();
  await project("title").fill(title);
  await project("save").click();
  await project("message").filter({ hasText: "Saved" }).waitFor();
  await page.reload();
  await page.context().setOffline(true);
  await id("projects-toggle").click();
  await project("view-saved").click();
  await project("restore-saved").click();
  await project("import-open").click();
  await id("project-geometry-editor").waitFor();
}
test("B55 recover unapplied native topology edits offline, keep, undo and redo", async ({ page }) => {
  const { id, nav, flow, btn, count, errors } = await openNativePatch(page);
  await btn("Apply").click();
  await expect(id("mesh-edit-choice")).toContainText("20 triangles");
  await reopenOffline(page, "B55 pending Mesh edits");
  await expect(id("flow-next")).toContainText("Resume Mesh edits");
  await expect(flow).toHaveAttribute("data-viewer", "guided");
  await expect(id("flow-next")).toBeEnabled();
  await id("flow-next").click();
  await expect(id("mesh-edit-choice")).toContainText("20 triangles");
  await nav("Continue with copy");
  await nav("Geometry");
  await count(2);
  await id("geometry-viewer-undo").click();
  await count(1);
  await expect(id("flow-next")).toContainText("Resume Mesh edits");
  await id("geometry-viewer-redo").click();
  await count(2);
  await expect(flow).toHaveCount(0);
  expect(errors).toEqual([]);
});
test("B55 restore full Geometry and full Analysis, undo linked copy back to exact inspected triangle", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1720, height: 1040 });
  const { id, count, errors } = await start(page);
  const flow = id("mesh-flow"),
    nav = (name: string) => flow.getByRole("button", { name, exact: true }).click();
  await id("geometry-mesh-flow").click();
  await nav("Full workspace");
  await nav("Mesh");
  await flow.getByLabel("Source triangle").fill("5");
  await id("flow-next").click();
  await nav("Analysis");
  await flow.getByLabel("Inspect triangle").fill("3");
  await nav("Full workspace");
  await expect(id("flow-native-results")).toHaveText("Results synced");
  await reopenOffline(page, "B55 full Geometry analysis");
  await expect(flow).toHaveAttribute("data-viewer", "full");
  await expect(id("flow-next")).toContainText("Resume Analysis");
  await id("flow-next").click();
  await expect(id("surface-primary-viewer")).toHaveAttribute("data-study-face", "3");
  await expect(id("surface-primary-viewer")).toHaveAttribute("data-study-tab", "analyze");
  await nav("Geometry");
  await expect(flow).toHaveAttribute("data-viewer", "full");
  await id("flow-compare").getByLabel("Show refined edges").uncheck();
  await nav("Apply linked copy");
  await count(2);
  await id("geometry-viewer-undo").click();
  await count(1);
  await expect(id("flow-compare").getByLabel("Show refined edges")).not.toBeChecked();
  await nav("Analysis");
  await expect(id("surface-primary-viewer")).toHaveAttribute("data-study-face", "3");
  await nav("Geometry");
  await id("geometry-viewer-redo").click();
  await count(2);
  await expect(flow).toHaveCount(0);
  expect(errors).toEqual([]);
});
test("B55 cold reopen a completed linked copy and undo only that result", async ({ page }) => {
  const { id, count, errors } = await start(page);
  const flow = id("mesh-flow");
  await id("geometry-mesh-flow").click();
  await flow.getByRole("button", { name: "Full workspace", exact: true }).click();
  await id("flow-next").click();
  await flow.getByLabel("Source triangle").fill("5");
  await id("flow-next").click();
  await id("flow-next").click();
  await flow.getByRole("button", { name: "Apply linked copy", exact: true }).click();
  await count(2);
  await reopenOffline(page, "B55 applied refinement");
  await count(2);
  await id("geometry-viewer-undo").click();
  await count(1);
  await expect(id("flow-compare")).toContainText("18 triangles");
  await expect(flow).toHaveAttribute("data-viewer", "full");
  await id("geometry-viewer-redo").click();
  await count(2);
  await expect(flow).toHaveCount(0);
  expect(errors).toEqual([]);
});
test("B53 switch a live catalog tube from Guided to Full workspace and back", async ({ page }) => {
  await page.setViewportSize({ width: 1720, height: 1040 });
  const { id, open, advance, count, errors } = await start(page);
  await open();
  await id("study-open-bend").click();
  await advance("Path");
  await advance("Bend");
  const angle = id("viewer-study-panel").getByLabel("Bend angle", { exact: true });
  const view = id("geometry-study-viewer");
  await angle.fill("75");
  await view.getByRole("button", { name: "Full workspace", exact: true }).click();
  await expect(id("geometry-right-panel")).toBeVisible();
  await expect(angle).toHaveValue("75");
  await count(2);
  await angle.fill("60");
  await view.getByRole("button", { name: "Guided", exact: true }).click();
  await expect(angle).toHaveValue("60");
  await advance("Compare");
  await advance("Review");
  await advance("Apply study");
  await count(2);
  await advance("Inspect mathematics");
  await advance("Undo study");
  await count(1);
  expect(errors).toEqual([]);
});
