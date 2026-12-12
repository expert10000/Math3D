import { expect, test } from "@playwright/test";
import { closeSurfaceApp, launchSurfaceApp, resetSurfaceAppState } from "./helpers/surfaceAppHarness";

test("authors CW and simplicial sources with exact worker feedback, undo, and validation", async () => {
  const ctx = await launchSurfaceApp();
  try {
    await resetSurfaceAppState(ctx.page);
    await ctx.page.getByTestId("workspace-nav-topology").click();
    await ctx.page.getByRole("button", { name: "Editor mode", exact: true }).click();
    const editor = ctx.page.getByTestId("topology-finite-source-editor");
    await editor.getByText("Finite CW / simplicial authoring", { exact: true }).click();
    await editor.getByRole("button", { name: "Apply finite source", exact: true }).click();
    const h1 = ctx.page.getByTestId("topology-algebra-z-h1").locator("strong").first();
    await expect(h1).toHaveText("H1(X; Z) ≅ Z^2");
    await ctx.page.getByRole("button", { name: "Diagram View", exact: true }).click();
    await ctx.page.getByTestId("topology-source-undo").click();
    await ctx.page.getByRole("button", { name: "Algebra View", exact: true }).click();
    await expect(h1).toHaveText("H1(X; Z) ≅ 0");
    await ctx.page.getByRole("button", { name: "Redo", exact: true }).click();
    await expect(h1).toHaveText("H1(X; Z) ≅ Z^2");
    await editor.getByLabel("Finite source kind", { exact: true }).selectOption("simplicial");
    await editor.getByLabel("Finite source edges", { exact: true }).fill("a b\nb c\nc a");
    await editor.getByLabel("Finite source faces", { exact: true }).fill("");
    await editor.getByRole("button", { name: "Apply finite source", exact: true }).click();
    await expect(h1).toHaveText("H1(X; Z) ≅ Z");
    await editor.getByLabel("Finite source faces", { exact: true }).fill("a b c\nc b a");
    await editor.getByRole("button", { name: "Apply finite source", exact: true }).click();
    await expect(editor.getByTestId("topology-finite-source-error")).toContainText("duplicate unoriented simplex");
    await expect(h1).toHaveText("H1(X; Z) ≅ Z");
    await editor.getByLabel("Finite source faces", { exact: true }).fill("a b c");
    await editor.getByRole("button", { name: "Apply finite source", exact: true }).click();
    await expect(h1).toHaveText("H1(X; Z) ≅ 0");
    await expect(ctx.page.getByTestId("topology-local-z2-betti")).toContainText("1, 0, 0");
  } finally { await closeSurfaceApp(ctx); }
});

test("adds an edge in Diagram View without opening the face boundary", async () => {
  const ctx = await launchSurfaceApp();
  try {
    const { page } = ctx;
    const view = (name: string) => page.getByRole("button", { name, exact: true }).click();
    const h0 = page.getByTestId("topology-algebra-z-h0").locator("strong").first();
    const h1 = page.getByTestId("topology-algebra-z-h1").locator("strong").first();
    await resetSurfaceAppState(page);
    await page.getByTestId("workspace-nav-topology").click();
    await view("Editor mode");
    const editor = page.getByTestId("topology-finite-source-editor");
    await editor.getByText("Finite CW / simplicial authoring", { exact: true }).click();
    await editor.getByLabel("Finite source kind", { exact: true }).selectOption("simplicial");
    await editor.getByLabel("Finite source vertices", { exact: true }).fill("a b c d");
    await editor.getByLabel("Finite source edges", { exact: true }).fill("");
    await editor.getByLabel("Finite source faces", { exact: true }).fill("a b c");
    await editor.getByRole("button", { name: "Apply finite source", exact: true }).click();
    await expect(h0).toHaveText("H0(X; Z) ≅ Z^2");
    await expect(h1).toHaveText("H1(X; Z) ≅ 0");

    await view("Diagram View");
    const source = page.getByTestId("topology-source-json");
    const before = await source.inputValue();
    const original = JSON.parse(before);
    const toolbar = page.getByRole("toolbar", { name: "Diagram editing" });
    const addEdge = toolbar.getByRole("button", { name: "Add Edge", exact: true });
    await addEdge.click();
    await expect(addEdge).toHaveAttribute("aria-pressed", "true");
    await page.getByTestId("topology-diagram-vertex-a").click();
    await expect(page.getByText("Add-edge mode: choose end vertex (start a)", { exact: true })).toBeVisible();
    await expect(source).toHaveValue(before);
    await page.getByTestId("topology-diagram-vertex-d").click();
    await expect(page.getByTestId("topology-diagram-edge-e3")).toHaveCount(1);
    const after = await source.inputValue();
    const connected = JSON.parse(after);
    expect(connected.edges).toEqual([...original.edges, { id: "e3", from: "a", to: "d" }]);
    expect(connected.faces).toEqual(original.faces);
    expect(connected.faceBoundaryWords).toEqual({ f0: "e0 e1 e2^-1" });

    await view("Algebra View");
    await expect(h0).toHaveText("H0(X; Z) ≅ Z");
    await expect(h1).toHaveText("H1(X; Z) ≅ 0");

    await view("Diagram View");
    await toolbar.getByTestId("topology-source-undo").click();
    await expect(source).toHaveValue(before);
    await expect(page.getByTestId("topology-diagram-edge-e3")).toHaveCount(0);
    await toolbar.getByTestId("topology-source-redo").click();
    await expect(source).toHaveValue(after);
    await view("Algebra View");
    await expect(h0).toHaveText("H0(X; Z) ≅ Z");
    await expect(h1).toHaveText("H1(X; Z) ≅ 0");
  } finally { await closeSurfaceApp(ctx); }
});

test("keeps typed CW face edits bound to exact signed source edge IDs", async () => {
  const ctx = await launchSurfaceApp();
  try {
    const { page } = ctx;
    const view = (name: string) => page.getByRole("button", { name, exact: true }).click();
    const h1 = page.getByTestId("topology-algebra-z-h1").locator("strong").first();
    await resetSurfaceAppState(page);
    await page.getByTestId("workspace-nav-topology").click();
    await view("Editor mode");
    const finite = page.getByTestId("topology-finite-source-editor");
    await finite.getByText("Finite CW / simplicial authoring", { exact: true }).click();
    await finite.getByLabel("Finite source edges", { exact: true }).fill("a v v\nA v v");
    await finite.getByLabel("Finite source faces", { exact: true }).fill("f: A A\ng: a");
    await finite.getByRole("button", { name: "Apply finite source", exact: true }).click();
    await expect(h1).toHaveText("H1(X; Z) ≅ Z/2Z");
    await view("Diagram View");

    const cw = page.getByTestId("topology-cw-authoring");
    const word = cw.getByLabel("Closed attachment word", { exact: true });
    const apply = cw.getByRole("button", { name: "Apply face edit", exact: true });
    const source = page.getByTestId("topology-source-json");
    const undo = page.getByTestId("topology-source-undo");
    const original = JSON.parse(await source.inputValue());
    await expect(word).toHaveValue("A A");
    await cw.getByLabel("Face name", { exact: true }).fill("Renamed face");
    await apply.click();
    const renamed = await source.inputValue();
    const renamedDiagram = JSON.parse(renamed);
    expect(renamedDiagram.faces[0]).toEqual({ ...original.faces[0], name: "Renamed face" });
    await expect(word).toHaveValue("A A");
    await view("Algebra View");
    await expect(h1).toHaveText("H1(X; Z) ≅ Z/2Z");
    await view("Diagram View");

    await word.fill("A^-1 A");
    await apply.click();
    expect(JSON.parse(await source.inputValue()).faces[0].boundary).toEqual([
      { edgeId: "A", direction: -1 }, { edgeId: "A", direction: 1 },
    ]);
    await view("Algebra View");
    await expect(h1).toHaveText("H1(X; Z) ≅ Z");
    await view("Diagram View");
    await undo.click();
    await expect(source).toHaveValue(renamed);
    await expect(word).toHaveValue("A A");

    await page.getByText("Raw JSON editor", { exact: true }).click();
    await source.fill(JSON.stringify({ ...renamedDiagram, edgeLabels: { a: "x", A: "x" } }));
    await view("Apply JSON");
    await expect(word).toHaveValue("A A");
    const sharedLabels = await source.inputValue();
    expect(JSON.parse(sharedLabels).faceBoundaryWords.f).toBe("x x");
    await word.fill("x x");
    await apply.click();
    await expect(cw.getByRole("alert")).toHaveText("Label 'x' matches multiple source edges. Use an edge ID from a, A.");
    await expect(source).toHaveValue(sharedLabels);
    await undo.click();
    await expect(source).toHaveValue(renamed);
    await expect(word).toHaveValue("A A");
  } finally { await closeSurfaceApp(ctx); }
});

test("subdivides a closed hexagon with an unpaired diagonal and rejects a broken walk", async () => {
  const ctx = await launchSurfaceApp();
  try {
    const { page } = ctx;
    const view = (name: string) => page.getByRole("button", { name, exact: true }).click();
    const h1 = page.getByTestId("topology-algebra-z-h1").locator("strong").first();
    await resetSurfaceAppState(page);
    await page.getByTestId("workspace-nav-topology").click();
    await view("Editor mode");
    const finite = page.getByTestId("topology-finite-source-editor");
    await finite.getByText("Finite CW / simplicial authoring", { exact: true }).click();
    await finite.getByLabel("Finite source vertices", { exact: true }).fill("a b c d e f");
    await finite.getByLabel("Finite source edges", { exact: true }).fill("e0 a b\ne1 b c\ne2 c d\ne3 d e\ne4 e f\ne5 f a");
    await finite.getByLabel("Finite source faces", { exact: true }).fill("f0: e0 e1 e2 e3 e4 e5");
    await finite.getByRole("button", { name: "Apply finite source", exact: true }).click();
    await expect(h1).toHaveText("H1(X; Z) ≅ 0");
    await view("Diagram View");

    const source = page.getByTestId("topology-source-json");
    const cw = page.getByTestId("topology-cw-authoring");
    const subdivide = cw.getByRole("button", { name: "Subdivide by diagonal", exact: true });
    const undo = page.getByTestId("topology-source-undo");
    await page.getByText("Raw JSON editor", { exact: true }).click();
    const disk = JSON.parse(await source.inputValue());
    disk.edgeLabels.e1 = "e6";
    await source.fill(JSON.stringify(disk));
    await view("Apply JSON");
    const before = await source.inputValue();
    await subdivide.click();
    const divided = JSON.parse(await source.inputValue());
    expect(divided.edges).toEqual([...disk.edges, { id: "e6", from: "a", to: "d" }]);
    expect(divided.edgeLabels.e6).toBe("");
    expect(divided.edgePairings.e6).toEqual([]);
    expect(divided.faces.map((face: { boundary: { edgeId: string; direction: number }[] }) =>
      face.boundary.filter(({ edgeId }) => edgeId === "e6"))).toEqual([
      [{ edgeId: "e6", direction: -1 }], [{ edgeId: "e6", direction: 1 }],
    ]);
    await view("Algebra View");
    await expect(h1).toHaveText("H1(X; Z) ≅ 0");
    await expect(page.getByTestId("topology-count-canonical")).toContainText("χ = 1");
    await view("Diagram View");
    await undo.click();
    await expect(source).toHaveValue(before);

    disk.faces[0].boundary[0].direction = -1;
    await source.fill(JSON.stringify(disk));
    await view("Apply JSON");
    const open = await source.inputValue();
    expect(JSON.parse(open).faces[0].boundary[0].direction).toBe(-1);
    await subdivide.click();
    await expect(cw.getByRole("alert")).toContainText("occurrences 1 and 2 (ends at a, starts at b)");
    await expect(cw.getByRole("alert")).toContainText("occurrences 6 and 1 (ends at a, starts at b)");
    await expect(source).toHaveValue(open);
    await undo.click();
    await expect(source).toHaveValue(before);
  } finally { await closeSurfaceApp(ctx); }
});
