import { expect, test, type Page } from "@playwright/test";
import { launchSurfaceApp, resetSurfaceAppState, closeSurfaceApp } from "./helpers/surfaceAppHarness";

async function openRuntime(page: Page) {
  // The compact desktop layout hides the top bar shortcut.
  await page.keyboard.press("ControlOrMeta+k");
  const palette = page.getByTestId("global-command-palette");
  await palette.locator("input").fill("Open Compute Center");
  await palette.getByTestId("command-palette-view:compute-center").click();
  await page.getByTestId("compute-center").getByRole("button", {name:"Runtimes", exact:true}).click();
  const panel = page.getByTestId("math-runtime-compute-center");
  await panel.locator(":scope > summary").click();
  return panel;
}

test("Native policy survives cold restart without trusting a cached engine", async () => {
  let ctx = await launchSurfaceApp();
  try {
    await resetSurfaceAppState(ctx.page);
    const panel = await openRuntime(ctx.page);
    await panel.getByLabel("Provider", {exact:true}).selectOption("native");
    await panel.getByLabel("Exact only").check();
    await expect(panel.getByRole("region",{name:"Engine readiness"})).toBeVisible();
    await panel.getByRole("button", {name:"Run operation"}).click();
    await expect(panel.getByRole("region", {name:"Operation result"})).toContainText('["0","2"]');
    const profile = ctx.profileDir;
    await ctx.app.close();
    ctx = await launchSurfaceApp({}, profile);
    const restored = await openRuntime(ctx.page);
    await expect(restored.getByLabel("Provider", {exact:true})).toHaveValue("native");
    await expect(restored.getByLabel("Exact only")).toBeChecked();
    await expect(restored).toContainText("Python Scientific · Unchecked");
  } finally { await closeSurfaceApp(ctx); }
});

for (const provider of ["python","sage","wolfram"] as const) {
  test("live " + provider + " agrees with Native through desktop IPC", async ({}, info) => {
    test.skip(!process.env.MATH3D_LIVE_PROVIDERS?.split(",").includes(provider), "Engine not selected for live acceptance");
    test.setTimeout(600000);
    const ctx = await launchSurfaceApp();
    try {
      await resetSurfaceAppState(ctx.page);
      const panel = await openRuntime(ctx.page);
      if (provider === "wolfram") await panel.getByLabel("Offline (exclude Wolfram)").uncheck();
      const discover = panel.getByRole("button", {name:"Discover runtimes"});
      await discover.click();
      await expect(discover).toBeEnabled({timeout:90000});
      await panel.getByLabel("Provider", {exact:true}).selectOption(provider);
      await panel.getByLabel("Compare two providers").check();
      for (const [method, text] of [["differentiate","sin(x^2)"],["factor","(x^2-1)/2"],
          ["rank","1/2 1; 1 2"],["integrate","x^2"],["simplify","sqrt(x^2)"]]) {
        await panel.getByLabel("Method", {exact:true}).selectOption(method);
        await panel.getByRole("textbox", {name:method === "rank" ? /^Rational matrix/ : /^Formula in x$/}).fill(text);
        if (method === "simplify") await panel.getByLabel("Domain", {exact:true}).selectOption("positive");
        await panel.getByRole("button", {name:"Run operation"}).click();
        await expect(panel.getByRole("region", {name:"Operation result"})).toContainText("Agreement", {timeout:95000});
        const receipt = JSON.parse(await panel.getByRole("region", {name:"Operation result"}).locator("pre").textContent() ?? "{}");
        expect(receipt.primary.backendId).toBe(provider);
        expect(receipt.comparison.backendId).toBe("native");
        expect(receipt.primary.output.method).toBe(method);
        await info.attach(provider + "-" + method, {body:JSON.stringify(receipt),contentType:"application/json"});
      }
    } finally { await closeSurfaceApp(ctx); }
  });
}
