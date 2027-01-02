import { test, expect } from "@playwright/test";
import { inspectLiveComparison } from "../e2e/helpers/liveComparison";
test("compare a Geometry source and refined Mesh in the native workspace",async({page},info)=>{
  await page.addInitScript(()=>localStorage.setItem("math3d.computeEngines.firstLaunchSeen","1"));
  await page.goto("/");
  await inspectLiveComparison(page,info);
  await page.setViewportSize({width:390,height:700});
  await page.getByRole("button",{name:"Compare meshes"}).click();
  const panes=page.getByRole("region",{name:"Live Mesh comparison"}).locator("article");
  const a=await panes.first().boundingBox(), b=await panes.last().boundingBox();
  expect(b!.y).toBeGreaterThanOrEqual(a!.y+a!.height);
  await page.setViewportSize({width:1440,height:900});
  const left=panes.first().locator("canvas"),right=panes.last().locator("canvas");
  await left.scrollIntoViewIfNeeded();
  const orbit=async()=>{
    const box=(await left.boundingBox())!;
    const x=box.x+box.width*.6,y=box.y+box.height*.52;
    await page.mouse.move(x,y); await page.mouse.down();
    await page.mouse.move(x+55,y+20,{steps:10});await page.mouse.up();
  };
  const pose=()=>panes.last().getAttribute("data-camera-position");
  await expect.poll(pose).toBeTruthy();
  const initial=await pose();
  const original=await left.elementHandle();
  await orbit();
  await expect.poll(pose).not.toEqual(initial);
  await page.getByLabel("Link cameras").uncheck();
  // Wait for OrbitControls damping to settle before comparing independent camera positions.
  let independent=await pose();
  let stable=0;
  await expect.poll(async()=>{
    const next=await pose();
    stable=next===independent ? stable+1 : 0;
    independent=next;
    return stable;
  },{intervals:[150,250]}).toBeGreaterThanOrEqual(3);
  const leftBefore=await panes.first().getAttribute("data-camera-position");
  await orbit();
  await expect.poll(()=>panes.first().getAttribute("data-camera-position")).not.toEqual(leftBefore);
  expect(await pose()).toEqual(independent);
  expect(await original!.evaluate(canvas=>canvas.isConnected)).toBe(true);

  const comparison = page.getByRole("region", { name: "Live Mesh comparison" });
  await comparison.getByLabel("Projection").selectOption("orthographic");
  await comparison.getByRole("button", { name: "Fit selected faces" }).click();
  await comparison.getByText("Viewpoints", { exact: true }).click();
  await comparison.getByLabel("Viewpoint name").fill("Independent detail");
  await comparison.getByRole("button", { name: "Save viewpoint" }).click();
  await expect(comparison.getByText("Viewpoint captured.", { exact: false })).toBeVisible();
  const savedWidth = await comparison.getByLabel("Pane width").inputValue();
  await comparison.getByLabel("Projection").selectOption("perspective");
  await comparison.getByLabel("Pane width").press("ArrowLeft");
  await comparison.getByRole("button", { name: "Restore viewpoint" }).click();
  await expect(comparison.getByLabel("Projection")).toHaveValue("orthographic");
  await expect(comparison.getByLabel("Pane width")).toHaveValue(savedWidth);
  await expect(comparison.getByLabel("Link cameras")).not.toBeChecked();
  expect(await original!.evaluate(canvas=>canvas.isConnected)).toBe(true);
});
