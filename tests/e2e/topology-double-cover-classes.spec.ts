import { expect, test } from "@playwright/test";
import { closeSurfaceApp, launchSurfaceApp, resetSurfaceAppState } from "./helpers/surfaceAppHarness";

test("lists and applies exact cover classes over the current topology source", async () => {
  const ctx = await launchSurfaceApp();
  try {
    const { page } = ctx;
    await resetSurfaceAppState(page);
    await page.getByTestId("workspace-nav-topology").click();
    const view = (name: string) => page.getByRole("button", { name, exact: true }).click();
    const source = page.getByTestId("topology-source-provenance").locator("[title]").first();
    const undo = page.getByTestId("topology-source-undo");
    const editor = page.getByTestId("topology-finite-source-editor");
    const panel = page.getByRole("region", { name: "Integral cocycle lift", exact: true });
    const classes = panel.getByRole("region", { name: "Double-cover classes", exact: true });
    const list = classes.getByRole("button", { name: "List cover classes", exact: true });
    const reps = classes.getByRole("list", { name: "Cover class representatives" }).getByRole("listitem");
    const cover = panel.getByRole("region", { name: "Cocycle double cover", exact: true });
    const apply = cover.getByRole("button", { name: "Apply double cover", exact: true });
    const group = (dimension: number) => page.getByTestId(`topology-algebra-z-h${dimension}`).locator("strong").first();

    await expect(undo).toBeDisabled();
    const initialHash = (await source.getAttribute("title"))!;
    await view("Editor mode");
    await editor.getByText("Finite CW / simplicial authoring", { exact: true }).click();
    const author = async (vertices: string, edges: string, faces: string) => {
      await editor.getByLabel("Finite source vertices", { exact: true }).fill(vertices);
      await editor.getByLabel("Finite source edges", { exact: true }).fill(edges);
      await editor.getByLabel("Finite source faces", { exact: true }).fill(faces);
      await editor.getByRole("button", { name: "Apply finite source", exact: true }).click();
    };

    await author("v", "a v v\nb v v", "f: a b a^-1 b^-1");
    await expect(group(1)).toHaveText("H1(X; Z) ≅ Z^2");
    const torusHash = (await source.getAttribute("title"))!;
    await list.press("Enter");
    await expect(classes.getByRole("status")).toHaveText("4 classes · 3 connected");
    await expect(reps).toHaveCount(4);
    await expect(reps.first()).toContainText("Two components");
    await classes.getByRole("button", { name: "Preview class qE0 · a", exact: true }).press("Enter");
    await expect(panel.getByRole("checkbox", { name: "qE0 · a", exact: true })).toBeChecked();
    await expect(cover.getByRole("status")).toHaveText("2 vertices · 4 edges · 2 faces");
    await expect(source).toHaveAttribute("title", torusHash);
    await apply.click();
    await expect(page.getByTestId("topology-count-source")).toContainText("V 2, E 4, F 2");
    await expect(group(0)).toHaveText("H0(X; Z) ≅ Z");
    await expect(group(1)).toHaveText("H1(X; Z) ≅ Z^2");
    await expect(group(2)).toHaveText("H2(X; Z) ≅ Z");
    await expect(reps).toHaveCount(0);

    await view("Diagram View");
    await undo.click();
    await expect(source).toHaveAttribute("title", torusHash);
    await view("Algebra View");
    await expect(list).toBeVisible();
    await expect(reps).toHaveCount(0);
    await list.click();
    await expect(reps).toHaveCount(4);

    await author("v w", "a v w\nb v w\nc v w", "f: a b^-1");
    await expect(group(1)).toHaveText("H1(X; Z) ≅ Z");
    await expect(reps).toHaveCount(0);
    await list.click();
    await expect(classes.getByRole("status")).toHaveText("2 classes · 1 connected");
    await expect(reps).toHaveCount(2);
    await expect(classes.getByRole("button", { name: "Preview class qE2 · c", exact: true })).toBeVisible();
    await view("Diagram View");
    await undo.click();
    await expect(source).toHaveAttribute("title", torusHash);
    await undo.click();
    await expect(source).toHaveAttribute("title", initialHash);
    await expect(undo).toBeDisabled();
  } finally { await closeSurfaceApp(ctx); }
});
