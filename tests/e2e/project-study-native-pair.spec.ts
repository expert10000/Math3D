import {test,expect} from "@playwright/test";
import {readFileSync} from "node:fs";
import {resolve} from "node:path";
import {closeSurfaceApp,launchSurfaceApp,resetSurfaceAppState} from "./helpers/surfaceAppHarness";

test("saved analysis meshes open two native views without replacing the scientific comparison",async()=>{
  test.setTimeout(150_000);
  const ctx=await launchSurfaceApp();
  try{
    await resetSurfaceAppState(ctx.page);
    const page=ctx.page;
    const collection=JSON.parse(readFileSync(resolve("renderer/src/projects/examples/samsung-projects.json"),"utf8"));
    const catenoid=collection.projects.find((item:any)=>(item.project??item).metadata.title==="Catenoid");
    await page.getByTestId("projects-toggle").click();
    const projects=page.getByTestId("project-explorer-panel");
    await projects.getByTestId("project-import-file").setInputFiles({
      name:"catenoid.json",mimeType:"application/json",buffer:Buffer.from(JSON.stringify(catenoid)),
    });
    await projects.getByTestId("project-import-open").click();
    const workflow=page.getByTestId("project-saved-mesh-workflow");
    await expect(workflow).toBeVisible();
    if(await projects.isVisible())await page.getByTestId("projects-toggle").click();
    await workflow.getByTestId("project-analysis-studies").locator("summary").click();
    await workflow.getByTestId("project-analysis-run-study").click();
    const medium=await workflow.getByTestId("project-saved-mesh-choice").inputValue();
    await workflow.getByTestId("project-analysis-resolution").selectOption("17");
    await workflow.getByTestId("project-analysis-run-study").click();
    const coarse=await workflow.getByTestId("project-saved-mesh-choice").inputValue();
    expect(coarse).not.toEqual(medium);
    const comparison=workflow.getByTestId("project-study-comparison");
    await comparison.locator("summary").click();
    await comparison.getByTestId("project-comparison-left").selectOption(medium);
    await comparison.getByTestId("project-comparison-right").selectOption(coarse);
    const scale=comparison.getByTestId("project-comparison-scale");
    const limit=await scale.getAttribute("data-limit");
    await comparison.getByLabel("Native geometry views").check();
    const native=comparison.getByRole("region",{name:"Saved native mesh views"});
    await expect(native.getByTestId("surface-viewer-canvas-host")).toHaveCount(2);
    await expect(native).toContainText("2048 source triangles");
    await expect(native).toContainText("512 source triangles");
    await native.getByLabel("Link view cameras").check();
    await comparison.getByLabel("Native geometry views").uncheck();
    await expect(scale).toHaveAttribute("data-limit",limit!);
  }finally{await closeSurfaceApp(ctx);}
});
