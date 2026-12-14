import { clickGeometryControl } from "../helpers/geometryControl";
import {test,expect} from "@playwright/test";
import {launchSurfaceApp,closeSurfaceApp,resetSurfaceAppState,resizeSurfaceAppWindow,type LaunchedSurfaceApp} from "./helpers/surfaceAppHarness";
import definition from "../../renderer/src/journeys/definitions/geometry-navigation.v2.json";

test("Geometry workspace densities reclaim the top of the desktop viewport", async () => {
  let app: LaunchedSurfaceApp | null = null;
  try {
    app = await launchSurfaceApp();
    const { page } = app;
    await resetSurfaceAppState(page);
    await resizeSurfaceAppWindow(app, 1680, 1000);
    await page.getByTestId("workspace-nav-geometry").click();

    const density = page.getByTestId("geometry-workspace-density");
    const toolbar = page.getByTestId("geometry-professional-shell");
    const journey = page.getByTestId("geometry-journey");
    const stages = page.getByTestId("geometry-workflow-strip");
    const tools = page.getByTestId("geometry-tools-strip");
    const toolsToggle = page.getByTestId("geometry-context-tools-toggle");
    const viewer = page.getByTestId("main-viewer");
    const viewerTop = async () => (await viewer.boundingBox())!.y;

    await expect(density).toHaveValue("standard");
    await expect(toolbar.locator(".geometry-primary-tools button")).toHaveText(["Scene", "Create", "Construct", "Modify", "Analyze", "View"]);
    await expect(stages).toBeHidden();
    await expect(journey).toBeHidden();
    await expect(tools).toBeHidden();
    const standardTop = await viewerTop();
    expect(standardTop).toBeLessThanOrEqual(180);
    const selection = page.getByTestId("geometry-selection-options");
    await selection.click();
    await expect(page.getByTestId("geometry-object-quick-controls")).toBeVisible();
    expect(await viewerTop()).toBeCloseTo(standardTop, 0);
    await selection.click();
    await toolsToggle.click();
    await expect(tools).toBeVisible();
    await expect(journey).toBeHidden();
    await toolsToggle.click();

    await density.selectOption("guided");
    await expect(stages).toBeVisible();
    await expect(journey).toBeHidden();
    await expect(tools).toBeHidden();
    const guidedTop = await viewerTop();
    expect(guidedTop).toBeGreaterThan(standardTop);
    expect(guidedTop).toBeLessThan(standardTop + 40);
    await page.getByTestId("geometry-mode-workflow-expand").click();
    await expect(journey).toBeVisible();

    await density.selectOption("compact");
    await expect(stages).toBeHidden();
    await expect(journey).toBeHidden();
    const compactTop = await viewerTop();
    expect(compactTop).toBeLessThan(standardTop);
    await page.getByTestId("geometry-mode-workflow-expand").click();
    await expect(stages.getByRole("button", { name: /Place/ })).toBeVisible();
    await expect(journey).toBeVisible();
    await page.getByTestId("geometry-mode-workflow-collapse").click();

    const panels = page.getByTestId("geometry-toolbar-panels");
    const actions = page.getByTestId("geometry-toolbar-actions");
    const toolbarTools = page.getByTestId("geometry-toolbar-tools");
    const inlineTools = page.getByTestId("geometry-toolbar-inline");
    await panels.click();
    await expect(panels.locator(".workspace-submenu-indicator")).toHaveCount(0);
    const objectPanel = inlineTools.getByTestId("geometry-professional-panel-object");
    await expect(objectPanel).toBeVisible();
    await expect(toolbar.getByRole("button", { name: "Scene", exact: true })).toBeVisible();
    const toolbarBounds = (await toolbar.boundingBox())!;
    const commandBounds = (await objectPanel.boundingBox())!;
    expect(commandBounds.y).toBeGreaterThanOrEqual(toolbarBounds.y);
    expect(commandBounds.y + commandBounds.height).toBeLessThanOrEqual(toolbarBounds.y + toolbarBounds.height);
    expect(await viewerTop()).toBeCloseTo(compactTop, 0);
    await actions.click();
    await expect(page.getByTestId("geometry-professional-panel-object")).toBeHidden();
    await expect(page.getByTestId("geometry-professional-action-gallery")).toBeVisible();
    await actions.click();
    await expect(page.getByTestId("geometry-professional-action-gallery")).toBeHidden();
    await toolbarTools.click();
    await expect(page.getByTestId("geometry-professional-tool-navigate")).toBeVisible();
    await toolbarTools.press("Escape");
    await expect(toolbarTools).toBeFocused();
    await expect(page.getByTestId("geometry-professional-tool-navigate")).toBeHidden();

    await page.reload();
    await expect(density).toHaveValue("compact");
    await expect(journey).toBeHidden();
    await resizeSurfaceAppWindow(app, 980, 800);
    await expect(density).toBeVisible();
    await panels.click();
    await expect(inlineTools).toBeVisible();
    await expect(objectPanel).toBeInViewport();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
    console.log(`Geometry viewport top at 1680×1000 (CSS px) — Guided ${guidedTop}, Standard ${standardTop}, Compact ${compactTop}`);
  } finally {
    await closeSurfaceApp(app);
  }
});

test("Geometry toolbar can hide while Scratch editor stays reachable from Mode", async () => {
  let app: LaunchedSurfaceApp | null = null;
  try {
    app = await launchSurfaceApp();
    const { page } = app;
    await resetSurfaceAppState(page);
    await resizeSurfaceAppWindow(app, 1680, 1000);
    const geometry = page.getByTestId("workspace-nav-geometry");
    await geometry.click();

    const toolbar = page.getByTestId("geometry-professional-shell");
    const toggle = page.getByTestId("geometry-toolbar-toggle");
    const contextTools = page.getByTestId("geometry-tools-strip");
    const journey = page.getByTestId("geometry-journey");
    const mode = page.getByTestId("geometry-toolbar-mode");
    const scratch = page.getByTestId("geometry-more-mode-scratch");

    await page.getByTestId("geometry-context-tools-toggle").click();
    await page.getByTestId("geometry-mode-workflow-expand").click();
    await expect(contextTools).toBeVisible();
    await expect(journey).toBeVisible();
    await mode.click();
    await expect(scratch).toBeVisible();
    await toggle.click();
    await expect(toolbar).toBeHidden();
    await expect(contextTools).toBeHidden();
    await expect(journey).toBeHidden();
    await expect(geometry).toBeVisible();
    await expect(page.getByTestId("main-viewer")).toBeVisible();

    await toggle.press("Enter");
    await expect(toolbar).toBeVisible();
    await expect(contextTools).toBeVisible();
    await expect(journey).toBeVisible();
    await expect(scratch).toBeHidden();
    await page.getByTestId("geometry-mode-workflow-collapse").click();
    await mode.click();
    await scratch.click();
    await expect(page.getByTestId("geometry-left-panel").getByText("Guided build:", { exact: true })).toBeVisible();
    await expect(page.getByTestId("geometry-mode-workflow-expand")).toBeVisible();

    await toggle.click();
    await page.reload();
    await expect(toggle).toHaveAttribute("aria-expanded", "false");
    await expect(toolbar).toBeHidden();
    await expect(page.getByTestId("geometry-left-panel").getByText("Guided build:", { exact: true })).toBeVisible();
    await toggle.click();
    await mode.click();
    await expect(scratch).toHaveAttribute("aria-pressed", "true");
    await page.getByTestId("geometry-more-mode-procedural").click();
    await expect(page.getByTestId("geometry-add-object-panel")).toBeVisible();
  } finally {
    await closeSurfaceApp(app);
  }
});

test("Geometry Add object opens the Gallery and placement works with the workflow collapsed", async () => {
  let app: LaunchedSurfaceApp | null = null;
  try {
    app = await launchSurfaceApp();
    const { page } = app;
    await resetSurfaceAppState(page);
    await resizeSurfaceAppWindow(app, 1680, 1100);
    await page.getByTestId("workspace-nav-geometry").click();
    await clickGeometryControl(page, "geometry-professional-action-gallery");
    await page.getByTestId("geometry-open-prepared-scene-5").click();
    await clickGeometryControl(page, "geometry-professional-action-gallery");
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
    const placementPrompt = overlay.getByRole("status");
    const inspector = page.getByTestId("geometry-inspector-summary");
    const footer = page.getByTestId("app-status-bar");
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
    await expect(placementPrompt).toHaveText("Click to place Cone · Esc to stop");
    await expect(inspector.getByTestId("geometry-inspector-interaction")).toHaveText("Click to place Cone · Esc to stop");
    await expect(footer).toContainText("Click to place Cone · Esc to stop");
    await expect(footer).not.toContainText("analysis ready");
    await expect(expandWorkflow).toBeVisible();
    await expandWorkflow.click();
    await expect(page.getByTestId("geometry-workflow-step-place")).toHaveAttribute("aria-current", "step");
    await expect(page.getByTestId("geometry-journey-task-status")).toHaveText("Click to place Cone · Esc to stop");
    await expect(page.getByTestId("geometry-mode-interaction")).toHaveText("Click to place Cone · Esc to stop");
    await collapseWorkflow.click();
    await clickPlacementPoint();
    await expect(placementPrompt).toHaveCount(0);
    await expect(inspector).toHaveAttribute("data-phase", "selected");
    await expect(footer).toContainText("Cone selected");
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
    await expect(placementPrompt).toHaveText("Click to place Cone · Esc to stop");
    await page.keyboard.press("Escape");
    await expect(placeInScene).toBeEnabled();
    await expect(placementPrompt).toHaveCount(0);
    await expect(stats).toHaveText(/^8 objects/);

    await placeInScene.click();
    await expect(placementPrompt).toHaveText("Click to place Cone · Esc to stop");
    await expect(stats).toHaveText(/^9 objects/);
    const edit = (label: "Undo" | "Redo") => app!.app.evaluate(({ BrowserWindow, Menu }, itemLabel) => {
      const window = BrowserWindow.getAllWindows()[0];
      const item = Menu.getApplicationMenu()?.items.find(entry => entry.label === "Edit")?.submenu?.items.find(entry => entry.label === itemLabel);
      if (!item || !window) throw new Error(`Missing the native Edit → ${itemLabel} command`);
      item.click(item, window, {} as Electron.KeyboardEvent);
    }, label);
    await edit("Undo");
    await expect(stats).toHaveText(/^8 objects/);
    await expect(placementPrompt).toHaveCount(0);
    await edit("Redo");
    await expect(stats).toHaveText(/^9 objects/);
    await expect(placementPrompt).toHaveCount(0);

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
    await page.getByTestId("workspace-nav-geometry").click();await clickGeometryControl(page, "geometry-mode-procedural");
    await page.getByTestId("geometry-open-prepared-scene-5").click();
    const journey=page.getByTestId("geometry-journey"),report=page.getByTestId("geometry-report");
    const openBrowser=async()=>{if(await journey.getByTestId("geometry-journey-browse").getAttribute("aria-expanded")==="false")await journey.getByTestId("geometry-journey-browse").click();};
    const breadcrumb=journey.getByRole("navigation",{name:"Current Journey path"});
    const source=await journey.locator(".geometry-journey-source").innerText();
    await clickGeometryControl(page, "geometry-workflow-step-analyze");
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
    await page.getByTestId("workspace-nav-geometry").click();await clickGeometryControl(page, "geometry-mode-procedural");
    await page.getByTestId("geometry-open-prepared-scene-5").click();
    const journey=page.getByTestId("geometry-journey"),search=journey.getByRole("textbox",{name:"Find a Geometry task"});
    const openBrowser=async()=>{if(await journey.getByTestId("geometry-journey-browse").getAttribute("aria-expanded")==="false")await journey.getByTestId("geometry-journey-browse").click();};
    await expect(journey).toBeVisible();await openBrowser();
    const source=await journey.locator(".geometry-journey-source").innerText();expect(source).toMatch(/r\d/);
    await openBrowser();await search.fill("primitive");await journey.getByTestId("geometry-journey-task-primitive").click();
    await expect(page.getByTestId("geometry-construct-tool-primitive-box")).toHaveAttribute("aria-pressed","true");
    await expect(journey.locator(".geometry-journey-source")).toHaveText(source);
    await clickGeometryControl(page, "geometry-workflow-step-analyze");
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
    await expect(journey).toBeHidden();await expect(page.getByTestId("geometry-workflow-strip")).toBeHidden();await expand.click();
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
    await clickGeometryControl(page, "geometry-professional-panel-object");
    const width=page.getByTestId("geometry-object-param-width");
    await expect(width).toBeVisible();await width.fill(String(Number(await width.inputValue())+.1));
      await expect(journey.getByTestId("geometry-journey-task-status")).toHaveText("Source changed; review again.");
    expect(errors).toEqual([]);
  }finally{await closeSurfaceApp(app);}
});
