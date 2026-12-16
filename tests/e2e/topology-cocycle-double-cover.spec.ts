import { expect, test } from "@playwright/test";
import { closeSurfaceApp, launchSurfaceApp, resetSurfaceAppState } from "./helpers/surfaceAppHarness";

test("previews and applies an editable double cover from a mod-2 edge assignment", async () => {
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
    const cover = panel.getByRole("region", { name: "Cocycle double cover", exact: true });
    const preview = cover.getByRole("button", { name: "Preview double cover", exact: true });
    const apply = cover.getByRole("button", { name: "Apply double cover", exact: true });
    const a = panel.getByRole("checkbox", { name: "qE0 · a", exact: true });
    const counts = page.getByTestId("topology-count-source");
    const group = (dimension: number) => page.getByTestId(`topology-algebra-z-h${dimension}`).locator("strong").first();

    await expect(undo).toBeDisabled();
    const initialHash = (await source.getAttribute("title"))!;
    await view("Editor mode");
    await editor.getByText("Finite CW / simplicial authoring", { exact: true }).click();
    await editor.getByLabel("Finite source vertices", { exact: true }).fill("v");
    await editor.getByLabel("Finite source edges", { exact: true }).fill("a v v");
    const authorFace = async (face: string) => {
      await editor.getByLabel("Finite source faces", { exact: true }).fill(face);
      await editor.getByRole("button", { name: "Apply finite source", exact: true }).click();
    };
    const undoTo = async (hash: string) => {
      await view("Diagram View");
      await undo.click();
      await expect(source).toHaveAttribute("title", hash);
      await view("Algebra View");
    };

    await authorFace("f: a a a a");
    await expect(group(1)).toHaveText("H1(X; Z) ≅ Z/4Z");
    const baseHash = (await source.getAttribute("title"))!;

    await a.check();
    await panel.getByRole("button", { name: "Check integral lift", exact: true }).click();
    await expect(panel.getByText(/order 2 and is detected by 2 mod 4/)).toBeVisible();
    await preview.press("Enter");
    await expect(cover.getByRole("status")).toHaveText("2 vertices · 2 edges · 2 faces");
    await expect(source).toHaveAttribute("title", baseHash);
    await a.uncheck();
    await expect(apply).toHaveCount(0);

    await preview.click();
    await apply.click();
    await expect(group(0)).toHaveText("H0(X; Z) ≅ Z^2");
    await expect(group(1)).toHaveText("H1(X; Z) ≅ Z/4Z ⊕ Z/4Z");
    await undoTo(baseHash);

    await a.check();
    await preview.click();
    await apply.press("Enter");
    await expect(counts).toContainText("V 2, E 2, F 2");
    await expect(group(0)).toHaveText("H0(X; Z) ≅ Z");
    await expect(group(1)).toHaveText("H1(X; Z) ≅ Z/2Z");
    await expect(group(2)).toHaveText("H2(X; Z) ≅ Z");
    await undoTo(baseHash);

    await a.check();
    await preview.click();
    await expect(apply).toBeVisible();
    await authorFace("f: a^-1");
    await expect(group(1)).toHaveText("H1(X; Z) ≅ 0");
    await expect(apply).toHaveCount(0);
    await expect(a).not.toBeChecked();
    await a.check();
    await preview.click();
    await expect(cover.getByRole("status")).toContainText("Face qF0 · f has odd evaluation");
    await expect(apply).toHaveCount(0);
    await undoTo(baseHash);
    await view("Diagram View");
    await undo.click();
    await expect(source).toHaveAttribute("title", initialHash);
    await expect(undo).toBeDisabled();
  } finally { await closeSurfaceApp(ctx); }
});
