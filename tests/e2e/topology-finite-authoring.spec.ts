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
