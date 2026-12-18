import { expect,test,type Page } from "@playwright/test";
import { launchSurfaceApp,resetSurfaceAppState,closeSurfaceApp } from "./helpers/surfaceAppHarness";

async function open(page:Page) {
  await page.getByTestId("kernel-workspace-toggle").click();
  await page.getByTestId("kernel-open-lab").click();
  return page.getByRole("region",{name:"Kernel Lab",exact:true});
}
test("Kernel Lab verifies, plots, reopens and transfers a mathematical snapshot",async()=>{
  let ctx=await launchSurfaceApp();
  try {
    await resetSurfaceAppState(ctx.page);
    const lab=await open(ctx.page);
    await lab.getByLabel("Lab input").fill("x^3 - 3*x + 1");
    await lab.getByLabel("Lab input").press("Enter");
    await expect(lab.locator("output")).toHaveText("3*x^2-3");
    await expect(lab.locator('[data-verdict="proven"]')).toBeVisible();
    await expect(lab.getByRole("img",{name:/Result plot/})).toBeVisible();
    await lab.getByText("Native derivation for this input").click();
    await lab.getByRole("button",{name:"Replay trace"}).click();
    await expect(lab).toContainText("Native replay matches");
    await lab.getByRole("button",{name:"Save run"}).click();
    await expect(lab).toContainText("Run and verification saved locally");
    const profile=ctx.profileDir;
    await ctx.app.close();
    ctx=await launchSurfaceApp({},profile);
    const reopened=await open(ctx.page);
    await reopened.getByText(/Saved runs and timings/).click();
    await reopened.getByRole("button",{name:/differentiate · x/}).click();
    await expect(reopened).toContainText("Historical result");
    await expect(reopened.locator("output")).toHaveText("3*x^2-3");
    await reopened.getByRole("button",{name:"Create Workbook"}).click();
    await expect.poll(()=>ctx.page.evaluate(()=>localStorage.getItem("math3d.workbooks.v1"))).toContain("Kernel Lab execution snapshot");
  } finally {await closeSurfaceApp(ctx);}
});
