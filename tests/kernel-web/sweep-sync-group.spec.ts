import {test} from "@playwright/test";
import {inspectSweepSyncGroup} from "../e2e/helpers/sweepSyncGroup";
test("three Project windows share a verified sweep face, Graph row and Curve station",async({page,context})=>{
  await context.addInitScript(()=>localStorage.setItem("math3d.computeEngines.firstLaunchSeen","1"));
  await page.goto("/");
  await inspectSweepSyncGroup(page,async()=>{
    const child=await context.newPage();
    await child.goto("/");
    return child;
  },offline=>context.setOffline(offline));
});
