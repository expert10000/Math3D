import { clickGeometryControl } from "../helpers/geometryControl";
import {test,expect} from "@playwright/test";
import {launchSurfaceApp,closeSurfaceApp,resetSurfaceAppState,resizeSurfaceAppWindow,type LaunchedSurfaceApp} from "./helpers/surfaceAppHarness";

test("Explore completion also requires a committed creation or transform",async({},info)=>{
  let app:LaunchedSurfaceApp|null=null;
  try{
    app=await launchSurfaceApp();const page=app.page;await resetSurfaceAppState(page);await resizeSurfaceAppWindow(app,1680,1100);
    await page.getByTestId("workspace-nav-geometry").click();await clickGeometryControl(page, "geometry-mode-procedural");
    const journey=page.getByTestId("geometry-journey"),status=journey.getByTestId("geometry-journey-task-status");
    const open=async(query:string,id:string)=>{await journey.getByTestId("geometry-journey-browse").click();await journey.getByRole("textbox",{name:"Find a Geometry task"}).fill(query);await journey.getByTestId(`geometry-journey-task-${id}`).click();};
    await open("Primitives and reference geometry","primitive");await expect(status).toHaveText("Add an object to complete this step.");
    await expect(journey.getByTestId("geometry-journey-browse")).toBeFocused();
    await page.getByTestId("geometry-construct-commit").click();await expect(status).toHaveText("Object added.");
    await open("Move, rotate and scale","move");await expect(status).toHaveText("Apply a transform to the selected object to continue.");
    await page.getByTestId("geometry-transform-position-x").fill("4");await expect(status).toHaveText("Transform applied.");
    await page.screenshot({path:info.outputPath("journey-explore-action-completion.png"),fullPage:true});
  }finally{await closeSurfaceApp(app);}
});

test("guided viewer placement waits for a new click and moves the bound source without duplication",async({},info)=>{
  let app:LaunchedSurfaceApp|null=null;
  try{
    app=await launchSurfaceApp();const page=app.page;await resetSurfaceAppState(page);await resizeSurfaceAppWindow(app,1680,1100);
    await page.getByTestId("workspace-nav-geometry").click();await clickGeometryControl(page, "geometry-mode-procedural");
    const journey=page.getByTestId("geometry-journey"),next=journey.getByRole("button",{name:"Next →",exact:true});
    await journey.getByTestId("geometry-journey-browse").click();await journey.getByRole("button",{name:"Guided",exact:true}).click();
    await journey.getByRole("combobox",{name:"Guided Journey"}).selectOption("build-inspect");
    await page.getByTestId("geometry-construct-commit").click();await expect(next).toBeEnabled();
    await journey.getByTestId("geometry-journey-browse").click();
    const canvas=page.getByTestId("main-viewer").getByTestId("surface-viewer-canvas-host").locator("canvas");
    const clickCenter=async()=>{const box=(await canvas.boundingBox())!;await canvas.click({position:{x:box.width*.5,y:box.height*.5}});};
    await clickCenter();
    await expect.poll(()=>page.evaluate(()=>JSON.parse(localStorage.getItem("math3d.geometry.editSession.v1")??"{}").proceduralPick)).not.toBeNull();
    await next.click();await expect(next).toBeDisabled();
    const status=journey.getByTestId("geometry-journey-task-status");
    await expect(status).toHaveText("Click to place Box · Esc to stop");
    const bounds=(await canvas.boundingBox())!;
    await canvas.hover({position:{x:bounds.width*.5,y:bounds.height*.5}});
    await expect(status).toHaveAttribute("data-phase","previewing");
    await expect(status).toHaveText("Click to confirm placement of Box · Esc to stop");
    await expect.poll(()=>page.evaluate(()=>JSON.parse(localStorage.getItem("math3d.geometry.editSession.v1")??"{}").proceduralPick)).toBeNull();
    await expect(next).toBeDisabled();
    await clickCenter();await expect(next).toBeEnabled();
    await expect(status).toHaveText("Placement applied.");
    await page.getByTestId("geometry-professional-panel-analysis").click();await page.getByTestId("geometry-open-report").click();
    await expect(page.getByTestId("geometry-report").locator(".geometry-report-source")).toHaveCount(2);
    await page.screenshot({path:info.outputPath("journey-native-viewer-placement.png"),fullPage:true});
  }finally{await closeSurfaceApp(app);}
});

test("compact guided study follows creation, requires actual edits, saves a Project template and previews repeat actions",async({},info)=>{
  test.setTimeout(360000);let app:LaunchedSurfaceApp|null=null;
  try{
    app=await launchSurfaceApp();const page=app.page;const errors:string[]=[];page.on("pageerror",error=>errors.push(error.message));
    await resetSurfaceAppState(page);await resizeSurfaceAppWindow(app,1680,1100);
    await page.getByTestId("workspace-nav-geometry").click();await clickGeometryControl(page, "geometry-mode-procedural");
    const journey=page.getByTestId("geometry-journey"),report=page.getByTestId("geometry-report");
    const browser=page.locator("#geometry-journey-browser"),next=journey.getByRole("button",{name:"Next →",exact:true});
    const state=()=>page.evaluate(()=>JSON.parse(localStorage.getItem("math3d.geometryJourney.v1")??"{}"));
    const selection=()=>page.evaluate(()=>JSON.parse(localStorage.getItem("math3d.geometry.editSession.v1")??"{}").selectedObjectId);
    const browse=async()=>{if(await browser.isHidden())await journey.getByTestId("geometry-journey-browse").click();};
    await expect(browser).toBeHidden();await expect(page.getByTestId("geometry-workflow-strip")).toBeVisible();
    const compactHeight=(await page.getByTestId("workspace-header").boundingBox())!.height;
    await page.screenshot({path:info.outputPath("journey-compact-desktop.png"),fullPage:true});
    await browse();expect((await page.getByTestId("workspace-header").boundingBox())!.height).toBeGreaterThan(compactHeight);
    await journey.getByRole("button",{name:"Guided",exact:true}).click();
    await journey.getByRole("combobox",{name:"Guided Journey"}).selectOption("build-inspect");
    await expect(next).toBeDisabled();await expect(journey.getByRole("button",{name:"Mark reviewed",exact:true})).toHaveCount(0);
    const original=await selection();
    await page.getByTestId("geometry-construct-tool-primitive-box").click();await page.getByTestId("geometry-construct-commit").click();
    await expect(next).toBeEnabled();const created=(await state()).run.sourceId;expect(created).not.toBe(original);expect(await selection()).toBe(created);
    await expect(journey.locator(".geometry-journey-source")).toContainText("Study target: Box");
    await next.click();await expect(browser).toBeHidden();await expect(next).toBeDisabled();
    // Applying a numeric placement uses the same native transform handler as viewer placement.
    // Merely opening its panel cannot complete either action step.
    await page.getByTestId("geometry-professional-tool-modify").click();await expect(next).toBeDisabled();
    await page.getByTestId("geometry-transform-position-x").fill("2");
    await expect(journey.getByTestId("geometry-journey-task-status")).toHaveText("Placement applied.");
    await next.click();await expect(next).toBeDisabled();
    await page.getByTestId("geometry-transform-position-x").fill("3");
    await expect(journey.getByTestId("geometry-journey-task-status")).toHaveText("Transform applied.");
    await next.click();await expect(report).toBeVisible();expect(await selection()).toBe(created);
    const metrics=report.getByTestId("geometry-report-section-measurements");
    await metrics.getByRole("button",{name:"Compute",exact:true}).click();
    await expect(metrics.locator('.geometry-report-result[data-status="current"]')).toHaveCount(1);
    await expect(page.getByTestId("app-status-bar")).toContainText("Calculation completed");
    await report.getByTestId(`geometry-report-source-${original}`).click();expect(await selection()).toBe(original);
    await expect(journey.locator(".geometry-journey-source")).toContainText("Study target: Box");
    await expect(next).toBeEnabled();await next.click();
    expect(await selection()).toBe(created);
    await expect(page.getByTestId("geometry-scene-topology")).toBeVisible();
    await page.getByRole("button",{name:"Compute topology in report",exact:true}).click();
    await expect(report.getByTestId("geometry-report-section-topology").locator('.geometry-report-result[data-status="current"]')).toHaveCount(1);
    await expect(next).toBeEnabled();await next.click();
    await report.getByRole("button",{name:"Save",exact:true}).click();
    await expect(journey.locator(".geometry-journey-progress")).toHaveText("6/6 complete");
    await journey.getByTestId("geometry-journey-open-templates").click();const dialog=page.getByTestId("geometry-journey-templates");
    await dialog.getByRole("textbox",{name:"Journey template name",exact:true}).fill("Box measurement study");
    await dialog.getByTestId("geometry-journey-save-template").click();
    await expect.poll(async()=>(await state()).templates.length).toBe(1);
    const template=(await state()).templates[0];expect(template.actions.primitive.kind).toBe("create");expect(template.actions.move.kind).toBe("transform");
    const completedRun=(await state()).run.id;
    await dialog.getByRole("button",{name:"Close Journey templates",exact:true}).click();await browse();
    await journey.getByRole("combobox",{name:"Guided Journey"}).selectOption(template.id);
    await expect(dialog.getByTestId("geometry-journey-template-preview")).toBeVisible();expect((await state()).run.id).toBe(completedRun);
    await dialog.getByRole("button",{name:"Close Journey templates",exact:true}).click();
    await journey.getByTestId("geometry-journey-open-templates").click();
    await dialog.getByRole("button",{name:"Edit inputs & preview",exact:true}).click();
    await dialog.getByRole("textbox",{name:"Template object name primitive",exact:true}).fill("Repeated wide box");
    await dialog.getByRole("spinbutton",{name:"Template primitive width",exact:true}).fill("2.5");
    const actionCount=(await state()).run.actions.length;
    await page.screenshot({path:info.outputPath("journey-template-input-preview.png"),fullPage:true});
    expect((await state()).run.actions.length).toBe(actionCount);expect(await selection()).toBe(created);
    await dialog.getByTestId("geometry-journey-start-template").click();
    expect((await state()).run.actions).toEqual([]);await expect(next).toBeDisabled();expect(await selection()).toBe(created);
    await journey.getByTestId("geometry-journey-open-templates").click();
    await dialog.getByTestId("geometry-journey-preview-step").click();
    await expect(dialog.getByTestId("geometry-journey-step-preview")).toContainText("a new object");expect(await selection()).toBe(created);
    await dialog.getByTestId("geometry-journey-apply-step").click();
    await expect(next).toBeEnabled();const repeated=(await state()).run.sourceId;expect(repeated).not.toBe(created);expect(await selection()).toBe(repeated);
    await clickGeometryControl(page, "geometry-professional-panel-object");await expect(page.getByTestId("geometry-object-param-width")).toHaveValue("2.5");
    await next.click();await expect(next).toBeDisabled();
    await journey.getByTestId("geometry-journey-open-templates").click();await dialog.getByTestId("geometry-journey-preview-step").click();
    await dialog.getByTestId("geometry-journey-apply-step").click();await expect(next).toBeEnabled();
    await next.click();await expect(next).toBeDisabled();
    // Save the edited plan while a transform is pending. Restoration must not apply it.
    await page.getByTestId("projects-toggle").click();const projects=page.getByTestId("project-explorer-panel");
    await projects.getByTestId("project-new-geometry-mesh").click({timeout:90000});await projects.getByTestId("project-title").fill("Reusable Geometry study");
    await projects.getByTestId("project-save").click();await expect(projects.getByTestId("project-message")).toContainText("Saved",{timeout:30000});
    await page.evaluate(()=>localStorage.removeItem("math3d.geometryJourney.v1"));await page.reload();
    await page.getByTestId("projects-toggle").click();await projects.getByTestId("project-view-saved").click();
    await projects.getByTestId("project-restore-saved").click();await projects.getByTestId("project-import-open").click();
    await expect(page.getByTestId("project-geometry-editor")).toBeVisible();await page.getByTestId("workspace-nav-geometry").click();
    await expect(next).toBeDisabled();expect((await state()).templates).toHaveLength(1);
    await expect(page.getByRole("button",{name:"Stop placing",exact:true})).toHaveCount(0);
    expect((await state()).run.plan.actions.primitive.object.params.width).toBe(2.5);expect((await state()).run.sourceId).toBe(repeated);
    expect((await state()).run.actions).toHaveLength(2);expect(await selection()).toBe(repeated);
    await journey.getByTestId("geometry-journey-open-templates").click();await dialog.getByTestId("geometry-journey-preview-step").click();
    await dialog.getByTestId("geometry-journey-apply-step").click();await expect(next).toBeEnabled();
    await next.click();await expect(next).toBeDisabled();
    await journey.getByTestId("geometry-journey-open-templates").click();await dialog.getByTestId("geometry-journey-preview-step").click();
    await dialog.getByTestId("geometry-journey-apply-step").click();await expect(next).toBeEnabled();
    await next.click();await expect(next).toBeDisabled();
    await journey.getByTestId("geometry-journey-open-templates").click();await dialog.getByTestId("geometry-journey-preview-step").click();
    await dialog.getByTestId("geometry-journey-apply-step").click();await expect(next).toBeEnabled();
    await next.click();await journey.getByTestId("geometry-journey-open-templates").click();await dialog.getByTestId("geometry-journey-preview-step").click();
    await dialog.getByTestId("geometry-journey-apply-step").click();
    await expect(journey.locator(".geometry-journey-progress")).toHaveText("6/6 complete");
    await resizeSurfaceAppWindow(app,980,900);await expect(page.getByTestId("geometry-workflow-strip")).toBeVisible();
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
    await page.screenshot({path:info.outputPath("journey-completed-laptop.png"),fullPage:true});
    expect(errors).toEqual([]);
  }finally{await closeSurfaceApp(app);}
});
