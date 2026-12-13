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
    const canvasGroup = author.getByRole("group", { name: "Source cell canvas", exact: true });
    const focusedGap = author.getByTestId("topology-visual-focused-gap");
    const focusedMarkers = canvas.getByTestId("topology-visual-focused-occurrence");
    const marker = (number: number) => canvas.locator(`[data-testid="topology-visual-focused-occurrence"][data-occurrence="${number}"]`);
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
    const firstJoin = gaps.getByRole("button", { name: /Broken join 1 → 2/ });
    const secondJoin = gaps.getByRole("button", { name: /Broken join 2 → 3/ });
    await firstJoin.focus();
    await ctx.page.keyboard.press("Enter");
    await expect(canvasGroup).toBeFocused();
    await expect(firstJoin).toHaveAttribute("aria-pressed", "true");
    await expect(focusedGap).toContainText("#1 e0 (forward) ends at v1. #2 e1 (reverse) starts at v2.");
    await expect(marker(1)).toHaveAttribute("data-direction", "1");
    await expect(marker(2)).toHaveAttribute("data-direction", "-1");
    await expect(focusedMarkers).toHaveCount(2);
    await ctx.page.keyboard.press("Escape");
    await expect(firstJoin).toBeFocused();
    await expect(focusedMarkers).toHaveCount(0);
    await ctx.page.keyboard.press("Tab");
    await expect(secondJoin).toBeFocused();
    await ctx.page.keyboard.press("Space");
    await expect(canvasGroup).toBeFocused();
    await expect(focusedGap).toContainText("#2 e1 (reverse) ends at v1. #3 e2 (forward) starts at v2.");
    await expect(marker(1)).toHaveCount(0);
    await expect(marker(3)).toBeVisible();
    await ctx.page.keyboard.press("Tab");
    await expect(tool("Return to warning")).toBeFocused();
    await ctx.page.keyboard.press("Enter");
    await expect(secondJoin).toBeFocused();
    await ctx.page.keyboard.press("Enter");
    const repairPanel = author.getByRole("group", { name: "Boundary repair", exact: true });
    const repairOption = repairPanel.getByLabel("Repair option");
    const attachmentWord = author.getByTestId("topology-visual-attachment");
    await expect(repairOption.locator("option:checked")).toHaveText("Reverse occurrence 2 to e1");
    await tool("Preview repair").press("Enter");
    await expect(repairPanel.getByRole("status")).toContainText("closed walk · e0 e1 e2");
    await expect(marker(2)).toHaveAttribute("data-direction", "1");
    await expect(attachmentWord).toContainText("e0 e1^-1 e2");
    await expect(tool("Apply face changes")).toBeDisabled();
    await tool("Discard repair preview").press("Enter");
    await expect(tool("Preview repair")).toBeFocused();
    await expect(marker(2)).toHaveAttribute("data-direction", "-1");
    await tool("Preview repair").press("Space");
    await tool("Stage repair in draft").press("Enter");
    await expect(tool("Apply face changes")).toBeFocused();
    await expect(attachmentWord).toContainText("e0 e1 e2");
    await expect(gaps).toHaveCount(0);
    await occurrence.selectOption("2");
    await tool("Remove occurrence").click();
    await expect(gaps).toContainText("Closing gap 2 → 1 · ends at v2, starts at v0.");
    await expect(author.getByTestId("topology-visual-gap-closure").locator("circle")).toHaveCount(2);
    await expect(author.getByTestId("topology-visual-gap-join")).toHaveCount(0);
    await expect(tool("Apply face changes")).toBeDisabled();
    const closingWarning = gaps.getByRole("button", { name: /Closing gap 2 → 1/ });
    await closingWarning.click();
    await expect(canvasGroup).toBeFocused();
    await expect(focusedGap).toContainText("#2 e1 (forward) ends at v2. #1 e0 (forward) starts at v0.");
    await edge("e2").press("Enter");
    await expect(gaps).toHaveCount(0);
    await expect(focusedGap).toHaveCount(0);
    await expect(author.getByTestId("topology-visual-gap-closure")).toHaveCount(0);
    await expect(tool("Apply face changes")).toBeEnabled();

    // The same edge appears twice in this gap, so it needs two signed markers.
    await edge("e0").press("Enter");
    await gaps.getByRole("button", { name: /Closing gap 4 → 1/ }).press("Enter");
    await expect(canvasGroup).toBeFocused();
    await expect(focusedGap).toContainText("#4 e0 (forward) ends at v1. #1 e0 (forward) starts at v0.");
    await expect(edge("e0").getByTestId("topology-visual-focused-occurrence")).toHaveCount(2);
    expect(await marker(1).getAttribute("transform")).not.toBe(await marker(4).getAttribute("transform"));
    await expect(tool("Apply face changes")).toBeDisabled();
    await tool("Cancel face edit").click();
    await expect(focusedMarkers).toHaveCount(0);

    // Add a parallel edge directed against the closing walk and choose it explicitly.
    await tool("Draw edge").click();
    await vertex("v0").click(); await vertex("v2").click();
    await tool("Select face f0").click();
    await tool("Edit selected face").click();
    await expect(attachmentWord).toContainText("e0 e1 e2");
    await occurrence.selectOption("2");
    await tool("Remove occurrence").click();
    await gaps.getByRole("button", { name: /Closing gap 2 → 1/ }).press("Enter");
    await expect(repairOption.locator("option")).toHaveText(["Insert e2 as occurrence 3", "Insert e3⁻¹ as occurrence 3"]);
    await repairOption.selectOption({ label: "Insert e3⁻¹ as occurrence 3" });
    await tool("Preview repair").press("Enter");
    await expect(repairPanel.getByRole("status")).toContainText("closed walk · e0 e1 e3⁻¹");
    await expect(attachmentWord).toContainText("e0 e1 · not closed");
    await tool("Stage repair in draft").press("Enter");
    await expect(attachmentWord).toContainText("e0 e1 e3^-1");
    await tool("Apply face changes").press("Enter");
    await tool("Select face f0").click();
    await tool("Edit selected face").click();
    await expect(attachmentWord).toContainText("e0 e1 e3^-1");
    await tool("Undo cell edit").click();
    await tool("Select face f0").click();
    await tool("Edit selected face").click();
    await expect(attachmentWord).toContainText("e0 e1 e2");
    await tool("Cancel face edit").click();
    await tool("Select / move").click();
    await edge("e3").press("Enter");
    await tool("Delete selected cell").click();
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
    const deletion = ctx.page.getByRole("dialog", { name: "Delete edge e0?" });
    await expect(deletion.getByTestId("topology-deletion-faces")).toHaveText("f0");
    await deletion.getByRole("button", { name: "Cancel", exact: true }).click();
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

test("previews dependent deletion in both editors and undoes the exact source", async () => {
  const ctx = await launchSurfaceApp();
  try {
    const { page } = ctx;
    const view = (name: string) => page.getByRole("button", { name, exact: true }).click();
    await resetSurfaceAppState(page);
    await page.getByTestId("workspace-nav-topology").click();
    await view("Editor mode");
    const editor = page.getByTestId("topology-finite-source-editor");
    await editor.getByText("Finite CW / simplicial authoring", { exact: true }).click();
    await editor.getByLabel("Finite source kind", { exact: true }).selectOption("simplicial");
    await editor.getByLabel("Finite source vertices", { exact: true }).fill("a b c d");
    await editor.getByLabel("Finite source edges", { exact: true }).fill("");
    await editor.getByLabel("Finite source faces", { exact: true }).fill("a b c\na c d");
    await editor.getByRole("button", { name: "Apply finite source", exact: true }).click();
    const h1 = page.getByTestId("topology-algebra-z-h1").locator("strong").first();
    await expect(h1).toHaveText("H1(X; Z) ≅ 0");

    await view("Diagram View");
    const source = page.getByTestId("topology-source-json");
    const before = await source.inputValue();
    const diagonal = page.getByTestId("topology-diagram-edge-e2");
    await diagonal.locator("..").locator("text").first().scrollIntoViewIfNeeded();
    const point = await diagonal.evaluate((node) => {
      const line = node as unknown as SVGLineElement;
      // The edge's label sits at its midpoint and has its own SVG hit area.
      const onStroke = new DOMPoint(
        (2 * line.x1.baseVal.value + line.x2.baseVal.value) / 3,
        (2 * line.y1.baseVal.value + line.y2.baseVal.value) / 3,
      ).matrixTransform(line.getScreenCTM()!);
      return { x: onStroke.x, y: onStroke.y };
    });
    await page.mouse.click(point.x, point.y);
    const removeEdge = page.getByRole("button", { name: "Remove Edge", exact: true });
    await expect(removeEdge).toBeEnabled({ timeout: 5000 });
    await removeEdge.click();
    const edgeDeletion = page.getByRole("dialog", { name: "Delete edge e2?" });
    await expect(edgeDeletion.getByTestId("topology-deletion-edges")).toHaveText("e2");
    await expect(edgeDeletion.getByTestId("topology-deletion-faces")).toHaveText("f0, f1");
    await expect(edgeDeletion.getByRole("button", { name: "Cancel", exact: true })).toBeFocused();
    await page.keyboard.press("Control+z");
    await expect(source).toHaveValue(before);
    await page.keyboard.press("Escape");
    await expect(edgeDeletion).toHaveCount(0);
    await expect(removeEdge).toBeFocused();
    await expect(source).toHaveValue(before);
    await expect(page.getByTestId("topology-source-redo")).toBeDisabled();

    await page.keyboard.press("Enter");
    await edgeDeletion.getByRole("button", { name: "Delete listed cells" }).press("Enter");
    const circle = JSON.parse(await source.inputValue());
    expect(circle.edges.map(({ id }: { id: string }) => id)).toEqual(["e0", "e1", "e3", "e4"]);
    expect(circle.faces).toEqual([]);
    await view("Algebra View");
    await expect(h1).toHaveText("H1(X; Z) ≅ Z");
    await view("Diagram View");
    await page.getByTestId("topology-source-undo").click();
    await expect(source).toHaveValue(before);

    await view("Visual Cell Authoring");
    const author = page.getByTestId("topology-visual-author");
    await author.getByTestId("topology-visual-vertex-a").press("Enter");
    await author.getByRole("button", { name: "Delete selected cell" }).click();
    const vertexDeletion = page.getByRole("dialog", { name: "Delete vertex a?" });
    await expect(vertexDeletion.getByTestId("topology-deletion-vertices")).toHaveText("a");
    await expect(vertexDeletion.getByTestId("topology-deletion-edges")).toHaveText("e0, e2, e4");
    await expect(vertexDeletion.getByTestId("topology-deletion-faces")).toHaveText("f0, f1");
    await vertexDeletion.getByRole("button", { name: "Delete listed cells" }).click();
    await expect(author.getByTestId("topology-visual-counts")).toHaveText("Source cells: 3 vertices · 2 edges · 0 faces.");
    await author.getByRole("button", { name: "Undo cell edit" }).click();
    await expect(author.getByTestId("topology-visual-counts")).toHaveText("Source cells: 4 vertices · 5 edges · 2 faces.");
    await view("Diagram View");
    await expect(source).toHaveValue(before);
  } finally { await closeSurfaceApp(ctx); }
});

test("traces signed source edges through the torus and projective-plane quotients without adding cells", async () => {
  const ctx = await launchSurfaceApp();
  try {
    const { page } = ctx;
    await resetSurfaceAppState(page);
    await page.getByTestId("workspace-nav-topology").click();
    const view = (name: string) => page.getByRole("button", { name, exact: true }).click();
    const author = page.getByTestId("topology-visual-author");
    const tool = (name: string) => author.getByRole("button", { name, exact: true });
    const counts = author.getByTestId("topology-visual-counts");
    const edge = (id: string) => author.getByTestId(`topology-visual-edge-${id}`);
    const panel = author.getByRole("region", { name: "Trace integral 1-chain", exact: true });
    const source = panel.getByTestId("topology-visual-chain-source");
    const projected = panel.getByTestId("topology-visual-chain-projection");
    const verdict = panel.getByTestId("topology-one-chain-verdict");
    const filling = panel.getByTestId("topology-one-chain-filling");
    const check = () => panel.getByRole("button", { name: "Check traced chain", exact: true }).click();
    const start = () => tool("Trace 1-chain").click();

    await page.getByTestId("topology-preset-card-torus_square").click();
    await view("Visual Cell Authoring");
    const torusCount = "Source cells: 4 vertices · 4 edges · 1 faces.";
    await expect(counts).toHaveText(torusCount);
    await start();
    await edge("e0").press("Enter");
    await expect(source).toHaveText("Source trace e0");
    await expect(edge("e0").getByTestId("topology-visual-focused-occurrence")).toHaveAttribute("data-direction", "1");
    await check();
    await expect(projected).toHaveText("Quotient chain 1 · qE0");
    await expect(verdict).toContainText("infinite order");

    await edge("e2").getByText("e2", { exact: true }).click();
    await expect(verdict).toBeEmpty();
    await check();
    await expect(source).toHaveText("Source trace e0 e2");
    await expect(projected).toHaveText("Quotient chain 0");
    await expect(verdict).toHaveText("The cycle bounds.");
    await expect(counts).toHaveText(torusCount);

    // The bigon presentation has a single quotient generator and one face of degree two.
    await view("Diagram View");
    await view("Editor mode");
    await page.getByTestId("topology-guided-word-input").fill("a a");
    await page.getByTestId("topology-build-reviewed-word").click();
    await view("Visual Cell Authoring");
    await expect(counts).toHaveText("Source cells: 2 vertices · 2 edges · 1 faces.");
    await start();
    await edge("e0").press("Enter");
    await check();
    await expect(verdict).toContainText("order 2 in integral H₁");
    await expect(filling.getByRole("listitem")).toHaveText("1 · qF0 · f0");
    await edge("e0").press("Space");
    await check();
    await expect(projected).toHaveText("Quotient chain 2 · qE0");
    await expect(verdict).toHaveText("The cycle bounds.");
    await filling.getByRole("button", { name: "qF0 · f0", exact: true }).click();
    await expect(page.getByTestId("topology-complex-selected-cell")).toContainText("qF0");
    await expect(page.getByTestId("topology-complex-selected-cell")).toContainText("f0");

    await view("Visual Cell Authoring");
    await start();
    await panel.getByRole("combobox", { name: "Next traversal direction", exact: true }).selectOption("-1");
    await edge("e0").press("Enter");
    await check();
    await expect(source).toHaveText("Source trace e0⁻¹");
    await expect(filling.getByRole("listitem")).toHaveText("-1 · qF0 · f0");
    await tool("Undo cell edit").click();
    await expect(counts).toHaveText(torusCount);
    await expect(source).toHaveText("Source trace (empty)");
    await expect(verdict).toBeEmpty();
    await expect(projected).toHaveCount(0);
  } finally { await closeSurfaceApp(ctx); }
});

test("compares two annulus cycles without recording source edits", async () => {
  const ctx = await launchSurfaceApp();
  try {
    const { page } = ctx;
    await resetSurfaceAppState(page);
    await page.getByTestId("workspace-nav-topology").click();
    const view = (name: string) => page.getByRole("button", { name, exact: true }).click();
    await view("Editor mode");
    const finite = page.getByTestId("topology-finite-source-editor");
    await finite.getByText("Finite CW / simplicial authoring", { exact: true }).click();
    await finite.getByLabel("Finite source vertices", { exact: true }).fill("v w");
    await finite.getByLabel("Finite source edges", { exact: true }).fill("a v v\nb w w\nc v w");
    await finite.getByLabel("Finite source faces", { exact: true }).fill("f: a c b^-1 c^-1");
    await finite.getByRole("button", { name: "Apply finite source", exact: true }).click();
    await expect(page.getByTestId("topology-algebra-z-h1").locator("strong").first()).toHaveText("H1(X; Z) ≅ Z");
    await view("Visual Cell Authoring");

    const author = page.getByTestId("topology-visual-author");
    const panel = author.getByRole("region", { name: "Trace integral 1-chain", exact: true });
    const compareGroup = panel.getByRole("group", { name: "Compare traced cycles" });
    const setReference = compareGroup.getByRole("button", { name: "Set reference", exact: true });
    const compare = () => compareGroup.getByRole("button", { name: "Compare with reference", exact: true }).click();
    const select = (id: string) => author.getByTestId(`topology-visual-edge-${id}`).press("Enter");
    const check = () => panel.getByRole("button", { name: "Check traced chain", exact: true }).click();
    const clear = () => panel.getByRole("button", { name: "Clear trace", exact: true }).click();
    const startTrace = () => author.getByRole("button", { name: "Trace 1-chain", exact: true }).click();
    await startTrace();
    await select("c");
    await check();
    await expect(panel.getByTestId("topology-one-chain-boundary")).toContainText("Signed vertex boundary");
    await expect(setReference).toBeDisabled();
    await clear();

    await select("b");
    await check();
    await setReference.click();
    await clear();
    await expect(compareGroup.getByTestId("topology-trace-reference")).toHaveText("Reference trace b");
    await select("a");
    await compare();
    await expect(compareGroup.getByRole("status")).toHaveText("The traces represent the same integral homology class.");
    await expect(compareGroup.getByTestId("topology-trace-difference")).toHaveText("Current minus reference 1 · qE0, -1 · qE1");
    await compareGroup.getByRole("button", { name: "qF0 · f", exact: true }).click();
    await expect(page.getByTestId("topology-complex-selected-cell")).toContainText("qF0");

    await view("Visual Cell Authoring");
    await startTrace();
    const direction = panel.getByRole("combobox", { name: "Next traversal direction", exact: true });
    await direction.selectOption("-1");
    await select("b");
    await check();
    await setReference.click();
    await clear();
    await direction.selectOption("1");
    await select("a");
    await compare();
    await expect(compareGroup.getByRole("status")).toContainText("different classes");
    await expect(compareGroup.getByTestId("topology-one-chain-obstruction")).toContainText("evaluates to 2");
    await clear();
    await select("c");
    await compare();
    await expect(compareGroup.getByRole("status")).toContainText("nonzero vertex boundary");
    await expect(compareGroup.getByTestId("topology-trace-difference")).toHaveCount(0);

    await author.getByRole("button", { name: "Undo cell edit", exact: true }).click();
    await expect(author.getByTestId("topology-visual-counts")).not.toHaveText("Source cells: 2 vertices · 3 edges · 1 faces.");
    await expect(compareGroup.getByTestId("topology-trace-reference")).toHaveCount(0);
    await expect(compareGroup.getByRole("status")).toHaveCount(0);
  } finally { await closeSurfaceApp(ctx); }
});

test("decomposes a traced cycle in the displayed integral H1 basis and verifies its reconstruction", async () => {
  const ctx = await launchSurfaceApp();
  try {
    const { page } = ctx;
    await resetSurfaceAppState(page);
    await page.getByTestId("workspace-nav-topology").click();
    const view = (name: string) => page.getByRole("button", { name, exact: true }).click();
    await view("Editor mode");
    const finite = page.getByTestId("topology-finite-source-editor");
    await finite.getByText("Finite CW / simplicial authoring", { exact: true }).click();
    await finite.getByLabel("Finite source vertices", { exact: true }).fill("v w");
    await finite.getByLabel("Finite source edges", { exact: true }).fill("a v v\nb v v\nc w w\nd v w");
    await finite.getByLabel("Finite source faces", { exact: true }).fill("t: a b a^-1 b^-1\nf: c c c");
    await finite.getByRole("button", { name: "Apply finite source", exact: true }).click();
    await expect(page.getByTestId("topology-algebra-z-h1").locator("strong").first()).toHaveText("H1(X; Z) ≅ Z^2 ⊕ Z/3Z");
    await view("Visual Cell Authoring");

    const author = page.getByTestId("topology-visual-author");
    const counts = author.getByTestId("topology-visual-counts");
    const fixtureCount = "Source cells: 2 vertices · 4 edges · 2 faces.";
    const editedCount = "Source cells: 3 vertices · 4 edges · 2 faces.";
    await expect(counts).toHaveText(fixtureCount);
    const tool = (name: string) => author.getByRole("button", { name, exact: true });
    await tool("Trace 1-chain").click();
    const panel = author.getByRole("region", { name: "Trace integral 1-chain", exact: true });
    const coords = panel.getByRole("region", { name: "Integral H₁ coordinates", exact: true });
    const values = coords.getByRole("row").locator("td:first-of-type");
    const reconstruction = coords.getByTestId("topology-one-chain-reconstruction");
    const direction = panel.getByRole("combobox", { name: "Next traversal direction", exact: true });
    const check = async () => {
      const button = panel.getByRole("button", { name: "Check traced chain", exact: true });
      await expect(button).toBeEnabled();
      await button.press("Enter");
    };
    const clear = () => panel.getByRole("button", { name: "Clear trace", exact: true }).press("Enter");
    const traverse = async (id: string, count = 1) => {
      const edge = author.getByTestId("topology-visual-edge-" + id);
      for (let index = 0; index < count; index++) await edge.press("Enter");
    };

    await traverse("b", 2);
    await direction.selectOption("-1");
    await traverse("a");
    await traverse("c", 4);
    await check();
    await expect(values).toHaveText(["2", "-1", "2 mod 3"]);
    await expect(coords.getByRole("row", { name: /H1-free-1/ }).getByRole("button", { name: "qE1 · b" })).toBeVisible();
    await expect(reconstruction.getByRole("listitem")).toHaveText("-2 · qF1 · f");

    await traverse("a");
    await expect(coords).toHaveCount(0);
    await check();
    await expect(values).toHaveText(["2", "-2", "2 mod 3"]);
    await direction.selectOption("1");
    await traverse("a");
    await traverse("c", 3);
    await check();
    await expect(values).toHaveText(["2", "-1", "2 mod 3"]);
    await expect(reconstruction.getByRole("listitem")).toHaveText("-1 · qF1 · f");
    await expect(counts).toHaveText(fixtureCount);

    await clear();
    await traverse("d");
    await check();
    await expect(panel.getByTestId("topology-one-chain-boundary").getByRole("listitem"))
      .toHaveText(["-1 · qV0 · v", "1 · qV1 · w"]);
    await expect(coords).toHaveCount(0);

    await clear();
    await traverse("c");
    await check();
    await expect(values).toHaveText(["0", "0", "1 mod 3"]);
    await tool("Place vertex").click();
    await author.getByLabel("Cell vertex X", { exact: true }).fill("0.25");
    await author.getByLabel("Cell vertex Y", { exact: true }).fill("0.75");
    await tool("Add vertex at coordinates").click();
    await expect(counts).toHaveText(editedCount);
    await tool("Trace 1-chain").click();
    const emptyTrace = async () => {
      await expect(panel.getByTestId("topology-visual-chain-source")).toHaveText("Source trace (empty)");
      await expect(coords).toHaveCount(0);
    };
    await emptyTrace();
    await traverse("c");
    await check();
    await expect(values).toHaveText(["0", "0", "1 mod 3"]);
    await tool("Undo cell edit").click();
    await expect(counts).toHaveText(fixtureCount);
    await emptyTrace();
    await traverse("c");
    await check();
    await expect(values).toHaveText(["0", "0", "1 mod 3"]);
    await tool("Redo cell edit").click();
    await expect(counts).toHaveText(editedCount);
    await emptyTrace();
  } finally { await closeSurfaceApp(ctx); }
});

test("checks signed canvas traces relative to the selected certified boundary", async () => {
  const ctx = await launchSurfaceApp();
  try {
    const { page } = ctx;
    await resetSurfaceAppState(page);
    await page.getByTestId("workspace-nav-topology").click();
    const view = (name: string) => page.getByRole("button", { name, exact: true }).click();
    const preset = (id: string) => page.getByTestId("topology-preset-card-" + id).click();
    const author = page.getByTestId("topology-visual-author");
    const tool = (name: string) => author.getByRole("button", { name, exact: true });
    const panel = author.getByRole("region", { name: "Trace integral 1-chain", exact: true });
    const relative = panel.getByRole("region", { name: "Relative trace", exact: true });
    const selection = relative.getByRole("combobox", { name: "Relative to", exact: true });
    const check = relative.getByRole("button", { name: "Check relative to boundary", exact: true });
    const verdict = relative.getByRole("status");
    const traverse = (id: string) => author.getByTestId("topology-visual-edge-" + id).press("Enter");
    const undo = tool("Undo cell edit");
    const redo = tool("Redo cell edit");

    await preset("cylinder");
    await view("Visual Cell Authoring");
    await expect(undo).toBeDisabled();
    await author.getByTestId("topology-visual-vertex-v0").press("Enter");
    await author.getByLabel("Cell vertex X", { exact: true }).fill("-1.0");
    await tool("Move selected vertex").click();
    await expect(undo).toBeEnabled();
    await expect(redo).toBeDisabled();
    await tool("Trace 1-chain").click();
    await traverse("e1");
    await panel.getByRole("button", { name: "Check traced chain", exact: true }).click();
    await expect(panel.getByTestId("topology-one-chain-boundary").getByRole("listitem")).toHaveCount(2);
    await expect(check).toBeEnabled();
    await check.press("Enter");
    await expect(verdict).toContainText("infinite order");
    await expect(relative.getByTestId("topology-relative-trace-projection")).toHaveText("Chain modulo A 1 · qE1");
    const obstruction = relative.getByTestId("topology-one-chain-obstruction");
    await expect(obstruction).toContainText("evaluates to 1");
    await expect(obstruction.getByRole("button", { name: /^qE1/ })).toBeVisible();

    await selection.selectOption({ label: "Boundary component 1" });
    await expect(verdict).toHaveCount(0);
    await check.click();
    await expect(verdict).toContainText("nonzero vertex boundary outside the selected components");
    const remaining = relative.getByTestId("topology-one-chain-boundary").getByRole("listitem");
    await expect(remaining).toHaveCount(1);
    await expect(remaining).toContainText("1 · qV1");
    await selection.selectOption("all");
    await expect(verdict).toHaveCount(0);
    await check.click();
    await expect(obstruction).toContainText("evaluates to 1");
    await traverse("e1");
    await expect(verdict).toHaveCount(0);
    await check.click();
    await expect(obstruction).toContainText("evaluates to 2");
    await undo.click();
    await expect(undo).toBeDisabled();
    await expect(redo).toBeEnabled();
    await expect(panel.getByTestId("topology-visual-chain-source")).toHaveText("Source trace (empty)");
    await expect(check).toBeDisabled();
    await expect(verdict).toHaveCount(0);

    await view("Diagram View");
    await view("Preset mode");
    await preset("mobius_from_rectangle");
    await view("Visual Cell Authoring");
    await tool("Trace 1-chain").click();
    await traverse("e1");
    await check.click();
    await expect(verdict).toContainText("order 2");
    const filling = relative.getByTestId("topology-one-chain-filling");
    await expect(filling.getByRole("listitem")).toHaveText("1 · qF0 · f0");
    await expect(undo).toBeDisabled();
    await expect(redo).toBeDisabled();
    await filling.getByRole("button", { name: "qF0 · f0", exact: true }).click();
    await expect(page.getByTestId("topology-complex-selected-cell")).toContainText("2-cell qF0");
  } finally { await closeSurfaceApp(ctx); }
});

test("finds a noncontractibility witness for the Klein commutator and rejects a disconnected walk", async () => {
  const ctx = await launchSurfaceApp();
  try {
    const { page } = ctx;
    await resetSurfaceAppState(page);
    await page.getByTestId("workspace-nav-topology").click();
    const view = (name: string) => page.getByRole("button", { name, exact: true }).click();
    const author = page.getByTestId("topology-visual-author");
    const tool = (name: string) => author.getByRole("button", { name, exact: true });
    const trace = author.getByRole("region", { name: "Trace integral 1-chain", exact: true });
    const witness = trace.getByRole("region", { name: "Noncontractibility witness", exact: true });
    const run = witness.getByRole("button", { name: "Find noncontractibility witness", exact: true });
    const verdict = witness.getByRole("status");
    const contraction = trace.getByRole("region", { name: "Loop contraction", exact: true });
    const findContraction = contraction.getByRole("button", { name: "Find contraction", exact: true });
    const contractionVerdict = contraction.getByRole("status");
    const direction = trace.getByRole("combobox", { name: "Next traversal direction", exact: true });
    const traverse = (id: string) => author.getByTestId("topology-visual-edge-" + id).press("Enter");

    await page.getByTestId("topology-preset-card-klein_bottle_square").click();
    await view("Visual Cell Authoring");
    await tool("Trace 1-chain").click();
    await traverse("e0");
    await traverse("e1");
    await direction.selectOption("-1");
    await traverse("e0");
    await traverse("e1");
    await trace.getByRole("button", { name: "Check traced chain", exact: true }).click();
    await expect(trace.getByTestId("topology-one-chain-verdict")).toHaveText("The cycle bounds.");
    await expect(run).toBeEnabled();
    await run.press("Enter");
    await expect(verdict).toHaveText("The loop cannot contract. Its image in S₃ is (1 2 3).");
    await expect(witness.getByRole("list", { name: "Generator images" }).getByRole("listitem"))
      .toHaveText(["g1 · qE0 maps to (1 2)", "g2 · qE1 maps to (1 2 3)"]);
    await witness.getByText("The face relator maps to the identity", { exact: true }).click();
    await expect(witness.getByRole("button", { name: "qF0", exact: true })).toBeVisible();
    await findContraction.click();
    await expect(contractionVerdict).toHaveText("No length-decreasing contraction found. The result is inconclusive.");
    await expect(verdict).toContainText("The loop cannot contract.");
    await expect(tool("Undo cell edit")).toBeDisabled();
    await expect(tool("Redo cell edit")).toBeDisabled();

    await trace.getByRole("button", { name: "Clear trace", exact: true }).click();
    await expect(verdict).toHaveCount(0);
    await direction.selectOption("1");
    for (let index = 0; index < 6; index++) await traverse("e1");
    await run.click();
    await expect(verdict).toHaveText("No S₃ witness found after 36 assignments. The result is inconclusive.");
    await expect(tool("Undo cell edit")).toBeDisabled();

    await view("Diagram View");
    await view("Editor mode");
    const finite = page.getByTestId("topology-finite-source-editor");
    await finite.getByText("Finite CW / simplicial authoring", { exact: true }).click();
    await finite.getByLabel("Finite source vertices", { exact: true }).fill("v w");
    await finite.getByLabel("Finite source edges", { exact: true }).fill("a v v\nb w w\nc v w");
    await finite.getByLabel("Finite source faces", { exact: true }).fill("");
    await finite.getByRole("button", { name: "Apply finite source", exact: true }).click();
    await view("Visual Cell Authoring");
    await expect(author.getByTestId("topology-visual-counts")).toHaveText("Source cells: 2 vertices · 3 edges · 0 faces.");
    await tool("Trace 1-chain").click();
    await expect(verdict).toHaveCount(0);
    await traverse("a");
    await traverse("b");
    await run.click();
    await expect(verdict).toHaveText("Broken join 1 → 2. Occurrence 1 ends at qV0. Occurrence 2 starts at qV1.");
    await findContraction.click();
    await expect(contractionVerdict).toHaveText("Broken join 1 → 2. Occurrence 1 ends at qV0. Occurrence 2 starts at qV1.");
    await tool("Undo cell edit").click();
    await expect(author.getByTestId("topology-visual-counts")).toHaveText("Source cells: 4 vertices · 4 edges · 1 faces.");
    await expect(tool("Undo cell edit")).toBeDisabled();
    await expect(tool("Redo cell edit")).toBeEnabled();
    await expect(verdict).toHaveCount(0);
    await expect(contractionVerdict).toHaveCount(0);
  } finally { await closeSurfaceApp(ctx); }
});

test("replays signed contraction moves across both triangles of an authored disk", async () => {
  const ctx = await launchSurfaceApp();
  try {
    const { page } = ctx;
    await resetSurfaceAppState(page);
    await page.getByTestId("workspace-nav-topology").click();
    const view = (name: string) => page.getByRole("button", { name, exact: true }).click();
    await view("Editor mode");
    const finite = page.getByTestId("topology-finite-source-editor");
    await finite.getByText("Finite CW / simplicial authoring", { exact: true }).click();
    await finite.getByLabel("Finite source vertices", { exact: true }).fill("v0 v1 v2 v3");
    await finite.getByLabel("Finite source edges", { exact: true }).fill("a v0 v1\nb v1 v2\nc v2 v3\nd v3 v0\nx v0 v2");
    await finite.getByLabel("Finite source faces", { exact: true }).fill("left: a b x^-1\nright: x c d");
    await finite.getByRole("button", { name: "Apply finite source", exact: true }).click();
    await view("Visual Cell Authoring");
    const author = page.getByTestId("topology-visual-author");
    const tool = (name: string) => author.getByRole("button", { name, exact: true });
    const counts = author.getByTestId("topology-visual-counts");
    const diskCounts = "Source cells: 4 vertices · 5 edges · 2 faces.";
    await expect(counts).toHaveText(diskCounts);
    await tool("Trace 1-chain").click();
    const trace = author.getByRole("region", { name: "Trace integral 1-chain", exact: true });
    const panel = trace.getByRole("region", { name: "Loop contraction", exact: true });
    const traverse = (id: string) => author.getByTestId("topology-visual-edge-" + id).press("Enter");
    for (const id of ["a", "b", "c", "d"]) await traverse(id);
    await panel.getByRole("button", { name: "Find contraction", exact: true }).click();
    await expect(panel.getByRole("status")).toHaveText("The loop contracts. Verified 2 signed moves.");
    const moves = panel.getByRole("list", { name: "Verified contraction moves" });
    await expect(moves.locator("code")).toHaveText(["a b c d → x c d", "x c d → ∅"]);
    await expect(moves.getByRole("button", { name: "Inspect face qF0", exact: true })).toBeVisible();
    await moves.getByRole("button", { name: "Inspect face qF1", exact: true }).click();
    await expect(page.getByTestId("topology-complex-selected-cell")).toContainText("2-cell qF1");
    await view("Visual Cell Authoring");
    await expect(counts).toHaveText(diskCounts);
    await tool("Undo cell edit").click();
    await expect(counts).not.toHaveText(diskCounts);
    await expect(tool("Undo cell edit")).toBeDisabled();
    await expect(tool("Redo cell edit")).toBeEnabled();
  } finally { await closeSurfaceApp(ctx); }
});
