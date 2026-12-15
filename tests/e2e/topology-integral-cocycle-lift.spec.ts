import { expect, test } from "@playwright/test";
import { closeSurfaceApp, launchSurfaceApp, resetSurfaceAppState } from "./helpers/surfaceAppHarness";

test("checks integer lifts of mod-2 cochains in Algebra View without editing the source", async () => {
  const ctx = await launchSurfaceApp();
  try {
    const { page } = ctx;
    await resetSurfaceAppState(page);
    await page.getByTestId("workspace-nav-topology").click();
    const view = (name: string) => page.getByRole("button", { name, exact: true }).click();
    const source = page.getByTestId("topology-source-provenance").locator("[title]").first();
    const editor = page.getByTestId("topology-finite-source-editor");
    const panel = page.getByRole("region", { name: "Integral cocycle lift", exact: true });
    const run = panel.getByRole("button", { name: "Check integral lift", exact: true });
    const status = panel.getByRole("status");
    const h1 = page.getByTestId("topology-algebra-z-h1").locator("strong").first();
    const a = panel.getByRole("checkbox", { name: "qE0 · a", exact: true });
    const b = panel.getByRole("checkbox", { name: "qE1 · b", exact: true });
    const undo = page.getByTestId("topology-source-undo");

    await expect(undo).toBeDisabled();
    const initialHash = (await source.getAttribute("title"))!;
    await view("Editor mode");
    await editor.getByText("Finite CW / simplicial authoring", { exact: true }).click();
    await editor.getByLabel("Finite source vertices", { exact: true }).fill("v");
    const apply = async (edges: string, faces: string) => {
      await editor.getByLabel("Finite source edges", { exact: true }).fill(edges);
      await editor.getByLabel("Finite source faces", { exact: true }).fill(faces);
      await editor.getByRole("button", { name: "Apply finite source", exact: true }).click();
    };

    await apply("a v v", "f: a a a a");
    await expect(h1).toHaveText("H1(X; Z) ≅ Z/4Z");
    const obstructionHash = (await source.getAttribute("title"))!;
    await a.check();
    await run.press("Enter");
    await expect(status).toHaveText("No integral lift. The Bockstein obstruction has order 2 and is detected by 2 mod 4.");
    await panel.getByText("Inspect obstruction evidence", { exact: true }).click();
    const half = panel.getByRole("list", { name: "Half-coboundary coefficients" });
    await expect(half.getByRole("listitem")).toHaveText("2 · qF0 · f");
    await expect(panel.getByRole("list", { name: "Detecting face chain" }).getByRole("listitem")).toHaveText("1 · qF0 · f");
    await half.getByRole("button", { name: "qF0 · f", exact: true }).click();
    await expect(page.getByTestId("topology-complex-selected-cell")).toContainText("2-cell qF0");
    await view("Algebra View");
    await expect(status).toContainText("2 mod 4");
    await a.uncheck();
    await expect(status).toHaveCount(0);
    await expect(source).toHaveAttribute("title", obstructionHash);

    await apply("a v v\nb v v", "f: a a b b b b");
    await expect(h1).toHaveText("H1(X; Z) ≅ Z ⊕ Z/2Z");
    const liftHash = (await source.getAttribute("title"))!;
    await b.check();
    await run.click();
    await expect(status).toContainText("An integral lift exists.");
    await expect(panel.getByRole("list", { name: "Integral lift coefficients" }).getByRole("listitem"))
      .toHaveText(["-2 · qE0 · a", "1 · qE1 · b"]);
    await expect(source).toHaveAttribute("title", liftHash);

    await apply("a v v", "f: a^-1");
    await expect(h1).toHaveText("H1(X; Z) ≅ 0");
    await expect(status).toHaveCount(0);
    await expect(a).not.toBeChecked();
    await a.check();
    await run.click();
    await expect(status).toContainText("odd face evaluation -1 on qF0 · f");
    await expect(panel.getByRole("list", { name: "Integral lift coefficients" })).toHaveCount(0);
    await expect(panel.getByRole("button", { name: "Inspect face qF0 · f", exact: true })).toBeVisible();

    await view("Diagram View");
    for (const hash of [liftHash, obstructionHash, initialHash]) {
      await undo.click();
      await expect(source).toHaveAttribute("title", hash);
    }
    await expect(undo).toBeDisabled();
  } finally { await closeSurfaceApp(ctx); }
});
