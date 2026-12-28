import {expect,test} from "@playwright/test";
import {readFile} from "node:fs/promises";
import {closeSurfaceApp,launchSurfaceApp,resetSurfaceAppState,resizeSurfaceAppWindow,type LaunchedSurfaceApp} from "./helpers/surfaceAppHarness";
test("editable recipes retain exact evaluators, lifecycle and regeneration after restart",async()=>{
  let ctx:LaunchedSurfaceApp|null=null;
  try{
    ctx=await launchSurfaceApp();const page=ctx.page;await resetSurfaceAppState(page);await resizeSurfaceAppWindow(ctx,1440,1000);
    await page.getByRole("button",{name:"Curves",exact:true}).first().click();await page.getByTestId("curve-panel-scene").click();
    const scene=page.getByTestId("curve-scene-panel"),recipes=page.getByTestId("curve-scene-recipes");
    await scene.getByRole("button",{name:"New 2D Curve",exact:true}).click();
    await recipes.getByLabel("Scene recipe operation").selectOption("reverse");await recipes.getByRole("button",{name:"Commit evaluator recipe",exact:true}).click();
    await expect(scene.getByTestId("curve-scene-entry")).toHaveCount(2);
    const initial=await page.evaluate(()=>JSON.parse(localStorage.getItem("math3d.curveAnalysis.workspace.v1")!)),derivedId=initial.scene.activeId;
    expect(initial.scene.entries[1].definition.representation).toBe("derived");expect(JSON.parse(initial.scene.entries[1].definition.source.settings.recipe).inputs[0].identity.curveId).toBe(initial.scene.entries[0].id);
    await recipes.getByRole("button",{name:"Freeze recipe",exact:true}).click();await expect(scene.getByTestId("curve-scene-entry").last()).toContainText("frozen");
    await scene.getByRole("button",{name:"Curve 1",exact:true}).click();await scene.getByLabel("Scene curve y expression").fill("2*t");await scene.getByRole("button",{name:"Apply scene definition",exact:true}).click();
    await scene.getByTestId("curve-scene-entry").last().getByRole("button").first().click();
    await recipes.getByRole("button",{name:"Resume recipe",exact:true}).click();await expect(scene.getByTestId("curve-scene-entry").last()).toContainText("stale");
    await recipes.getByRole("button",{name:"Apply parameters and regenerate",exact:true}).click();await expect(recipes.getByRole("status")).toContainText("retained");
    const regenerated=await page.evaluate(()=>JSON.parse(localStorage.getItem("math3d.curveAnalysis.workspace.v1")!));
    expect(regenerated.scene.entries[1].id).toBe(derivedId);expect(regenerated.scene.entries[1].definition.identity.curveRevision).toBe(2);expect(regenerated.scene.entries[1].origin.sources[0].revision).toBe(2);
    await page.reload();await page.getByRole("button",{name:"Curves",exact:true}).first().click();await page.getByTestId("curve-panel-scene").click();
    await expect(recipes.getByLabel("Retained recipe parameters")).toBeVisible();await recipes.getByRole("button",{name:"Detach recipe",exact:true}).click();
    await expect(scene.getByTestId("curve-scene-entry").last()).toContainText("detached");
    const detached=await page.evaluate(()=>JSON.parse(localStorage.getItem("math3d.curveAnalysis.workspace.v1")!));
    expect(detached.scene.entries[1].definition.dependencies).toHaveLength(0);expect(detached.sceneEvidence.length).toBeGreaterThanOrEqual(4);
  }finally{await closeSurfaceApp(ctx);}
});

test("a crossing inward offset retains its bounded contact warning after reopen", async () => {
  const ctx = await launchSurfaceApp();
  try {
    const { page } = ctx;
    await resetSurfaceAppState(page);
    await resizeSurfaceAppWindow(ctx, 1440, 1000);
    const openScene = async () => {
      await page.getByRole("button", { name: "Curves", exact: true }).first().click();
      await page.getByTestId("curve-panel-scene").click();
    };
    await openScene();
    const scene = page.getByTestId("curve-scene-panel");
    await scene.getByRole("button", { name: "New 2D Curve", exact: true }).click();
    await scene.getByLabel("Scene curve y expression").fill("(2*t-1)^2");
    await scene.getByRole("button", { name: "Apply scene definition", exact: true }).click();
    const recipes = page.getByTestId("curve-scene-recipes");
    await recipes.getByLabel("Scene recipe operation").selectOption("offset");
    await recipes.getByLabel("Recipe offset distance").fill("0.15");
    await recipes.getByRole("button", { name: "Preview recipe", exact: true }).click();
    await expect(recipes.getByRole("status")).toContainText("Possible offset crossing between t =");
    await recipes.getByRole("button", { name: "Commit evaluator recipe", exact: true }).click();
    await expect(scene.getByTestId("curve-scene-entry")).toHaveCount(2);

    await page.reload();
    await openScene();
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("math3d.curveAnalysis.workspace.v1")!));
    expect(saved.scene.entries[1].definition.warnings).toEqual(expect.arrayContaining([
      expect.stringContaining("Possible offset crossing between t ="),
    ]));
    expect(saved.scene.entries[0].definition.source.expressions.y).toBe("(2*t-1)^2");
  } finally {
    await closeSurfaceApp(ctx);
  }
});

test("fits point data, drags native spline handles, constrains real source pairs and exports evidence",async({},info)=>{
  test.setTimeout(240_000);let ctx:LaunchedSurfaceApp|null=null;
  try{
    ctx=await launchSurfaceApp();const page=ctx.page;await resetSurfaceAppState(page);await resizeSurfaceAppWindow(ctx,1440,1000);
    await page.getByRole("button",{name:"Curves",exact:true}).first().click();await page.getByTestId("curve-panel-scene").click();
    const scene=page.getByTestId("curve-scene-panel");await scene.getByText("Curve laboratory · contacts, distance, spline, exchange",{exact:true}).click();
    const lab=scene.getByTestId("curve-scene-laboratory");await lab.getByRole("button",{name:"Fit & exchange",exact:true}).click();
    const fit=lab.getByTestId("curve-scene-exchange");await fit.getByLabel("Curve point input").fill("x,y\n0,0\n1,1\n2,2\n3,3\n4,4\n5,5");
    await fit.getByLabel("Imported curve name").fill("Spline A");await fit.getByLabel("Point curve units").fill("m");await fit.getByLabel("Fit degree",{exact:true}).fill("3");await fit.getByLabel("Fit control count").fill("4");await fit.getByLabel("Fit tolerance",{exact:true}).fill("0.0001");
    await fit.getByRole("button",{name:"Preview and retain point fit",exact:true}).click();await expect(fit.getByRole("status")).toContainText("Fit accepted");
    await fit.getByRole("button",{name:"Commit fitted spline",exact:true}).click();await expect(scene.getByTestId("curve-scene-entry")).toHaveCount(1);
    await expect(page.getByTestId("curve-scene-active-caption")).toContainText("Spline A");expect((await page.getByTestId("curve-viewer-canvas").boundingBox())!.width).toBeGreaterThan(300);
    const sourcePath=info.outputPath("fitted-curve.json");await ctx.app.evaluate(({session},target)=>session.defaultSession.once("will-download",(_event,item)=>item.setSavePath(target)),sourcePath);
    await fit.getByRole("button",{name:"Export curve JSON",exact:true}).click();await expect.poll(async()=>readFile(sourcePath,"utf8").catch(()=>"")).toContain("math3d.curve-source");
    const source=JSON.parse(await readFile(sourcePath,"utf8"));expect(source.definition.source.settings.fitStudy).toBeTruthy();expect(source.definition.units.position).toBe("m");
    for(const format of ["CSV","SVG","OBJ"] as const){const target=info.outputPath(`fitted-curve.${format.toLowerCase()}`);await ctx.app.evaluate(({session},path)=>session.defaultSession.once("will-download",(_event,item)=>item.setSavePath(path)),target);await fit.getByRole("button",{name:`Export curve ${format}`,exact:true}).click();await expect.poll(async()=>readFile(target,"utf8").catch(()=>"")).toContain(format==="CSV"?"segment,t,x,y,z,valid":format==="SVG"?"<metadata>":"\nl ");}
    await scene.getByRole("button",{name:"Duplicate active Curve",exact:true}).click();await expect(scene.getByTestId("curve-scene-entry")).toHaveCount(2);
    await lab.getByRole("button",{name:"Spline tools",exact:true}).click();const tools=lab.getByTestId("curve-scene-spline-tools");
    await tools.getByTestId("scene-spline-handle-1").focus();await page.keyboard.press("ArrowRight");await expect(tools.getByRole("status")).toContainText("Moved spline handle");
    const handle=tools.getByTestId("scene-spline-handle-1");await handle.scrollIntoViewIfNeeded();const box=await handle.boundingBox();expect(box).not.toBeNull();
    await page.mouse.move(box!.x+box!.width/2,box!.y+box!.height/2);await page.mouse.down();await page.mouse.move(box!.x+box!.width/2+12,box!.y+box!.height/2-7,{steps:5});await page.mouse.up();
    await expect(tools.getByRole("status")).toContainText("Moved spline handle");
    await tools.getByRole("button",{name:"Elevate scene degree",exact:true}).click();await expect(tools.getByRole("status")).toContainText("Elevated spline degree");
    await tools.getByLabel("Scene knot parameter").fill("0.5");await tools.getByRole("button",{name:"Insert scene knot",exact:true}).click();await expect(tools.getByRole("status")).toContainText("Inserted spline knot");
    await scene.getByRole("button",{name:"Select all curves",exact:true}).click();await tools.getByLabel("Scene join continuity").selectOption("G2");await tools.getByRole("button",{name:"Constrain selected spline pair",exact:true}).click();await expect(tools.getByRole("status")).toContainText("Applied G2");
    await lab.getByRole("button",{name:"Evidence",exact:true}).click();const evidence=lab.getByTestId("curve-scene-workflow-evidence");await expect(evidence).toContainText("After curvature-vector jump");
    const pdfPath=info.outputPath("spline-continuity-workflow.pdf");await ctx.app.evaluate(({dialog},target)=>{dialog.showSaveDialog=async()=>({canceled:false,filePath:target});},pdfPath);
    await evidence.getByRole("button",{name:"Export workflow PDF",exact:true}).click();await expect(evidence.getByRole("status")).toContainText("Workflow PDF saved");expect((await readFile(pdfPath)).subarray(0,5).toString()).toBe("%PDF-");
    const saved=await page.evaluate(()=>JSON.parse(localStorage.getItem("math3d.curveAnalysis.workspace.v1")!));
    expect(saved.scene.entries[1].definition.source.settings.degree).toBe(4);expect(saved.scene.entries[1].definition.source.knots).toContain(.5);expect(saved.sceneEvidence.some((e:any)=>e.kind==="fit")).toBe(true);expect(saved.sceneEvidence.at(-1).summary["After curvature-vector jump"]).toBeLessThan(1e-6);
    await page.screenshot({path:info.outputPath("spline-workflow-evidence.png")});
    const construction=page.getByTestId("curve-scene-construction");await construction.getByLabel("Scene surface operation").selectOption("extrusion");await construction.getByRole("button",{name:"Commit scene surface construction",exact:true}).click();
    await expect(page.getByTestId("curve-construction-count")).toContainText("Saved constructions: 1");await scene.getByRole("button",{name:"Spline A",exact:true}).click();
    await page.getByRole("button",{name:"Open Surface",exact:true}).first().click();await expect(page.getByTestId("curve-construction-surface-lineage")).toContainText("extrusion");
    await page.getByTestId("curve-construction-return-source").click();await expect(page.getByTestId("curve-scene-active-caption")).toContainText("Spline A copy");
    await page.reload();await page.getByRole("button",{name:"Curves",exact:true}).first().click();await page.getByTestId("curve-panel-scene").click();
    const restored=await page.evaluate(()=>JSON.parse(localStorage.getItem("math3d.curveAnalysis.workspace.v1")!));expect(restored.sceneEvidence).toEqual(saved.sceneEvidence);
  }finally{await closeSurfaceApp(ctx);}
});
