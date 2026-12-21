import {expect, test} from "@playwright/test";
test("Geometry desktop header retains one row and a usable Project tools dialog",async({page})=>{
  await page.addInitScript(()=>localStorage.setItem("math3d.computeEngines.firstLaunchSeen","1"));
  await page.setViewportSize({width:1600,height:900});
  await page.goto("/");
  await page.getByTestId("workspace-nav-geometry").click();
  const procedural = page.getByTestId("geometry-mode-procedural");
  if (await procedural.getAttribute("aria-pressed") !== "true") {
    if (!(await procedural.isVisible())) await page.getByTestId("geometry-mode-workflow-expand").click();
    await procedural.click();
  }
  await page.getByTestId("geometry-primary-create").click();
  const panel=page.getByTestId("geometry-left-panel");
  await expect(panel.getByRole("button",{name:"Create at origin",exact:true})).toBeVisible();
  const tools=page.getByRole("button",{name:"Project tools",exact:true});
  const rect=await tools.boundingBox(),back=await page.getByRole("button",{name:"Workspace back"}).boundingBox();
  expect(Math.abs(rect!.y-back!.y)).toBeLessThan(10);
  await tools.click();
  await expect(page.getByRole("dialog",{name:"Project tools"})).toBeVisible();
});
