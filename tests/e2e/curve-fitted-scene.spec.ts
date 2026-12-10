import { expect,test } from "@playwright/test";
import { closeSurfaceApp,launchSurfaceApp,resetSurfaceAppState,openLastSavedProject,type LaunchedSurfaceApp } from "./helpers/surfaceAppHarness";

test("worker fits become editable scene sources with historical residuals after save and restart",async()=>{
  test.setTimeout(300_000);let ctx:LaunchedSurfaceApp|null=null;
  try{
    ctx=await launchSurfaceApp();let page=ctx.page;await resetSurfaceAppState(page);
    await page.getByRole("button",{name:"Curves",exact:true}).first().click();
    await page.getByTestId("curve-inspector").getByTestId("shared-inspector-tab-selection").click();
    await page.getByRole("combobox",{name:"Selection view"}).selectOption("sampling");
    const worker=page.getByTestId("curve-worker-panel");await worker.getByTestId("curve-worker-operation").selectOption("spline-fit");
    await worker.getByLabel("Fit control points",{exact:true}).fill("16");await worker.getByLabel("Fit tolerance",{exact:true}).fill("0.01");
    await worker.getByTestId("curve-worker-run").click();await expect(worker.getByTestId("curve-worker-fit-result")).toContainText("Measured tolerance met");
    await worker.getByTestId("curve-worker-fit-edit").click();
    let scene=page.getByTestId("curve-scene-panel");await expect(scene.getByTestId("curve-scene-entry")).toHaveCount(1);
    await expect(scene.getByTestId("scene-fitted-spline-status")).toContainText("Current geometry matches the creation fit");
    const original=await page.evaluate(()=>JSON.parse(localStorage.getItem("math3d.curveAnalysis.workspace.v1")!).scene.entries[0]);
    expect(original.definition.representation).toBe("b-spline");expect(original.definition.source.controlPoints).toHaveLength(16);
    const fitStudy=original.definition.source.settings.fitStudy;expect(JSON.parse(fitStudy).source.curveId).toBe("circle2d");
    await scene.getByTestId("curve-control-1").click();const y=Number(await scene.getByLabel("Control y",{exact:true}).inputValue());
    await scene.getByLabel("Control y",{exact:true}).fill(String(y+.25));await scene.getByTestId("curve-spline-apply-control").click();
    await expect(scene.getByTestId("scene-fitted-spline-status")).toContainText("Source spline has been edited");
    await scene.getByLabel(`Lock ${original.name}`,{exact:true}).check();await expect(scene.getByTestId("curve-spline-apply-control")).toBeDisabled();
    await scene.getByLabel(`Lock ${original.name}`,{exact:true}).uncheck();
    await scene.getByTestId("curve-spline-selection-mode").selectOption("knot");
    await scene.getByRole("button",{name:"Insert midpoint knot",exact:true}).click();
    const edited=await page.evaluate(()=>JSON.parse(localStorage.getItem("math3d.curveAnalysis.workspace.v1")!).scene.entries[0]);
    expect(edited.id).toBe(original.id);expect(edited.definition.identity.curveRevision).toBe(3);
    expect(edited.definition.source.controlPoints).toHaveLength(17);expect(edited.definition.source.settings.fitStudy).toBe(fitStudy);
    await scene.getByRole("button",{name:"Scene reports",exact:true}).click();
    const reports=page.getByTestId("curve-scene-reports");await reports.getByRole("button",{name:"Generate scene study",exact:true}).click();
    await expect(reports.getByRole("status")).toContainText("Retained 1 complete reports");
    await page.getByRole("button",{name:"Close Curves Reports",exact:true}).click();
    await page.getByTestId("projects-toggle").click();const projects=page.getByTestId("project-explorer-panel");
    await projects.getByTestId("project-title").fill("Edited worker fit");await projects.getByTestId("project-save").click();
    await expect(projects.getByTestId("project-message")).toContainText("Saved “Edited worker fit”");
    const profile=ctx.profileDir;await ctx.app.close();ctx=await launchSurfaceApp({},profile);page=ctx.page;
    await page.getByRole("button",{name:"Curves",exact:true}).first().click();
    await openLastSavedProject(page);await page.getByTestId("projects-toggle").click();
    await page.getByRole("button",{name:"Curves",exact:true}).first().click();await page.getByTestId("curve-panel-scene").click();scene=page.getByTestId("curve-scene-panel");
    await expect(scene.getByTestId("scene-fitted-spline-status")).toContainText("creation residuals have not been remeasured for the current source");
    const restored=await page.evaluate(()=>JSON.parse(localStorage.getItem("math3d.curveAnalysis.workspace.v1")!));
    expect(restored.scene.entries[0]).toEqual(edited);expect(restored.sceneEvidence.some((e:{kind:string})=>e.kind==="fit")).toBe(true);
    expect(restored.sceneStudies).toHaveLength(1);expect(restored.reportSnapshots[0].definition.identity.curveRevision).toBe(3);
  }finally{await closeSurfaceApp(ctx);}
});
