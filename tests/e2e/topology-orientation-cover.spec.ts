import { expect, test } from "@playwright/test";
import { closeSurfaceApp, launchSurfaceApp, resetSurfaceAppState } from "./helpers/surfaceAppHarness";

test("previews and applies certified orientation double covers with exact undo", async () => {
  const ctx = await launchSurfaceApp();
  try {
    const { page } = ctx;
    await resetSurfaceAppState(page);
    await page.getByTestId("workspace-nav-topology").click();
    const view = (name: string) => page.getByRole("button", { name, exact: true }).click();
    const preset = async (id: string) => {
      await view("Preset mode");
      await page.getByTestId(`topology-preset-card-${id}`).click();
      await view("Algebra View");
    };
    const panel = page.getByRole("region", { name: "Orientation double cover", exact: true });
    const preview = panel.getByRole("button", { name: "Preview orientation double cover", exact: true });
    const apply = panel.getByRole("button", { name: "Apply orientation double cover", exact: true });
    const classification = page.getByTestId("topology-surface-classification-label");
    const counts = page.getByTestId("topology-count-canonical");
    const source = page.getByTestId("topology-source-provenance").locator("[title]").first();
    const undo = page.getByTestId("topology-source-undo");

    await preset("mobius_from_rectangle");
    await expect(classification).toContainText("Möbius band");
    const mobiusHash = (await source.getAttribute("title"))!;
    await preview.press("Enter");
    await expect(panel.getByRole("status")).toHaveText("4 vertices · 6 edges · 2 faces");
    await expect(source).toHaveAttribute("title", mobiusHash);
    await view("Diagram View");
    await expect(undo).toBeDisabled();

    await view("Algebra View");
    await preview.press("Enter");
    await apply.press("Enter");
    await expect(classification).toHaveText("Cylinder / annulus (orientable genus 0, boundary 2)");
    await expect(counts).toContainText("V 4, E 6, F 2");
    await expect(page.getByTestId("topology-algebra-z-h0").locator("strong").first()).toHaveText("H0(X; Z) ≅ Z");
    await expect(page.getByTestId("topology-algebra-z-h1").locator("strong").first()).toHaveText("H1(X; Z) ≅ Z");
    await expect(page.getByTestId("topology-algebra-z-h2").locator("strong").first()).toHaveText("H2(X; Z) ≅ 0");
    await view("Diagram View");
    await undo.click();
    await expect(source).toHaveAttribute("title", mobiusHash);
    await expect(undo).toBeDisabled();

    await view("Algebra View");
    await expect(preview).toBeEnabled();
    await preview.click();
    await expect(apply).toBeVisible();
    await preset("projective_plane");
    await expect(classification).toContainText("Projective plane");
    await expect(apply).toHaveCount(0);
    const projectiveHash = (await source.getAttribute("title"))!;
    await preview.press("Enter");
    await expect(panel.getByRole("status")).toHaveText("4 vertices · 4 edges · 2 faces");
    await apply.click();
    await expect(classification).toHaveText("Sphere (orientable genus 0)");
    await expect(counts).toContainText("V 4, E 4, F 2");
    await expect(page.getByTestId("topology-algebra-z-h0").locator("strong").first()).toHaveText("H0(X; Z) ≅ Z");
    await expect(page.getByTestId("topology-algebra-z-h1").locator("strong").first()).toHaveText("H1(X; Z) ≅ 0");
    await expect(page.getByTestId("topology-algebra-z-h2").locator("strong").first()).toHaveText("H2(X; Z) ≅ Z");
    await expect(preview).toBeDisabled();
    await view("Diagram View");
    await undo.click();
    await expect(source).toHaveAttribute("title", projectiveHash);
    await expect(undo).toBeDisabled();

    await preset("dunce_cap");
    await expect(classification).toContainText("No formal surface name");
    await expect(preview).toBeDisabled();
  } finally { await closeSurfaceApp(ctx); }
});
