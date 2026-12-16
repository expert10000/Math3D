import { expect, test } from "@playwright/test";
import { closeSurfaceApp, launchSurfaceApp, resetSurfaceAppState } from "./helpers/surfaceAppHarness";

test("compares mod-2 double covers with verified relabelings and signed witnesses", async () => {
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
    const comparison = panel.getByRole("region", { name: "Compare double covers", exact: true });
    const setReference = comparison.getByRole("button", { name: "Set reference", exact: true });
    const compare = comparison.getByRole("button", { name: "Compare assignments", exact: true });
    const status = comparison.getByRole("status");
    const a = panel.getByRole("checkbox", { name: "qE0 · a", exact: true });
    const b = panel.getByRole("checkbox", { name: "qE1 · b", exact: true });
    const c = panel.getByRole("checkbox", { name: "qE2 · c", exact: true });

    await expect(undo).toBeDisabled();
    const initialHash = (await source.getAttribute("title"))!;
    await view("Editor mode");
    await editor.getByText("Finite CW / simplicial authoring", { exact: true }).click();
    await editor.getByLabel("Finite source vertices", { exact: true }).fill("v w");
    await editor.getByLabel("Finite source edges", { exact: true }).fill("a v w\nb v w\nc v w");
    const authorFace = async (word: string) => {
      await editor.getByLabel("Finite source faces", { exact: true }).fill(word);
      await editor.getByRole("button", { name: "Apply finite source", exact: true }).click();
    };
    await authorFace("f: a b^-1");
    await expect(c).toBeVisible();
    const originalHash = (await source.getAttribute("title"))!;

    await a.check();
    await b.check();
    await setReference.press("Enter");
    await a.uncheck();
    await b.uncheck();
    await c.check();
    await compare.press("Enter");
    await expect(status).toContainText("Both assignments define the same cover");
    const relabel = comparison.getByRole("list", { name: "Vertices to relabel" });
    await expect(relabel.getByRole("listitem")).toHaveText("qV1 · w");
    await relabel.getByRole("button", { name: "qV1 · w", exact: true }).click();
    await expect(page.getByTestId("topology-complex-selected-cell")).toContainText("0-cell qV1");
    await view("Algebra View");

    await c.uncheck();
    await expect(status).toHaveCount(0);
    await compare.click();
    await expect(status).toContainText("Reference parity 1 · Current parity 0");
    await expect(comparison.getByRole("list", { name: "Signed closed walk" }).getByRole("listitem"))
      .toHaveText(["qE2 · c", "qE0 · a⁻¹"]);

    await a.check();
    await compare.click();
    await expect(status).toHaveText("Current assignment. Face qF0 · f has odd evaluation.");
    await expect(comparison.getByRole("list", { name: "Signed closed walk" })).toHaveCount(0);
    await expect(source).toHaveAttribute("title", originalHash);

    await authorFace("f: a c^-1");
    await expect(source).not.toHaveAttribute("title", originalHash);
    await expect(setReference).toBeVisible();
    await expect(compare).toHaveCount(0);
    await expect(status).toHaveCount(0);
    await view("Diagram View");
    await undo.click();
    await expect(source).toHaveAttribute("title", originalHash);
    await view("Algebra View");
    await expect(setReference).toBeVisible();
    await expect(compare).toHaveCount(0);
    await view("Diagram View");
    await undo.click();
    await expect(source).toHaveAttribute("title", initialHash);
    await expect(undo).toBeDisabled();
  } finally { await closeSurfaceApp(ctx); }
});
