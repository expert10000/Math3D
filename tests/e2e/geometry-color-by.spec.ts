import {test,expect} from "@playwright/test";
import {launchSurfaceApp,closeSurfaceApp,resetSurfaceAppState,resizeSurfaceAppWindow,type LaunchedSurfaceApp} from "./helpers/surfaceAppHarness";

test("Geometry adaptively finds a mesh zero loop between positive display vertices and saves its detail",async({},info)=>{
  test.setTimeout(240000);let app:LaunchedSurfaceApp|null=null;
  try{
    app=await launchSurfaceApp();const page=app.page,errors:string[]=[];page.on("pageerror",e=>errors.push(e.message));
    await resetSurfaceAppState(page);await resizeSurfaceAppWindow(app,1680,1100);
    await page.getByTestId("workspace-nav-geometry").click();
    if(await page.getByTestId("geometry-mode-workflow-expand").isVisible())await page.getByTestId("geometry-mode-workflow-expand").click();
    await page.getByRole("button",{name:"Procedural",exact:true}).first().click();await page.getByTestId("geometry-professional-action-more").click();
    await page.getByTestId("geometry-procedural-script-editor").fill("clear\nadd box as contour width=2 height=2 depth=0.2 name=ContourSheet\nselect contour");
    await page.getByRole("button",{name:"Run script → scene",exact:true}).click();
    await page.getByTestId("geometry-professional-panel-analysis").click();await page.getByTestId("geometry-open-report").click();
    const report=page.getByTestId("geometry-report"),layers=report.getByTestId("geometry-evidence-panel");
    await layers.getByLabel("Quantity",{exact:true}).selectOption("color:custom");
    await layers.getByLabel("Scalar formula").fill("10^308*x");
    await expect(page.getByTestId("geometry-evidence-legend")).toContainText("1.000e+308",{timeout:30000});
    await layers.getByLabel("Scalar formula").fill("10^(-300)*x");
    await expect(page.getByTestId("geometry-evidence-legend")).toContainText("1.000e-300",{timeout:30000});
    await layers.getByLabel("Scalar formula").fill("(x-0.123)^2+(y-0.234)^2-0.0004");
    await layers.getByLabel("Contour detail",{exact:true}).selectOption("fine");
    await layers.getByLabel("Contour detail",{exact:true}).selectOption("balanced");
    await layers.getByLabel("Contour detail",{exact:true}).selectOption("fine");
    await expect(layers.getByTestId("geometry-contour-sampling")).toContainText("Adaptive triangle-surface contours · High detail",{timeout:30000});
    await expect(layers.getByTestId("geometry-color-details")).toContainText("between display vertices");
    await page.screenshot({path:info.outputPath("geometry-adaptive-mesh-zero-loop.png"),fullPage:true});
    await report.getByRole("button",{name:"Close Geometry Report"}).click();
    if(await page.getByRole("button",{name:"Show toolbars",exact:true}).isVisible())await page.getByRole("button",{name:"Show toolbars",exact:true}).click();
    await page.getByTestId("projects-toggle").click({noWaitAfter:true});const projects=page.getByTestId("project-explorer-panel");
    await expect(projects).toBeVisible();
    await projects.getByTestId("project-new-geometry-mesh").click({timeout:90000});await projects.getByTestId("project-title").fill("Adaptive contour study");await projects.getByTestId("project-save").click();
    await expect(projects.getByTestId("project-message")).toContainText("Saved",{timeout:30000});
    const saved=await page.evaluate(()=>JSON.parse(localStorage.getItem("math3d.project.v1")??"null"));
    const find=(v:any):any=>{if(v?.schema==="math3d.geometry-study/v1")return v;if(v&&typeof v==="object")for(const child of Object.values(v)){const result=find(child);if(result)return result;}return null;};
    const study=find(saved),color=study.field.coloring;
    expect(study.layer.colorBy.contourDetail).toBe("fine");expect(color.contourSampling.detail).toBe("fine");
    expect(color.values.every((v:number)=>v>0)).toBe(true);
    const zero=color.contours.filter((line:any)=>line.level===0);expect(zero.reduce((n:number,line:any)=>n+line.points.length-1,0)).toBeGreaterThan(12);
    for(const line of zero)for(const [x,y,z] of line.points){expect(Math.hypot(x-.123,y-.234)).toBeCloseTo(.02,7);expect(Math.abs(z)).toBeCloseTo(.1,6);}
    expect(errors).toEqual([]);
  }finally{await closeSurfaceApp(app);}
});

test("Geometry Color by updates formulas, zero contours, normal/height fields and clicked surface paths",async({},info)=>{
  test.setTimeout(240000);let app:LaunchedSurfaceApp|null=null;
  try{
    app=await launchSurfaceApp();const page=app.page,errors:string[]=[];page.on("pageerror",e=>errors.push(e.message));
    await resetSurfaceAppState(page);await resizeSurfaceAppWindow(app,1680,1100);
    await page.getByTestId("workspace-nav-geometry").click();
    if(await page.getByTestId("geometry-mode-workflow-expand").isVisible())await page.getByTestId("geometry-mode-workflow-expand").click();
    await page.getByRole("button",{name:"Procedural",exact:true}).first().click();await page.getByTestId("geometry-professional-action-more").click();
    await page.getByTestId("geometry-procedural-script-editor").fill("clear\nadd sphere as colored radius=1 widthSegments=32 heightSegments=16 name=ColorSphere\nselect colored");
    await page.getByRole("button",{name:"Run script → scene",exact:true}).click();
    await page.getByTestId("geometry-professional-panel-analysis").click();await page.getByTestId("geometry-open-report").click();
    const report=page.getByTestId("geometry-report"),layers=report.getByTestId("geometry-evidence-panel"),legend=page.getByTestId("geometry-evidence-legend");
    await layers.getByLabel("Quantity",{exact:true}).selectOption("color:custom");
    await expect(layers.getByTestId("geometry-color-details")).toContainText("Contour vertices are refined",{timeout:30000});
    await expect(legend).toContainText("f(x,y,z)");
    await layers.getByLabel("Evidence probe vertex").fill("1");await layers.getByLabel("Evidence probe vertex").fill("0");await expect(layers.getByTestId("geometry-evidence-probe")).toContainText("-0.5000000");
    await report.locator(".geometry-report-body").evaluate(el=>{el.scrollTop=0;});
    await page.screenshot({path:info.outputPath("sphere-z-half-zero-contour.png"),fullPage:true});
    await layers.getByLabel("Scalar formula").fill("sqrt(-1)");await expect(layers).toContainText("No qualified display samples",{timeout:30000});
    await layers.getByLabel("Scalar formula").fill("invalid(");await expect(layers.getByRole("alert")).toBeVisible({timeout:30000});await expect(legend).toHaveCount(0);
    await layers.getByLabel("Scalar formula").fill("z-0.5");await expect(layers.getByTestId("geometry-color-details")).toContainText("Contour vertices are refined",{timeout:30000});
    await layers.getByLabel("Quantity",{exact:true}).selectOption("color:normal");await expect(legend).toContainText("Normal direction RGB",{timeout:30000});await expect(layers.getByLabel("Range",{exact:true})).toHaveCount(0);
    await layers.getByLabel("Normal display").selectOption("angle");await expect(layers).toContainText("degrees",{timeout:30000});
    await layers.getByLabel("Quantity",{exact:true}).selectOption("color:height");await expect(legend).toContainText("Height along axis",{timeout:30000});
    await layers.getByLabel("Quantity",{exact:true}).selectOption("color:distortion");await expect(legend).toContainText("Parameter anisotropy",{timeout:30000});
    await layers.getByLabel("Quantity",{exact:true}).selectOption("color:distance");await expect(layers.getByTestId("geometry-distance-instruction")).toContainText("choose the distance source");
    const pick=async(index:number)=>{const result=await page.evaluate(i=>(window as any).__MATH3D_E2E_GEOMETRY_PICK__.commitGeometryPick({kind:"vertex",objectId:"colored",vertexIndex:i}),index);expect(result.ok).toBe(true);};
    await pick(0);await expect(layers.getByTestId("geometry-distance-instruction")).toContainText("second point");
    await pick(225);await expect(layers.getByTestId("geometry-color-path-length")).toContainText("1.570796",{timeout:30000});
    await expect(layers.getByTestId("geometry-color-path-length")).toContainText("1.414214");await expect(legend).toContainText("analytic-sphere");
    await report.locator(".geometry-report-body").evaluate(el=>{el.scrollTop=0;});await page.screenshot({path:info.outputPath("sphere-distance-bands-path.png"),fullPage:true});
    await report.getByRole("button",{name:"Close Geometry Report"}).click();await page.getByTestId("geometry-professional-panel-object").click();
    await page.getByTestId("geometry-object-param-radius").fill("1.2");
    await page.getByTestId("geometry-professional-panel-analysis").click();await page.getByTestId("geometry-open-report").click();
    await expect(layers.getByTestId("geometry-distance-instruction")).toContainText("choose the distance source",{timeout:30000});
    await expect(layers.getByTestId("geometry-color-path-length")).toHaveCount(0);
    await layers.getByLabel("Quantity",{exact:true}).selectOption("color:thickness");await expect(legend).toContainText("Inward-normal thickness",{timeout:30000});await expect(layers).toContainText("first opposing boundary");
    expect(errors).toEqual([]);
  }finally{await closeSurfaceApp(app);}
});

test("Geometry reference deviation is selected, marked, persisted and invalidated by reference edits",async({},info)=>{
  test.setTimeout(240000);let app:LaunchedSurfaceApp|null=null;
  try{
    app=await launchSurfaceApp();const page=app.page;await resetSurfaceAppState(page);await resizeSurfaceAppWindow(app,1680,1100);
    await page.getByTestId("workspace-nav-geometry").click();if(await page.getByTestId("geometry-mode-workflow-expand").isVisible())await page.getByTestId("geometry-mode-workflow-expand").click();
    await page.getByRole("button",{name:"Procedural",exact:true}).first().click();await page.getByTestId("geometry-professional-action-more").click();
    await page.getByTestId("geometry-procedural-script-editor").fill("clear\nadd sphere as target radius=1 name=Target\nadd sphere as reference radius=1.2 x=3 name=Reference\nselect target");
    await page.getByRole("button",{name:"Run script → scene",exact:true}).click();await page.getByTestId("geometry-professional-panel-analysis").click();await page.getByTestId("geometry-open-report").click();
    const report=page.getByTestId("geometry-report"),layers=report.getByTestId("geometry-evidence-panel");
    const table=layers.getByRole("table",{name:"Estimated deviation area by tolerance"});
    const tolerance=layers.getByLabel("Deviation tolerance",{exact:true});
    const share=(name:RegExp)=>table.getByRole("row",{name}).getByRole("cell").last();
    await page.evaluate(()=>{
      const post=Worker.prototype.postMessage;
      const state={
        posts:0,paused:false,pending:null as (()=>void)|null,
        release(){this.paused=false;this.pending?.();this.pending=null;},
      };
      (window as any).__MATH3D_DEVIATION_TEST__=state;
      Worker.prototype.postMessage=function(message:{evidenceOnly?:boolean;colorBy?:{mode?:string};reference?:{sourceId?:string}},...rest:unknown[]){
        if(message?.evidenceOnly&&message.colorBy?.mode==="deviation"&&message.reference?.sourceId==="reference"){
          state.posts++;
          if(state.paused){state.pending=()=>Reflect.apply(post,this,[message,...rest]);return;}
        }
        Reflect.apply(post,this,[message,...rest]);
      };
    });
    const readPosts=()=>page.evaluate(()=>(window as any).__MATH3D_DEVIATION_TEST__.posts as number);
    await layers.getByLabel("Quantity",{exact:true}).selectOption("color:deviation");
    await tolerance.fill("2.6");
    await expect(table).toHaveCount(0);
    await layers.getByLabel("Deviation reference").selectOption("reference");
    await expect(layers.getByTestId("geometry-color-details")).toContainText("Largest sampled |deviation| = 2.80000",{timeout:30000});
    await expect(page.getByTestId("geometry-evidence-legend")).toContainText("Signed reference deviation");
    expect(await readPosts()).toBe(1);
    await tolerance.fill("-1");
    await expect(layers.getByRole("alert")).toHaveText("Enter a nonnegative tolerance.");
    await expect(table).toHaveCount(0);
    await tolerance.fill("0.5");
    await expect(share(/^Above \+tolerance/)).toHaveText("100.0%");
    await tolerance.fill("3");
    await expect(share(/^Within tolerance/)).toHaveText("100.0%");
    await tolerance.fill("2.6");
    await expect(share(/^Above \+tolerance/)).not.toHaveText("0.0%");
    await expect(share(/^Unqualified/)).toHaveText("0.0%");
    await table.screenshot({path:info.outputPath("reference-deviation-tolerance.png")});
    await report.locator(".geometry-report-source").filter({hasText:"Reference"}).click();
    await report.getByRole("button",{name:"Close Geometry Report"}).click();await page.getByTestId("geometry-professional-panel-object").click();
    expect(await readPosts()).toBe(1);
    await page.evaluate(()=>{(window as any).__MATH3D_DEVIATION_TEST__.paused=true;});
    await page.getByTestId("geometry-object-param-radius").fill("1.5");
    await page.getByTestId("geometry-professional-panel-analysis").click();await page.getByTestId("geometry-open-report").click();
    await expect.poll(()=>page.evaluate(()=>!!(window as any).__MATH3D_DEVIATION_TEST__.pending)).toBe(true);
    await expect(layers.getByRole("status")).toContainText("reference changed");
    await expect(table).toHaveCount(0);
    expect(await readPosts()).toBe(2);
    await page.evaluate(()=>{(window as any).__MATH3D_DEVIATION_TEST__.release();});
    await expect(layers.getByTestId("geometry-color-details")).toContainText("Largest sampled |deviation| = 2.50000",{timeout:30000});
    await expect(layers.getByTestId("geometry-color-details")).not.toContainText("2.80000");
    await expect(share(/^Within tolerance/)).toHaveText("100.0%");
    await report.getByRole("button",{name:"Close Geometry Report"}).click();
    if(await page.getByRole("button",{name:"Show toolbars",exact:true}).isVisible())await page.getByRole("button",{name:"Show toolbars",exact:true}).click();
    await page.getByTestId("projects-toggle").click();const projects=page.getByTestId("project-explorer-panel");
    await projects.getByTestId("project-new-geometry-mesh").click({timeout:90000});await projects.getByTestId("project-title").fill("Geometry color reference study");await projects.getByTestId("project-save").click();
    await expect(projects.getByTestId("project-message")).toContainText("Saved",{timeout:30000});
    const saved=await page.evaluate(()=>JSON.parse(localStorage.getItem("math3d.project.v1")??"null"));
    const findStudy=(v:any):any=>{if(v?.schema==="math3d.geometry-study/v1")return v;if(v&&typeof v==="object")for(const child of Object.values(v)){const found=findStudy(child);if(found)return found;}return null;};
    const study=findStudy(saved);expect(study.layer.deviationTolerance).toBe(2.6);expect(study.layer.colorBy.referenceId).toBe("reference");expect(study.field.coloring.reference.sourceId).toBe("reference");expect(study.field.coloring.markers).toHaveLength(1);
  }finally{await closeSurfaceApp(app);}
});

test("Geometry intrinsic report solves and saves a transformed native sphere",async()=>{
  let app:LaunchedSurfaceApp|null=null;
  try{
    app=await launchSurfaceApp();const page=app.page;await resetSurfaceAppState(page);await resizeSurfaceAppWindow(app,1680,1100);
    await page.getByTestId("workspace-nav-geometry").click();if(await page.getByTestId("geometry-mode-workflow-expand").isVisible())await page.getByTestId("geometry-mode-workflow-expand").click();
    await page.getByRole("button",{name:"Procedural",exact:true}).first().click();await page.getByTestId("geometry-professional-action-more").click();
    await page.getByTestId("geometry-procedural-script-editor").fill("clear\nadd sphere as native radius=2 sx=3 sy=3 sz=3 x=7 y=-4 z=9 rx=25 ry=40 rz=12 name=NativeSphere\nselect native");
    await page.getByRole("button",{name:"Run script → scene",exact:true}).click();await page.getByTestId("geometry-professional-panel-analysis").click();await page.getByTestId("geometry-open-report").click();
    const report=page.getByTestId("geometry-report"),section=report.getByTestId("geometry-report-section-intrinsic");
    await section.getByRole("button",{name:"Compute",exact:true}).click();
    await expect(section.locator('.geometry-report-result[data-status="current"]')).toContainText("sphere-native-geodesic-v2",{timeout:30000});
    await report.locator(".geometry-report-export > summary").click();await report.getByRole("button",{name:"Save",exact:true}).click();
    const evidence=await page.evaluate(()=>JSON.parse(localStorage.getItem("math3d.geometry.reports.v1")??"[]")[0]);
    const result=evidence.results.find((r:any)=>r.kind==="intrinsic-geometry"&&r.status==="current"),output=(id:string)=>result.outputs.find((o:any)=>o.id===id).value;
    expect(output("surface-area")).toBeCloseTo(144*Math.PI,8);expect(output("volume")).toBeCloseTo(288*Math.PI,8);
    expect(output("arc-length")).toBeCloseTo(6*Math.acos(Math.sin(.6*Math.PI)*Math.sin(1.4*Math.PI)),8);
  }finally{await closeSurfaceApp(app);}
});


test("Geometry compares continuous triangle paths from one source and persists its active solver",async({},info)=>{
  test.skip(!process.env.MATH3D_CGAL_GEODESIC_EXE,"Set MATH3D_CGAL_GEODESIC_EXE to an installed CGAL path helper.");
  test.setTimeout(240000);let app:LaunchedSurfaceApp|null=null;
  try{
    app=await launchSurfaceApp();const page=app.page,errors:string[]=[];page.on("pageerror",e=>errors.push(e.message));
    await resetSurfaceAppState(page);await resizeSurfaceAppWindow(app,1680,1100);
    await page.getByTestId("workspace-nav-geometry").click();
    if(await page.getByTestId("geometry-mode-workflow-expand").isVisible())await page.getByTestId("geometry-mode-workflow-expand").click();
    await page.getByRole("button",{name:"Procedural",exact:true}).first().click();await page.getByTestId("geometry-professional-action-more").click();
    await page.getByTestId("geometry-procedural-script-editor").fill("clear\nadd box as paths width=2 height=2 depth=2 name=PathBox\nselect paths");
    await page.getByRole("button",{name:"Run script → scene",exact:true}).click();
    await page.getByTestId("geometry-professional-panel-analysis").click();await page.getByTestId("geometry-open-report").click();
    const report=page.getByTestId("geometry-report"),layers=report.getByTestId("geometry-evidence-panel");
    await layers.getByLabel("Quantity",{exact:true}).selectOption("color:distance");
    await layers.getByLabel("Distance path solver").selectOption("triangles");
    await layers.getByLabel("Keep source").check();
    await layers.getByLabel("Distance detail").selectOption("fine");
    await page.evaluate(() => {
      const post=Worker.prototype.postMessage;
      const counters={builds:0,queries:0};
      (window as any).__MATH3D_GEODESIC_WORK__=counters;
      Worker.prototype.postMessage=function(message:unknown,...rest:unknown[]) {
        const request=message as {evidenceOnly?:boolean;sourceId?:string;reuseDistanceSource?:boolean;type?:string}|null;
        if(request?.evidenceOnly&&request.sourceId==="paths"&&request.reuseDistanceSource)counters.builds++;
        if(request?.type==="distance-target")counters.queries++;
        Reflect.apply(post,this,[message,...rest]);
      };
    });
    const pick=async(faceIndex:number)=>{const result=await page.evaluate(i=>(window as any).__MATH3D_E2E_GEOMETRY_PICK__.commitGeometryPick({kind:"face",objectId:"paths",faceIndex:i}),faceIndex);expect(result.ok).toBe(true);};
    await pick(0);await expect(layers.getByTestId("geometry-distance-instruction")).toContainText("second point");
    await expect(layers.getByTestId("geometry-contour-sampling")).toContainText("sampled face interiors");
    await expect(layers).toContainText("chooses crossings between them");
    await pick(1);
    await expect(layers.getByTestId("geometry-continuous-path")).toContainText("Continuous shortest path on the actual triangle surface",{timeout:90000});
    await expect(layers.getByTestId("geometry-color-path-length")).toContainText("0.9428090");
    await expect(page.getByTestId("geometry-evidence-legend")).toContainText("triangle-interior-graph");
    const legend=page.getByTestId("geometry-evidence-legend"),bands=await legend.locator("span").first().textContent();
    const comparison=layers.getByRole("table",{name:"Route comparison in scene units"});
    const routeA=layers.getByTestId("geometry-distance-route-a"),routeB=layers.getByTestId("geometry-distance-route-b");
    await layers.getByRole("button",{name:"Pin as A"}).click();
    await expect(legend).toContainText("blue A · magenta B");
    await expect(routeA.getByRole("cell")).toHaveText(["0.9428090","0.9428090","0.000000"]);
    await expect(routeB).toContainText("Pick a different destination");
    await pick(3);
    await expect(layers.getByTestId("geometry-distance-instruction")).toContainText("Source held");
    await expect(legend.locator("span").first()).toHaveText(bands!);
    await expect(layers.getByTestId("geometry-continuous-path")).toContainText("Continuous shortest path on the actual triangle surface");
    await expect(routeB.getByRole("cell")).toHaveCount(3);
    await expect(routeB).not.toContainText("Preview");
    await expect(routeB.getByRole("cell").first()).not.toHaveText("0.9428090");
    await expect(routeA.getByRole("cell")).toHaveText(["0.9428090","0.9428090","0.000000"]);
    await page.screenshot({path:info.outputPath("geometry-compare-distance-routes.png"),fullPage:true});
    await pick(8);await pick(1);
    await expect(routeB).toContainText("Pick a different destination");
    await expect(layers.getByTestId("geometry-continuous-path")).toContainText("Continuous shortest path on the actual triangle surface");
    const counts=await page.evaluate(()=>(window as any).__MATH3D_GEODESIC_WORK__);
    expect(counts.builds).toBe(1);expect(counts.queries).toBeGreaterThanOrEqual(3);
    await layers.getByRole("button",{name:"Remove A"}).click();
    await expect(comparison).toHaveCount(0);
    await expect(layers.getByTestId("geometry-color-path-length")).toContainText("0.9428090");
    await layers.getByRole("button",{name:"Pin as A"}).click();
    await layers.getByLabel("Distance path solver").selectOption("edge-graph");
    await expect(comparison).toHaveCount(0);
    await expect(layers.getByTestId("geometry-color-path-length")).toContainText("Edge-graph preview",{timeout:30000});
    await expect(layers.getByTestId("geometry-continuous-path")).toHaveCount(0);
    await layers.getByLabel("Distance path solver").selectOption("triangles");
    await expect(layers.getByTestId("geometry-color-path-length")).toContainText("Continuous triangle-surface path",{timeout:90000});
    await layers.getByRole("button",{name:"Pin as A"}).click();
    await expect(comparison).toBeVisible();
    // A user can pick on the new mesh before the worker publishes an empty distance field.
    await page.evaluate(() => {
      const post = Worker.prototype.postMessage;
      Worker.prototype.postMessage = function (message: {
        evidenceOnly?: boolean; sourceId?: string; colorBy?: { mode?: string; sourcePoint?: unknown };
      }, ...rest: unknown[]) {
        if (message?.evidenceOnly && message.sourceId === "paths" && message.colorBy?.mode === "distance" && !message.colorBy.sourcePoint) return;
        Reflect.apply(post, this, [message, ...rest]);
      };
    });
    await report.getByRole("button",{name:"Close Geometry Report"}).click();
    await page.getByTestId("geometry-professional-panel-object").click();
    await page.getByTestId("geometry-object-param-width").fill("2.5");
    await page.getByTestId("geometry-professional-panel-analysis").click();await page.getByTestId("geometry-open-report").click();
    await expect(layers.getByTestId("geometry-distance-instruction")).toContainText("choose the distance source");
    await expect(layers.getByTestId("geometry-color-path-length")).toHaveCount(0);
    await expect(comparison).toHaveCount(0);
    await pick(0);await expect(layers.getByTestId("geometry-distance-instruction")).toContainText("second point");
    await expect(layers.getByTestId("geometry-contour-sampling")).toContainText("sampled face interiors");await pick(1);
    await expect(layers.getByTestId("geometry-continuous-path")).toContainText("Continuous shortest path on the actual triangle surface");
    await report.getByRole("button",{name:"Close Geometry Report"}).click();
    if(await page.getByRole("button",{name:"Show toolbars",exact:true}).isVisible())await page.getByRole("button",{name:"Show toolbars",exact:true}).click();
    await page.getByTestId("projects-toggle").click({noWaitAfter:true});const projects=page.getByTestId("project-explorer-panel");
    await projects.getByTestId("project-new-geometry-mesh").click({timeout:90000});await projects.getByTestId("project-title").fill("Continuous path study");await projects.getByTestId("project-save").click();
    await expect(projects.getByTestId("project-message")).toContainText("Saved",{timeout:30000});
    const saved=await page.evaluate(()=>JSON.parse(localStorage.getItem("math3d.project.v1")??"null"));
    const find=(v:any):any=>{if(v?.schema==="math3d.geometry-study/v1")return v;if(v&&typeof v==="object")for(const child of Object.values(v)){const result=find(child);if(result)return result;}return null;};
    const study=find(saved),color=study.field.coloring;
    expect(study.layer.colorBy.distanceSolver).toBe("triangles");expect(study.layer.colorBy.keepDistanceSource).toBe(true);expect(study.layer.colorBy.distanceDetail).toBe("fine");expect(color.continuousPath.status).toBe("ready");
    expect(color.pathLength).toBeCloseTo(Math.sqrt(8)/3,7);expect(color.chordLength).toBeCloseTo(color.pathLength,9);
    expect(color.markers.every((m:any)=>m.label.includes("surface point"))).toBe(true);expect(errors).toEqual([]);
  }finally{await closeSurfaceApp(app);}
});


test("Geometry refines and persists a smooth torus path with explicit triangle and edge alternatives",async({},info)=>{
  test.setTimeout(240000);let app:LaunchedSurfaceApp|null=null;
  try{
    app=await launchSurfaceApp();const page=app.page,errors:string[]=[];page.on("pageerror",e=>errors.push(e.message));
    await resetSurfaceAppState(page);await resizeSurfaceAppWindow(app,1680,1100);
    await page.getByTestId("workspace-nav-geometry").click();
    if(await page.getByTestId("geometry-mode-workflow-expand").isVisible())await page.getByTestId("geometry-mode-workflow-expand").click();
    await page.getByRole("button",{name:"Procedural",exact:true}).first().click();await page.getByTestId("geometry-professional-action-more").click();
    await page.getByTestId("geometry-procedural-script-editor").fill("clear\nadd torus as smooth radius=2 tube=0.5 radialSegments=16 tubularSegments=32 name=SmoothTorus\nselect smooth");
    await page.getByRole("button",{name:"Run script → scene",exact:true}).click();
    await page.getByTestId("geometry-professional-panel-analysis").click();await page.getByTestId("geometry-open-report").click();
    const report=page.getByTestId("geometry-report"),layers=report.getByTestId("geometry-evidence-panel");await layers.getByLabel("Quantity",{exact:true}).selectOption("color:distance");
    const pick=async(vertexIndex:number)=>{const result=await page.evaluate(i=>(window as any).__MATH3D_E2E_GEOMETRY_PICK__.commitGeometryPick({kind:"vertex",objectId:"smooth",vertexIndex:i}),vertexIndex);expect(result.ok).toBe(true);};
    await pick(0);await expect(layers.getByTestId("geometry-distance-instruction")).toContainText("second point");await pick(4);
    await expect(layers.getByTestId("geometry-smooth-path")).toContainText("a local numerical candidate",{timeout:30000});
    await expect(layers.getByTestId("geometry-color-path-length")).toContainText("1.963495");await expect(layers.getByTestId("geometry-continuous-path")).toHaveCount(0);
    await layers.getByLabel("Distance path solver").selectOption("edge-graph");await expect(layers.getByTestId("geometry-color-path-length")).toContainText("Edge-graph preview",{timeout:30000});
    await expect(layers.getByTestId("geometry-smooth-path")).toHaveCount(0);
    if(process.env.MATH3D_CGAL_GEODESIC_EXE){await layers.getByLabel("Distance path solver").selectOption("triangles");await expect(layers.getByTestId("geometry-continuous-path")).toContainText("Continuous shortest path on the actual triangle surface",{timeout:90000});}
    await layers.getByLabel("Distance path solver").selectOption("automatic");await layers.getByLabel("Distance detail").selectOption("fine");
    await expect(layers.getByTestId("geometry-smooth-path")).toContainText("a local numerical candidate",{timeout:30000});
    await expect(layers.getByTestId("geometry-color-path-length")).toContainText("1.963495");
    await page.screenshot({path:info.outputPath("geometry-smooth-torus-path.png"),fullPage:true});
    await report.getByRole("button",{name:"Close Geometry Report"}).click();
    if(await page.getByRole("button",{name:"Show toolbars",exact:true}).isVisible())await page.getByRole("button",{name:"Show toolbars",exact:true}).click();
    await page.getByTestId("projects-toggle").click({noWaitAfter:true});const projects=page.getByTestId("project-explorer-panel");
    await projects.getByTestId("project-new-geometry-mesh").click({timeout:90000});await projects.getByTestId("project-title").fill("Smooth source path study");await projects.getByTestId("project-save").click();
    await expect(projects.getByTestId("project-message")).toContainText("Saved",{timeout:30000});
    const saved=await page.evaluate(()=>JSON.parse(localStorage.getItem("math3d.project.v1")??"null"));
    const find=(v:any):any=>{if(v?.schema==="math3d.geometry-study/v1")return v;if(v&&typeof v==="object")for(const child of Object.values(v)){const result=find(child);if(result)return result;}return null;};
    const study=find(saved),color=study.field.coloring;expect(study.layer.colorBy.distanceDetail).toBe("fine");expect(color.smoothPath.status).toBe("ready");expect(color.smoothPath.residual).toBeLessThan(.002);
    expect(color.pathLength).toBeCloseTo(2.5*Math.PI/4,5);for(const [x,y,z]of color.path)expect((Math.hypot(x,y)-2)**2+z*z).toBeCloseTo(.25,9);expect(errors).toEqual([]);
  }finally{await closeSurfaceApp(app);}
});
