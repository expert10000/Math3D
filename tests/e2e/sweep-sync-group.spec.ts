import {expect, test} from "@playwright/test";
import {inspectSweepSyncGroup} from "./helpers/sweepSyncGroup";
import {closeSurfaceApp,launchSurfaceApp,resetSurfaceAppState} from "./helpers/surfaceAppHarness";

test("three native windows synchronize a saved sweep and recover it offline",async()=>{
  test.setTimeout(240_000);
  const ctx=await launchSurfaceApp();
  try{
    if(process.env.MATH3D_PACKAGED_APP_EXE && !await ctx.app.evaluate(({app})=>app.isPackaged))
      throw Error("Expected an Electron ASAR package.");
    await resetSurfaceAppState(ctx.page);
    const context=ctx.page.context();
    await inspectSweepSyncGroup(ctx.page,async anchor=>{
      const opened=ctx.app.waitForEvent("window");
      await anchor.getByRole("button",{name:"Open workspace window",exact:true}).click();
      const page=await opened;
      await page.waitForLoadState("load");
      await expect(page.getByTestId("projects-toggle")).toBeVisible();
      return page;
    },offline=>context.setOffline(offline));
  }finally{await closeSurfaceApp(ctx);}
});
