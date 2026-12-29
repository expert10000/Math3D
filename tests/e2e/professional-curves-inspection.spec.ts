import { expect, test } from "@playwright/test";
import { closeSurfaceApp, launchSurfaceApp, resetSurfaceAppState } from "./helpers/surfaceAppHarness";

test("the guided Curves viewer shows the native osculating radius and masks it at a cusp", async () => {
  const ctx = await launchSurfaceApp();
  try {
    const { page } = ctx;
    await resetSurfaceAppState(page);
    await page.getByRole("button", { name: "Curves", exact: true }).first().click();
    await page.getByTestId("open-module-study").click();
    const study = page.getByTestId("module-study");
    const source = study.getByLabel("Curve source");
    await source.selectOption("circle2d");
    await study.getByRole("navigation", { name: "Curves study steps" })
      .getByRole("button", { name: /Frames & contacts/ }).click();
    await study.getByLabel("Osculating circle").check();
    await expect(study.getByText(/^Osculating radius/).locator("..").locator("dd")).toHaveText("1");
    await expect(study.getByTestId("curve-viewer-canvas")).toBeVisible();

    await source.selectOption("semicubicalCusp");
    await study.getByRole("slider", { name: "Curve station", exact: true }).press("Home");
    await expect(study.getByText(/^Osculating radius/)).toBeVisible();
    const canvas = study.getByTestId("curve-viewer-canvas").locator("canvas");
    await canvas.evaluate(element => { element.setAttribute("data-cusp-probe", "initial"); });
    await study.getByRole("button", { name: "Next singular station" }).click();
    await expect(study.getByRole("status")).toContainText("No finite osculating circle at this station.");
    await expect(study.getByText(/^Osculating radius/)).toHaveCount(0);
    expect(await canvas.getAttribute("data-cusp-probe")).toBe("initial");
    await study.getByRole("slider", { name: "Curve station", exact: true }).press("End");
    await study.getByTestId("study-full-workspace").click();
    await expect(page.getByRole("slider", { name: "Curve probe position", exact: true })).toHaveValue("1");
  } finally {
    await closeSurfaceApp(ctx);
  }
});

test("Guided Curves cancels a held sweep and keeps the replacement result", async () => {
  const ctx = await launchSurfaceApp();
  try {
    const { page } = ctx;
    await resetSurfaceAppState(page);
    await page.getByRole("button", { name: "Curves", exact: true }).first().click();
    await page.getByTestId("open-module-study").click();
    const study = page.getByTestId("module-study");
    await study.getByLabel("Curve source").selectOption("helix3d");
    await page.evaluate(() => {
      const post = Worker.prototype.postMessage;
      Worker.prototype.postMessage = function(this: Worker, message: unknown, options?: Transferable[] | StructuredSerializeOptions) {
        const request = message as { evaluator?: object; settings?: { outputMode?: string } };
        if (request?.evaluator && request.settings?.outputMode === "tube") {
          Worker.prototype.postMessage = post;
          const receive = this.onmessage;
          this.onmessage = event => {
            window.addEventListener("deliver-cancelled-sweep", () => receive?.call(this, event), { once: true });
            document.documentElement.dataset.heldSweep = "true";
          };
        }
        Reflect.apply(post, this, options === undefined ? [message] : [message, options]);
      };
    });
    await study.getByRole("navigation", { name: "Curves study steps" }).getByRole("button", { name: /Sweep/ }).click();
    await expect(page.locator("html")).toHaveAttribute("data-held-sweep", "true");
    await study.getByRole("button", { name: "Cancel sweep" }).click();
    await expect(study.getByText("Sweep cancelled.")).toBeVisible();
    const handoff = study.getByRole("button", { name: "Open snapshot in Mesh" });
    await expect(handoff).toHaveCount(0);
    await study.getByLabel("Ribbon", { exact: true }).check();
    await expect(handoff).toBeVisible();
    const faces = study.getByText("Triangles", { exact: true }).locator("..").locator("dd");
    const before = await faces.innerText();
    await page.evaluate(() => window.dispatchEvent(new Event("deliver-cancelled-sweep")));
    await expect(faces).toHaveText(before);
    await handoff.click();
    await expect(study).toHaveCount(0);
  } finally { await closeSurfaceApp(ctx); }
});

test("a recorded Mesh section keeps an exact Curves probe and sweeps back to Mesh", async () => {
  const ctx = await launchSurfaceApp();
  try {
    const { page } = ctx;
    await resetSurfaceAppState(page);
    await page.getByRole("button", { name: "Mesh", exact: true }).first().click();
    await page.getByRole("button", { name: "Mesh presets", exact: true }).first().click();
    await page.getByTestId("mesh-preset-card-mesh_box").click();
    await page.getByTestId("open-module-study").click();
    const study = page.getByTestId("module-study");
    await study.getByRole("navigation", { name: "Mesh study steps" }).getByRole("button", { name: /Sections/ }).click();
    await study.getByRole("button", { name: "Open path in Curves" }).click();
    await page.getByTestId("open-module-study").click();
    await expect(study.getByRole("heading", { name: "Recorded path" })).toBeVisible();
    const exact = study.getByRole("spinbutton", { name: "Distance along path (%) value" });
    await exact.fill("23.7");
    await exact.press("Enter");
    await expect(study.getByRole("button", { name: "Return to exact Curves probe" })).toBeVisible();
    await study.getByRole("navigation", { name: "Curves study steps" }).getByRole("button", { name: /Recorded sweep/ }).click();
    const handoff = study.getByRole("button", { name: "Open snapshot in Mesh" });
    const error = study.getByRole("alert");
    await expect(handoff.or(error)).toBeVisible();
    expect(await error.allTextContents()).toEqual([]);
    await handoff.click();
    await expect(study).toHaveCount(0);
    await page.getByTestId("open-module-study").click();
    await expect(study.getByRole("navigation", { name: "Mesh study steps" })).toBeVisible();
  } finally { await closeSurfaceApp(ctx); }
});
