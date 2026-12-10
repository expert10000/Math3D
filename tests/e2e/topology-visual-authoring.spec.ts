import { expect, test } from "@playwright/test";
import { closeSurfaceApp, launchSurfaceApp, resetSurfaceAppState } from "./helpers/surfaceAppHarness";

test("draws cells, attaches faces, drags in one undo step, and computes loop torsion", async () => {
  const ctx = await launchSurfaceApp();
  try {
    await resetSurfaceAppState(ctx.page);
    await ctx.page.getByTestId("workspace-nav-topology").click();
    const open = () => ctx.page.getByRole("button", { name: "Visual Cell Authoring", exact: true }).click();
    await open();
    const author = ctx.page.getByTestId("topology-visual-author"), counts = author.getByTestId("topology-visual-counts");
    const tool = (name: string) => author.getByRole("button", { name, exact: true });
    const vertex = (id: string) => author.getByTestId(`topology-visual-vertex-${id}`).locator("circle");
    const edge = (id: string) => author.getByTestId(`topology-visual-edge-${id}`);
    const canvas = author.getByTestId("topology-visual-canvas");
    const h1 = ctx.page.getByTestId("topology-algebra-z-h1").locator("strong").first();
    await tool("Start empty complex").click();
    await tool("Place vertex").click();
    for (const point of [{ x: 150, y: 250 }, { x: 370, y: 250 }, { x: 260, y: 90 }]) {
      await canvas.scrollIntoViewIfNeeded();
      await canvas.evaluate((svg, point) => {
        for (let parent = svg.parentElement; parent; parent = parent.parentElement) {
          if (!/auto|scroll/.test(getComputedStyle(parent).overflowY) || parent.scrollHeight <= parent.clientHeight) continue;
          const p = new DOMPoint(point.x, point.y).matrixTransform((svg as SVGSVGElement).getScreenCTM()!);
          const bounds = parent.getBoundingClientRect(); parent.scrollTop += (p.y - (bounds.top + bounds.height / 2)) * parent.clientHeight / bounds.height;
        }
      }, point);
      const client = await canvas.evaluate((svg, point) => { const p = new DOMPoint(point.x, point.y).matrixTransform((svg as SVGSVGElement).getScreenCTM()!); return { x: p.x, y: p.y }; }, point);
      await ctx.page.mouse.click(client.x, client.y);
    }
    await expect(counts).toContainText("3 vertices · 0 edges · 0 faces");
    await tool("Draw edge").click();
    for (const [from, to] of [["v0", "v1"], ["v1", "v2"], ["v2", "v0"]]) { await vertex(from!).click(); await vertex(to!).click(); }
    await expect(counts).toContainText("3 vertices · 3 edges · 0 faces");
    await vertex("v1").click(); await vertex("v0").click();
    const labelPosition = async (id: string) => [await edge(id).locator("text").getAttribute("x"), await edge(id).locator("text").getAttribute("y")];
    expect(await labelPosition("e0")).not.toEqual(await labelPosition("e3"));
    await tool("Triangular face").click(); for (const id of ["v0", "v1", "v2"]) await vertex(id).click();
    await expect(author.getByTestId("topology-visual-error")).toContainText("ambiguous");
    await tool("Select / move").click(); await edge("e3").focus(); await edge("e3").press("Enter"); await tool("Delete selected cell").click();
    await expect(counts).toContainText("3 edges · 0 faces");
    await tool("Analyze authored cells").click(); await expect(h1).toHaveText("H1(X; Z) ≅ Z");
    await open(); await tool("Triangular face").click();
    for (const id of ["v0", "v1", "v2"]) await vertex(id).click();
    await expect(counts).toContainText("3 vertices · 3 edges · 1 faces");
    await tool("Analyze authored cells").click(); await expect(h1).toHaveText("H1(X; Z) ≅ 0");
    await open();
    await tool("Undo cell edit").click(); await expect(counts).toContainText("3 edges · 0 faces");
    await tool("Redo cell edit").click(); await expect(counts).toContainText("3 edges · 1 faces");
    const gaps = author.getByTestId("topology-visual-attachment-gaps");
    const occurrence = author.getByLabel("Boundary occurrence");
    await tool("Select face f0").click();
    await tool("Edit selected face").click();
    await occurrence.selectOption("1");
    await tool("Reverse occurrence").click();
    await expect(gaps.getByRole("listitem")).toHaveCount(2);
    await expect(gaps).toContainText("Broken join 1 → 2 · ends at v1, starts at v2.");
    await expect(gaps).toContainText("Broken join 2 → 3 · ends at v1, starts at v2.");
    await expect(author.getByTestId("topology-visual-gap-join").locator("circle")).toHaveCount(2);
    await expect(author.getByTestId("topology-visual-gap-closure")).toHaveCount(0);
    await expect(occurrence.locator("option").nth(1)).toHaveText("2. e1⁻¹ · Check join");
    await expect(tool("Apply face changes")).toBeDisabled();
    await tool("Reverse occurrence").click();
    await occurrence.selectOption("2");
    await tool("Remove occurrence").click();
    await expect(gaps).toContainText("Closing gap 2 → 1 · ends at v2, starts at v0.");
    await expect(author.getByTestId("topology-visual-gap-closure").locator("circle")).toHaveCount(2);
    await expect(author.getByTestId("topology-visual-gap-join")).toHaveCount(0);
    await expect(tool("Apply face changes")).toBeDisabled();
    await edge("e2").press("Enter");
    await expect(gaps).toHaveCount(0);
    await expect(author.getByTestId("topology-visual-gap-closure")).toHaveCount(0);
    await expect(tool("Apply face changes")).toBeEnabled();
    await tool("Cancel face edit").click();
    await tool("Select / move").click();
    await vertex("v0").scrollIntoViewIfNeeded();
    const original = Number(await vertex("v0").getAttribute("cx"));
    const bounds = await vertex("v0").boundingBox(); if (!bounds) throw new Error("Vertex not visible");
    await ctx.page.mouse.move(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2); await ctx.page.mouse.down();
    await ctx.page.mouse.move(bounds.x + bounds.width / 2 + 28, bounds.y + bounds.height / 2 - 15, { steps: 6 }); await ctx.page.mouse.up();
    await expect.poll(async () => Number(await vertex("v0").getAttribute("cx"))).not.toBeCloseTo(original);
    const moved = Number(await vertex("v0").getAttribute("cx"));
    await tool("Undo cell edit").click(); await expect.poll(async () => Number(await vertex("v0").getAttribute("cx"))).toBeCloseTo(original);
    await tool("Redo cell edit").click(); await expect.poll(async () => Number(await vertex("v0").getAttribute("cx"))).toBeCloseTo(moved);
    await edge("e0").focus(); await edge("e0").press("Enter"); await tool("Delete selected cell").click();
    await expect(author.getByTestId("topology-visual-error")).toContainText("Remove attached faces");
    await expect(counts).toContainText("3 edges · 1 faces");
    await tool("Select face f0").click(); await tool("Delete selected cell").click(); await expect(counts).toContainText("3 edges · 0 faces");
    await tool("Start empty complex").click(); await tool("Place vertex").click();
    await author.getByLabel("Cell vertex X", { exact: true }).fill("0"); await author.getByLabel("Cell vertex Y", { exact: true }).fill("0");
    await tool("Add vertex at coordinates").click(); await tool("Draw edge").click(); await vertex("v0").click(); await vertex("v0").click();
    await expect(counts).toContainText("1 vertices · 1 edges · 0 faces");
    expect(await edge("e0").locator("path").first().getAttribute("d")).toContain("C");
    await tool("Attach CW face").click();
    for (let i = 0; i < 3; i++) { await edge("e0").focus(); await edge("e0").press("Enter"); }
    await expect(author.getByTestId("topology-visual-attachment")).toContainText("e0 e0 e0");
    await tool("Finish CW face").click(); await expect(counts).toContainText("1 vertices · 1 edges · 1 faces");
    await canvas.scrollIntoViewIfNeeded(); await ctx.page.screenshot({ path: test.info().outputPath("visual-cells.png") });
    await tool("Analyze authored cells").click(); await expect(h1).toHaveText("H1(X; Z) ≅ Z/3Z");

    await open();
    await tool("Select face f0").click();
    await tool("Edit selected face").click();
    const attachment = author.getByTestId("topology-visual-attachment");
    await expect(attachment).toContainText("e0 e0 e0");
    await tool("Reverse entire walk").click();
    await expect(attachment).toContainText("e0^-1 e0^-1 e0^-1");
    await tool("Remove occurrence").click();
    await tool("Remove occurrence").click();
    await tool("Remove occurrence").click();
    await expect(tool("Apply face changes")).toBeDisabled();
    await tool("Cancel face edit").click();
    await tool("Analyze authored cells").click();
    await expect(h1).toHaveText("H1(X; Z) ≅ Z/3Z");

    await open();
    await tool("Select face f0").click();
    await tool("Edit selected face").click();
    await tool("Reverse occurrence").click();
    await tool("Move later").click();
    await expect(attachment).toContainText("e0 e0^-1 e0");
    await author.getByLabel("Face name", { exact: true }).fill("Revised loop attachment");
    await tool("Apply face changes").click();
    await expect(counts).toContainText("1 faces");
    await tool("Analyze authored cells").click();
    await expect(h1).toHaveText("H1(X; Z) ≅ 0");
    await open();
    await tool("Undo cell edit").click();
    await tool("Analyze authored cells").click();
    await expect(h1).toHaveText("H1(X; Z) ≅ Z/3Z");
  } finally { await closeSurfaceApp(ctx); }
});
