import { expect, test } from "@playwright/test";
import { closeSurfaceApp, launchSurfaceApp, resetSurfaceAppState } from "./helpers/surfaceAppHarness";

test("projects exact double-cover H1 generators without applying the preview", async () => {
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
    const a = panel.getByRole("checkbox", { name: "qE0 · a", exact: true });
    const preview = panel.getByRole("button", { name: "Preview double cover", exact: true });
    const projection = panel.getByRole("region", { name: "Cover projection on integral H₁", exact: true });
    const compute = projection.getByRole("button", { name: "Compute projection on H₁", exact: true });
    const images = projection.getByRole("list", { name: "Projected integral generators" });
    const h1 = page.getByTestId("topology-algebra-z-h1").locator("strong").first();

    await expect(undo).toBeDisabled();
    const initialHash = (await source.getAttribute("title"))!;
    await view("Editor mode");
    await editor.getByText("Finite CW / simplicial authoring", { exact: true }).click();
    await editor.getByLabel("Finite source vertices", { exact: true }).fill("v");
    await editor.getByLabel("Finite source edges", { exact: true }).fill("a v v");
    const authorFace = async (word: string) => {
      await editor.getByLabel("Finite source faces", { exact: true }).fill(word);
      await editor.getByRole("button", { name: "Apply finite source", exact: true }).click();
    };
    await authorFace("f: a a a a");
    await expect(h1).toHaveText("H1(X; Z) ≅ Z/4Z");
    const torsionHash = (await source.getAttribute("title"))!;
    await a.check();
    await preview.click();
    await compute.press("Enter");
    await expect(projection.getByRole("status")).toHaveText("H₁ of the cover Z/2Z → H₁ of the base Z/4Z");
    await expect(images).toContainText("2 mod 4 · H1-torsion-1");
    await expect(projection).toContainText("all 2 lifted face boundaries project to base boundaries");
    await images.getByText("Inspect signed chains", { exact: true }).click();
    await expect(images).toContainText(/Projected representative -?2 · qE0/);
    await expect(source).toHaveAttribute("title", torsionHash);
    await a.uncheck();
    await expect(projection).toHaveCount(0);
    await a.check();
    await preview.click();
    await expect(images).toHaveCount(0);

    await authorFace("");
    await expect(h1).toHaveText("H1(X; Z) ≅ Z");
    await expect(projection).toHaveCount(0);
    const circleHash = (await source.getAttribute("title"))!;
    await a.check();
    await preview.click();
    await compute.click();
    await expect(projection.getByRole("status")).toHaveText("H₁ of the cover Z → H₁ of the base Z");
    await expect(images).toContainText(/↦ -?2 · H1-free-1/);
    await expect(source).toHaveAttribute("title", circleHash);

    await view("Diagram View");
    await undo.click();
    await expect(source).toHaveAttribute("title", torsionHash);
    await undo.click();
    await expect(source).toHaveAttribute("title", initialHash);
    await expect(undo).toBeDisabled();
  } finally { await closeSurfaceApp(ctx); }
});
