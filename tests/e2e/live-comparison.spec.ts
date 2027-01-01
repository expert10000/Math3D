import { test } from "@playwright/test";
import { inspectLiveComparison } from "./helpers/liveComparison";
import { launchSurfaceApp, resetSurfaceAppState, closeSurfaceApp } from "./helpers/surfaceAppHarness";
test("desktop compares native meshes and returns the selected child",async({},info)=>{
  const app=await launchSurfaceApp();
  try { await resetSurfaceAppState(app.page); await inspectLiveComparison(app.page,info); }
  finally {await closeSurfaceApp(app);}
});
