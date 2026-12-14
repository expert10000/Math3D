import {test,expect} from "@playwright/test";
import {launchSurfaceApp,closeSurfaceApp,resetSurfaceAppState,resizeSurfaceAppWindow,type LaunchedSurfaceApp} from "./helpers/surfaceAppHarness";
import definition from "../../renderer/src/journeys/definitions/geometry-navigation.v2.json";

test("Geometry Add object opens the Gallery and placement works with the workflow collapsed", async () => {
  let app: LaunchedSurfaceApp | null = null;
  try {
    app = await launchSurfaceApp();
    const { page } = app;
    await resetSurfaceAppState(page);
    await resizeSurfaceAppWindow(app, 1680, 1100);
    await page.getByTestId("workspace-nav-geometry").click();
    await page.getByTestId("geometry-professional-action-gallery").click();
    await page.getByTestId("geometry-open-prepared-scene-5").click();
    await page.getByTestId("geometry-professional-action-gallery").click();
    await page.getByTestId("geometry-gallery-card-cone").click();

    const expandWorkflow = page.getByTestId("geometry-mode-workflow-expand");
    const collapseWorkflow = page.getByTestId("geometry-mode-workflow-collapse");
    if (await collapseWorkflow.isVisible()) await collapseWorkflow.click();
    await expect(expandWorkflow).toBeVisible();
    const scene = page.getByTestId("geometry-left-panel");
    const stats = scene.getByTestId("geometry-scene-stats");
    const addCard = scene.getByTestId("geometry-create-selected-card");
    const placeInScene = addCard.getByRole("button", { name: "Place in scene", exact: true });
    const overlay = page.getByTestId("geometry-viewport-create-overlay");
    const canvas = page.getByTestId("main-viewer").getByTestId("surface-viewer-canvas-host").locator("canvas");
    const clickPlacementPoint = async () => {
      const bounds = await canvas.boundingBox();
      expect(bounds).not.toBeNull();
      await canvas.click({ position: { x: bounds!.width * 0.65, y: bounds!.height * 0.48 } });
    };

    await expect(stats).toHaveText(/^5 objects/);
    await expect(addCard.getByRole("button", { name: "Add now", exact: true })).toHaveCount(0);
    await expect(scene.getByTestId("geometry-gallery-quick-add-cone")).toBeVisible();
    await expect(placeInScene).toBeInViewport();
    await placeInScene.press("Enter");
    await expect(overlay.getByText("Cone", { exact: true })).toBeVisible();
    await expect(overlay.getByRole("status")).toHaveText(/Click in the viewer to finish: Place by click/);
    await expect(expandWorkflow).toBeVisible();
    await clickPlacementPoint();
    await expect(overlay.getByRole("status")).toHaveText(/^Placed object at/);
    await expect(placeInScene).toBeEnabled();
    await expect(stats).toHaveText(/^6 objects/);

    const sceneTab = page.getByTestId("geometry-professional-panel-scene");
    const toolbarAdd = page.getByTestId("geometry-professional-panel-add-object");
    const objects = scene.getByTestId("unified-object-tree");
    await sceneTab.click();
    await expect(objects).toBeVisible();
    await expect(page.getByTestId("geometry-professional-shell").getByRole("button", { name: "Add & place", exact: true })).toHaveCount(0);
    await toolbarAdd.click();
    await expect(addCard).toBeVisible();
    await expect(overlay.getByRole("button", { name: "Stop placing", exact: true })).toHaveCount(0);
    await expect(stats).toHaveText(/^6 objects/);

    await sceneTab.click();
    await scene.getByRole("button", { name: "Add object", exact: true }).click();
    await expect(addCard).toBeVisible();
    await expect(stats).toHaveText(/^6 objects/);
    await scene.getByTestId("geometry-gallery-quick-add-cone").click();
    await expect(stats).toHaveText(/^7 objects/);

    await placeInScene.click();
    await expect(overlay.getByRole("status")).toHaveText(/Click in the viewer to finish: Place by click/);
    await overlay.getByRole("button", { name: "Stop placing", exact: true }).click();
    await expect(placeInScene).toBeEnabled();
    await expect(overlay.getByText(/Click in the viewer to finish/)).toHaveCount(0);

    await expandWorkflow.click();
    await expect(page.getByTestId("geometry-workflow-step-place")).toContainText("Place");
  } finally {
    await closeSurfaceApp(app);
  }
});

test("Journey stage, subflow and mode controls open their own tools and keep the breadcrumb aligned",async({},info)=>{
  test.setTimeout(240000);let app:LaunchedSurfaceApp|null=null;
  try{
    app=await launchSurfaceApp();const page=app.page;const errors:string[]=[];page.on("pageerror",error=>errors.push(error.message));
    await resetSurfaceAppState(page);await resizeSurfaceAppWindow(app,1680,1100);
    await page.getByTestId("workspace-nav-geometry").click();await page.getByTestId("geometry-mode-procedural").click();
    await page.getByTestId("geometry-open-prepared-scene-5").click();
    const journey=page.getByTestId("geometry-journey"),report=page.getByTestId("geometry-report");
    const openBrowser=async()=>{if(await journey.getByTestId("geometry-journey-browse").getAttribute("aria-expanded")==="false")await journey.getByTestId("geometry-journey-browse").click();};
    const breadcrumb=journey.getByRole("navigation",{name:"Current Journey path"});
    const source=await journey.locator(".geometry-journey-source").innerText();
    await page.getByTestId("geometry-workflow-step-analyze").click();
    await expect(report).toBeVisible();await expect(report.getByTestId("geometry-report-section-measurements")).toBeInViewport();
    const subflows=journey.getByRole("navigation",{name:"Geometry subflows"});
    // Regression: this previously changed only the child row, leaving Measurements active.
    await subflows.getByRole("button",{name:"Topology and validity",exact:true}).click();
    await expect(journey.getByTestId("geometry-journey-task-source-topology")).toHaveAttribute("aria-current","step");
    await expect(breadcrumb).toContainText("Topology and validity / Source and display topology");
    await expect(page.getByTestId("geometry-scene-topology")).toBeVisible();await expect(report).toBeHidden();
    await page.screenshot({path:info.outputPath("geometry-journey-topology-navigation.png"),fullPage:true});
    await subflows.getByRole("button",{name:"Surface curvature",exact:true}).click();
    await expect(breadcrumb).toContainText("Surface curvature / Choose the analysis basis");
    await expect(report.locator(".geometry-report-basis-controls")).toBeInViewport();
    const header=page.getByTestId("workspace-header"),viewer=page.getByTestId("main-viewer");
    await expect.poll(async()=>{const h=await header.boundingBox(),v=await viewer.boundingBox();return !!h&&!!v&&v.y>=h.y+h.height;}).toBe(true);
    await page.screenshot({path:info.outputPath("geometry-journey-report-navigation.png"),fullPage:true});
    await subflows.getByRole("button",{name:"Curves and edges",exact:true}).click();
    await expect(breadcrumb).toContainText("Curves and edges");await expect(report.getByTestId("geometry-report-section-curves")).toBeInViewport();
    await subflows.getByRole("button",{name:"Lineage and refresh",exact:true}).click();
    await expect(page.getByTestId("geometry-construction-lineage-atlas")).toBeVisible();await expect(breadcrumb).toContainText("Lineage and refresh");
    await subflows.getByRole("button",{name:"Derive and compare",exact:true}).click();
    await expect(page.getByTestId("geometry-journey-promotion-mode")).toBeInViewport();await expect(breadcrumb).toContainText("Derive and compare");
    // Mode switches expose different navigation, clear search and retain a consistent branch.
    await openBrowser();await journey.getByRole("button",{name:"Guided",exact:true}).click();
    const study=journey.getByRole("combobox",{name:"Guided Journey"});await expect(study).toBeVisible();await expect(subflows).toBeHidden();
    for(const [recipe,first] of [["build-inspect","primitive"],["geometry-mesh","derive-mesh"],["refresh","atlas"],["surface-study","basis"]]){
      await study.selectOption(recipe);await expect(journey.getByTestId(`geometry-journey-task-${first}`)).toHaveAttribute("aria-current","step");
    }
    await expect(journey.getByRole("button",{name:"Next →",exact:true})).toBeDisabled();
    await journey.getByRole("button",{name:"Mark reviewed",exact:true}).click();await journey.getByRole("button",{name:"Next →",exact:true}).click();
    await expect(journey.getByTestId("geometry-journey-task-curvature")).toHaveAttribute("aria-current","step");await expect(report.getByTestId("geometry-evidence-panel")).toBeInViewport();
    await openBrowser();await journey.getByRole("textbox",{name:"Find a Geometry task"}).fill("unused search");
    await openBrowser();await journey.getByRole("button",{name:"Explore",exact:true}).click();
    await expect(study).toBeHidden();await expect(subflows).toBeVisible();
    await expect(journey.getByRole("textbox",{name:"Find a Geometry task"})).toHaveValue("");
    await expect(subflows.getByRole("button",{name:"Surface curvature",exact:true})).toHaveAttribute("aria-pressed","true");
    // Every curated report task must reveal its target, including repeated navigation in an open report.
    const sections:Record<string,string>={metrics:"measurements","curve-analysis":"curves","mesh-compare":"comparison",advanced:"intrinsic"};
    for(const task of definition.nodes.filter(node=>node.kind==="task"&&node.route==="geometry.report")){
      await openBrowser();await journey.getByRole("textbox",{name:"Find a Geometry task"}).fill(task.label);
      await journey.getByTestId(`geometry-journey-task-${task.id}`).click();await expect(report).toBeVisible();
      await expect(breadcrumb).toContainText(task.label);
      if(sections[task.id])await expect(report.getByTestId(`geometry-report-section-${sections[task.id]}`)).toBeInViewport();
      if(task.target?.startsWith("evidence")||task.target==="resolution")await expect(report.getByTestId("geometry-evidence-panel")).toBeInViewport();
      if(task.target==="views")await expect(report.getByRole("tab",{name:"Views",exact:true})).toHaveAttribute("aria-selected","true");
      if(task.target==="compare")await expect(report.getByRole("tab",{name:"Compare",exact:true})).toHaveAttribute("aria-selected","true");
      if(task.target==="save")await expect(report.locator(".geometry-report-export")).toHaveAttribute("open","");
    }
    for(const [id,query] of [["feature-geometry-report","Geometry Report"],["feature-geometry-report-queue","Scene analysis queue"]]){
      await openBrowser();await journey.getByRole("textbox",{name:"Find a Geometry task"}).fill(query);await journey.getByTestId(`geometry-journey-task-${id}`).click();await expect(report).toBeVisible();
    }
    await expect(report.locator(".geometry-report-queue-controls")).toBeInViewport();
    await report.getByRole("tab",{name:/Registry/}).click();
    await report.locator(".geometry-report-feature").filter({hasText:"geometry.report-views ·"}).click();
    await expect(report.getByRole("tab",{name:"Views",exact:true})).toHaveAttribute("aria-selected","true");
    await expect(report.locator('.geometry-report-result[data-status="current"]')).toHaveCount(0);
    await expect(journey.locator(".geometry-journey-source")).toHaveText(source);
    await report.getByRole("button",{name:"← Journey",exact:true}).click();
    await openBrowser();await journey.getByRole("textbox",{name:"Find a Geometry task"}).fill("Geometry Journey");
    await journey.getByTestId("geometry-journey-task-feature-geometry-journey").click();
    await expect(page.getByTestId("geometry-workflow-step-place")).toHaveAttribute("aria-current","step");
    await expect(breadcrumb).toContainText("Place / More registered tools / Geometry Journey");
    await resizeSurfaceAppWindow(app,980,900);expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
    await openBrowser();await journey.getByRole("textbox",{name:"Find a Geometry task"}).fill("Choose the analysis basis");
    await journey.getByTestId("geometry-journey-task-basis").click();await expect(report).toBeVisible();
    await expect.poll(async()=>{const h=await header.boundingBox(),v=await viewer.boundingBox();return !!h&&!!v&&v.y>=h.y+h.height;}).toBe(true);
    await expect.poll(async()=>{const title=await report.getByRole("heading",{name:"Geometry Report",exact:true}).boundingBox(),panel=await report.boundingBox();return !!title&&!!panel&&title.y>=panel.y;}).toBe(true);
    await expect.poll(()=>report.locator(".geometry-report-body").evaluate(element=>element.clientHeight)).toBeGreaterThan(40);
    await openBrowser();await journey.getByRole("button",{name:"Explore",exact:true}).click();
    await page.screenshot({path:info.outputPath("geometry-journey-controls-laptop.png"),fullPage:true});
    expect(errors).toEqual([]);
  }finally{await closeSurfaceApp(app);}
});

test("horizontal Geometry Journey navigates without executing, tracks evidence and resumes a Project",async({},info)=>{
  test.setTimeout(360000);let app:LaunchedSurfaceApp|null=null;
  try{
    app=await launchSurfaceApp();const page=app.page;const errors:string[]=[];page.on("pageerror",error=>errors.push(error.message));
    await resetSurfaceAppState(page);await resizeSurfaceAppWindow(app,1680,1100);
    await page.getByTestId("workspace-nav-geometry").click();await page.getByTestId("geometry-mode-procedural").click();
    await page.getByTestId("geometry-open-prepared-scene-5").click();
    const journey=page.getByTestId("geometry-journey"),search=journey.getByRole("textbox",{name:"Find a Geometry task"});
    const openBrowser=async()=>{if(await journey.getByTestId("geometry-journey-browse").getAttribute("aria-expanded")==="false")await journey.getByTestId("geometry-journey-browse").click();};
    await expect(journey).toBeVisible();await openBrowser();
    const source=await journey.locator(".geometry-journey-source").innerText();expect(source).toMatch(/r\d/);
    await openBrowser();await search.fill("primitive");await journey.getByTestId("geometry-journey-task-primitive").click();
    await expect(page.getByTestId("geometry-construct-tool-primitive-box")).toHaveAttribute("aria-pressed","true");
    await expect(journey.locator(".geometry-journey-source")).toHaveText(source);
    await page.getByTestId("geometry-workflow-step-analyze").click();
    await expect(journey.getByRole("navigation",{name:"Geometry subflows"})).toBeVisible();
    await openBrowser();await search.fill("principal");await journey.getByTestId("geometry-journey-task-directions").click();
    const report=page.getByTestId("geometry-report");await expect(report).toBeVisible();
    await expect(report.getByTestId("geometry-evidence-panel").getByRole("checkbox",{name:"Principal directions"})).toBeChecked();
    await expect(report.locator('.geometry-report-result[data-status="current"]')).toHaveCount(0);
    await report.getByRole("button",{name:"← Journey",exact:true}).click();
    await expect(journey.getByTestId("geometry-journey-task-status")).toHaveText("Ready to compute in the tool.");
    await expect(journey.locator(".geometry-journey-source")).toHaveText(source);
    await openBrowser();await search.fill("area");await journey.getByTestId("geometry-journey-task-metrics").click();
    const metrics=report.getByTestId("geometry-report-section-measurements");
    await expect(metrics).toBeInViewport();await metrics.getByRole("button",{name:"Compute",exact:true}).click();
    await expect(metrics.locator('.geometry-report-result[data-status="current"]')).toHaveCount(1);
    await report.getByRole("button",{name:"← Journey",exact:true}).click();
    await expect(journey.getByTestId("geometry-journey-task-status")).toHaveText("Current evidence.");
    await openBrowser();await search.fill("not-a-real-geometry-tool");await expect(journey.getByRole("status")).toContainText("No tasks match");
    await openBrowser();await search.fill("Mesh quality");await journey.getByTestId("geometry-journey-task-mesh-quality").click();
    await expect(journey.getByTestId("geometry-journey-task-status")).toHaveText("Needs a retained Mesh handoff.");
    await expect(journey.locator(".geometry-journey-source")).toHaveText(source);
    await openBrowser();await search.fill("curvature");await journey.getByTestId("geometry-journey-task-basis").click();
    await expect(report.locator(".geometry-report-basis-controls")).toBeInViewport();
    await report.getByRole("button",{name:"← Journey",exact:true}).click();
    await openBrowser();await journey.getByRole("button",{name:"Guided",exact:true}).click();
    await expect(journey.getByRole("combobox",{name:"Guided Journey"})).toHaveValue("surface-study");
    await expect(journey.getByRole("button",{name:"Next →",exact:true})).toBeDisabled();
    await journey.getByRole("button",{name:"Mark reviewed",exact:true}).click();
    await expect(journey.getByRole("button",{name:"Next →",exact:true})).toBeEnabled();
    await journey.getByRole("navigation",{name:"Geometry tasks"}).getByRole("button").first().focus();
    await page.keyboard.press("End");await expect(journey.getByTestId("geometry-journey-task-save-report")).toBeFocused();
    await page.keyboard.press("Home");await expect(journey.getByTestId("geometry-journey-task-basis")).toBeFocused();
    await page.screenshot({path:info.outputPath("geometry-journey-guided-desktop.png"),fullPage:true});
    await resizeSurfaceAppWindow(app,980,900);
    expect(await journey.evaluate(element=>element.scrollWidth<=element.clientWidth+1)).toBe(true);
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
    await page.screenshot({path:info.outputPath("geometry-journey-guided-laptop.png"),fullPage:true});
    await resizeSurfaceAppWindow(app,1680,1100);
    await page.getByTestId("geometry-mode-workflow-collapse").click();
    const expand=page.getByTestId("geometry-mode-workflow-expand");await expect(expand).toBeVisible();
    await expect(journey).toBeVisible();await expect(page.getByTestId("geometry-workflow-strip")).toBeVisible();await expand.click();
    await expect(journey.getByTestId("geometry-journey-task-status")).toHaveText("Reviewed for this source revision.");
    // Saving a Project stores the native cursor and reviewed source revision. Opening it does not compute.
    await page.getByTestId("projects-toggle").click();const projects=page.getByTestId("project-explorer-panel");
    await projects.getByTestId("project-new-geometry-mesh").click({timeout:90000});await projects.getByTestId("project-title").fill("Native Geometry Journey");
    await projects.getByTestId("project-save").click();await expect(projects.getByTestId("project-message")).toContainText("Saved",{timeout:30000});
    await page.evaluate(()=>localStorage.removeItem("math3d.geometryJourney.v1"));await page.reload();
    await page.getByTestId("projects-toggle").click();await projects.getByTestId("project-view-saved").click();
    await projects.getByTestId("project-restore-saved").click();await projects.getByTestId("project-import-open").click();
    await expect(page.getByTestId("project-geometry-editor")).toBeVisible();
    await page.getByTestId("workspace-nav-geometry").click();
    if(await expand.isVisible())await expand.click();
    await openBrowser();await expect(journey.getByRole("button",{name:"Guided",exact:true})).toHaveAttribute("aria-pressed","true");
    await expect(journey.getByRole("navigation",{name:"Current Journey path"})).toContainText("Choose the analysis basis");
    await expect(journey.getByTestId("geometry-journey-task-status")).toHaveText("Reviewed for this source revision.");
    await page.getByTestId("geometry-professional-panel-object").click();
    const width=page.getByTestId("geometry-object-param-width");
    await expect(width).toBeVisible();await width.fill(String(Number(await width.inputValue())+.1));
      await expect(journey.getByTestId("geometry-journey-task-status")).toHaveText("Source changed; review again.");
    expect(errors).toEqual([]);
  }finally{await closeSurfaceApp(app);}
});
