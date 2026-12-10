import { expect, test } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { closeSurfaceApp, launchSurfaceApp, resetSurfaceAppState, resizeSurfaceAppWindow,
  type LaunchedSurfaceApp } from "./helpers/surfaceAppHarness";

test("Curves Reports browses evidence, exports, and keeps its linked viewer usable", async ({}, testInfo) => {
  let ctx: LaunchedSurfaceApp | null = null;
  try {
    ctx = await launchSurfaceApp();
    const page = ctx.page;
    await resetSurfaceAppState(page);
    await resizeSurfaceAppWindow(ctx, 1440, 960);
    await page.getByRole("button", { name: "Curves", exact: true }).first().click();
    await page.getByTestId("curve-panel-reports").click();
    const dialog = page.getByRole("dialog", { name: "Curves report and linked viewer" });
    const reports = page.getByTestId("curve-reports");
    await expect(dialog).toBeVisible();
    await expect(reports.getByRole("heading", { name: "Curves Reports", exact: true })).toBeVisible();
    await expect(reports.getByTestId("curve-report-overview")).toBeVisible();
    await expect(reports.getByRole("button", { name: "Close Curves Reports" })).toBeFocused();
    await reports.getByRole("button", { name: "Open Analysis", exact: true }).last().click();
    await expect(dialog).toHaveCount(0);
    await page.getByTestId("curve-analysis-preset").selectOption("curvature-lab");
    await page.getByTestId("curve-apply-analysis-preset").click();
    await page.getByTestId("curve-panel-reports").click();
    const curvature = reports.getByTestId("curve-report-entry").filter({ has: page.getByText("Curvature", { exact: true }) });
    await curvature.click();
    await expect(reports.getByTestId("curve-report-detail")).toHaveAttribute("data-evidence-status", "current");
    await expect(reports.getByTestId("curve-report-measurements")).toBeVisible();
    await expect(reports.getByTestId("curve-report-plot").getByRole("img")).toBeVisible();
    await reports.getByRole("button", { name: "Save result reference", exact: true }).click();
    await expect(reports.getByRole("button", { name: "Reference saved", exact: true })).toBeDisabled();
    await reports.getByLabel("Curve report filter").selectOption("saved");
    await expect(reports.getByTestId("curve-report-entry")).toHaveCount(1);
    await reports.getByLabel("Search Curve reports").fill("missing-result");
    await expect(reports.getByRole("heading", { name: "No matching results" })).toBeVisible();
    await reports.getByLabel("Search Curve reports").fill("");
    await reports.getByLabel("Curve report filter").selectOption("all");
    await curvature.click();
    const jsonPath = testInfo.outputPath("curvature.report.json");
    await ctx.app.evaluate(({ session }, target) => session.defaultSession.once("will-download",
      (_event, item) => item.setSavePath(target)), jsonPath);
    await reports.getByRole("button", { name: "Export report JSON", exact: true }).click();
    await expect.poll(async () => readFile(jsonPath, "utf8").catch(() => "")).toContain('"statistics"');
    const exported = JSON.parse(await readFile(jsonPath, "utf8"));
    expect(exported.statistics).toBeTruthy();
    expect(exported.publication.assessment.status).toBe("recorded");
    const csvPath = testInfo.outputPath("curvature.report.csv");
    await ctx.app.evaluate(({ session }, target) => session.defaultSession.once("will-download",
      (_event, item) => item.setSavePath(target)), csvPath);
    await reports.getByRole("button", { name: "Export report CSV", exact: true }).click();
    await expect.poll(async () => readFile(csvPath, "utf8").catch(() => "")).toContain("parameter,value,valid");
    const htmlPath = testInfo.outputPath("curves.report.html");
    await ctx.app.evaluate(({ session }, target) => session.defaultSession.once("will-download",
      (_event, item) => item.setSavePath(target)), htmlPath);
    await reports.getByRole("button", { name: "Export report HTML", exact: true }).click();
    await expect.poll(async () => readFile(htmlPath, "utf8").catch(() => "")).toContain("</html>");
    const html = await readFile(htmlPath, "utf8");
    expect(html).toContain("Quantitative summary");
    expect(html).toContain("Source and curve view");
    expect(html).toContain("saved reference");
    expect(html).toContain("<svg");
    await reports.locator(".curve-report-body").evaluate(element => { element.scrollTop = 0; });
    await page.screenshot({ path: testInfo.outputPath("curves-reports-desktop.png") });
    await reports.getByRole("button", { name: "Source & quality", exact: true }).click();
    await expect(reports.getByTestId("curve-report-source")).toContainText("Derivative availability");
    await expect(reports.getByTestId("curve-report-source")).toContainText("Sampling tolerance is not a proven result error bound");
    await reports.getByRole("button", { name: "Expand", exact: true }).click();
    await expect(dialog).toHaveAttribute("data-curve-report-expanded", "true");
    await reports.getByRole("button", { name: "Restore", exact: true }).click();
    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
    await expect(page.getByTestId("curve-panel-reports")).toBeFocused();
    await expect(page.getByTestId("curve-analysis-preset")).toBeEnabled();

    // Reopen at a narrow width, where the source viewer stacks above the report.
    await resizeSurfaceAppWindow(ctx, 740, 900);
    await page.getByTestId("curve-open-reports").click();
    await expect(reports).toBeVisible();
    await expect(page.getByTestId("curve-viewer-canvas").locator("canvas")).toBeVisible();
    const bounds = await reports.boundingBox();
    expect(bounds!.width).toBeGreaterThan(300);
    expect(bounds!.height).toBeGreaterThan(250);
    expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(740);
    await page.screenshot({ path: testInfo.outputPath("curves-reports-narrow.png") });
    await resizeSurfaceAppWindow(ctx, 390, 844);
    await expect(reports.getByRole("heading", { name: "Curves Reports", exact: true })).toBeVisible();
    const phoneBounds = await dialog.boundingBox();
    expect(phoneBounds!.x).toBeGreaterThanOrEqual(0);
    expect(phoneBounds!.x + phoneBounds!.width).toBeLessThanOrEqual(390);
    await page.screenshot({ path: testInfo.outputPath("curves-reports-phone.png") });
    await reports.getByRole("button", { name: "Close Curves Reports" }).click();
    await expect(dialog).toHaveCount(0);

    await resizeSurfaceAppWindow(ctx, 1440, 960);
    await page.reload();
    await page.getByRole("button", { name: "Curves", exact: true }).first().click();
    await page.getByTestId("curve-panel-reports").click();
    await reports.getByLabel("Curve report filter").selectOption("saved");
    await expect(reports.getByTestId("curve-report-entry")).toHaveCount(1);
    await expect(reports.getByTestId("curve-report-detail")).toHaveAttribute("data-evidence-status", "unavailable");
    await expect(reports.getByTestId("curve-report-detail")).toContainText("Saved reference only");
    await expect(reports.getByTestId("curve-report-measurements")).toHaveCount(0);
  } finally {
    await closeSurfaceApp(ctx);
  }
});

test("complete Curve snapshots survive restart with charts, studies, comparisons and publication PDF",async({},testInfo)=>{
  let ctx:LaunchedSurfaceApp|null=null;
  try{
    ctx=await launchSurfaceApp();let page=ctx.page;
    await resetSurfaceAppState(page);await resizeSurfaceAppWindow(ctx,1440,1000);
    await page.getByRole("button",{name:"Curves",exact:true}).first().click();
    await page.getByTestId("curve-panel-reports").click();
    let report=page.getByTestId("curve-reports");
    await expect(report.getByTestId("curve-report-comprehensive-measurements")).toBeVisible();
    await report.getByLabel("Curve snapshot name").fill("Circle baseline");
    await report.getByRole("button",{name:"Save complete snapshot",exact:true}).click();
    await expect(report.getByTestId("curve-report-snapshot-status")).toContainText("Circle baseline");
    const baseline=await page.evaluate(()=>JSON.parse(localStorage.getItem("math3d.curveAnalysis.workspace.v1")!).reportSnapshots[0]);
    expect(baseline.analysis.samples).toHaveLength(257);expect(baseline.analysis.length).toBeCloseTo(2*Math.PI,3);
    expect(baseline.analysis.samples[30].normal).toBeTruthy();expect(baseline.viewerImage).toMatch(/^data:image\/png/);
    await report.getByRole("button",{name:"Charts",exact:true}).click();
    const slider=report.getByLabel("Report probe sample");await slider.focus();await slider.press("End");
    await expect(report.getByTestId("curve-report-probe")).toContainText("6.28319");
    await expect.poll(async()=>Number(await page.getByTestId("curve-arc-length-slider").inputValue())).toBeCloseTo(1,2);
    await report.getByLabel("Curve report chart axis").selectOption("arc-length");
    await expect.poll(()=>report.getByTestId("curve-report-evidence-chart").getByRole("img",{name:/curvature evidence/}).evaluate((img:HTMLImageElement)=>img.naturalWidth)).toBeGreaterThan(0);
    await page.screenshot({path:testInfo.outputPath("curves-extensive-charts.png")});

    await report.getByRole("button",{name:"Analysis",exact:true}).click();
    await report.getByLabel("Curve report samples",{exact:true}).fill("513");
    await report.getByRole("button",{name:"Generate comprehensive report",exact:true}).click();
    await expect(report.getByRole("button",{name:"Generate comprehensive report",exact:true})).toBeEnabled();
    await report.getByRole("button",{name:"Reliability",exact:true}).click();
    await report.getByRole("button",{name:"Run convergence and tolerance study",exact:true}).click();
    await expect(report.getByTestId("curve-report-reliability")).toContainText("not proven error bounds");
    await report.getByRole("button",{name:"Compare",exact:true}).click();
    await report.getByLabel("Curve comparison before").selectOption(baseline.id);
    await expect(report.getByTestId("curve-report-comparison")).toContainText("257 → 513");
    await expect(report.getByRole("img",{name:"curvature aligned comparison",exact:true})).toBeVisible();
    await page.screenshot({path:testInfo.outputPath("curves-extensive-comparison.png")});

    await report.getByRole("button",{name:"Publication",exact:true}).click();
    await report.getByLabel("Curve report title",{exact:true}).fill("Circle convergence study");
    await report.getByLabel("Curve report author",{exact:true}).fill("Math3D validation");
    await report.getByLabel("Curve report notes",{exact:true}).fill("Recorded source and numerical evidence.");
    const combinedPath=testInfo.outputPath("curves-complete.json");
    await ctx.app.evaluate(({session},target)=>session.defaultSession.once("will-download",(_event,item)=>item.setSavePath(target)),combinedPath);
    await report.getByRole("button",{name:"Export combined JSON",exact:true}).click();
    await expect.poll(async()=>readFile(combinedPath,"utf8").catch(()=>"")).toContain('"checksum"');
    const combined=JSON.parse(await readFile(combinedPath,"utf8"));
    expect(combined.analysis.samples).toHaveLength(513);expect(combined.reliability.convergence).toHaveLength(3);
    expect(combined.comparison.compatible).toBe(true);expect(combined.publication.title).toBe("Circle convergence study");
    const pdfPath=testInfo.outputPath("curves-complete.pdf");
    await ctx.app.evaluate(({dialog},target)=>{dialog.showSaveDialog=async()=>({canceled:false,filePath:target});},pdfPath);
    await report.getByRole("button",{name:"Export PDF",exact:true}).click();
    await expect.poll(async()=>readFile(pdfPath,"utf8").catch(()=>""),{timeout:30000}).toContain("%PDF-");
    await expect(report.getByRole("status")).toContainText("PDF saved");
    await report.getByRole("button",{name:"Preview PDF pages",exact:true}).click();
    await expect(report.getByTitle("Curve PDF page preview")).toBeVisible({timeout:30000});
    await report.getByLabel("Curve snapshot name").fill("Circle fine grid");
    await report.getByRole("button",{name:"Save complete snapshot",exact:true}).click();
    const saved=await page.evaluate(()=>JSON.parse(localStorage.getItem("math3d.curveAnalysis.workspace.v1")!).reportSnapshots);
    expect(saved).toHaveLength(2);expect(saved[1].reliability.convergence).toHaveLength(3);

    const profile=ctx.profileDir;await ctx.app.close();ctx=await launchSurfaceApp({},profile);page=ctx.page;
    await page.getByRole("button",{name:"Curves",exact:true}).first().click();
    await page.getByTestId("curve-panel-reports").click();report=page.getByTestId("curve-reports");
    await report.getByLabel("Curve report source").selectOption(saved[1].id);
    await expect(report.getByTestId("curve-report-snapshot-status")).toContainText("All retained values are readable without recomputation");
    await report.getByRole("button",{name:"Charts",exact:true}).click();
    await expect(report.getByLabel("Report probe sample")).toHaveValue(String(saved[1].publication.probeIndex));
    await expect(report.getByLabel("Curve report chart axis")).toHaveValue(saved[1].publication.chartAxis);
    await report.getByRole("button",{name:"Analysis",exact:true}).click();
    await expect(report.getByTestId("curve-report-comprehensive-measurements")).toContainText("6.283");
    await report.getByRole("button",{name:"Reliability",exact:true}).click();
    await expect(report.getByTestId("curve-report-reliability")).toContainText("Successive sample grids");
    await report.getByRole("button",{name:"Snapshots",exact:true}).click();
    await expect(report.getByTestId("curve-report-saved-snapshot")).toHaveCount(2);
    await report.getByLabel("Import Curve snapshot").setInputFiles({name:"corrupt-report.json",mimeType:"application/json",buffer:Buffer.from(JSON.stringify({...saved[0],name:"Corrupted"}))});
    await expect(report.getByRole("status")).toContainText("checksum mismatch");
    await expect(report.getByTestId("curve-report-saved-snapshot")).toHaveCount(2);
    await report.getByLabel("Import Curve snapshot").setInputFiles({name:"existing-report.json",mimeType:"application/json",buffer:Buffer.from(JSON.stringify(saved[0]))});
    await expect(report.getByRole("status")).toContainText("already saved");
    await expect(report.getByTestId("curve-report-saved-snapshot")).toHaveCount(2);
    await resizeSurfaceAppWindow(ctx,390,844);
    await expect(report.getByRole("button",{name:"Close Curves Reports",exact:true})).toBeVisible();
    await page.screenshot({path:testInfo.outputPath("curves-extensive-phone.png")});
    await report.getByRole("button",{name:"Close Curves Reports",exact:true}).click();
  }finally{await closeSurfaceApp(ctx);}
});


test("background Curve reports cancel, retry, and retain selected snapshots", async () => {
  let ctx: LaunchedSurfaceApp | null = null;
  try {
    ctx = await launchSurfaceApp(); const page = ctx.page;
    await resetSurfaceAppState(page);
    // A deterministic startup gate lets this test exercise pending-job actions
    // even on machines where the ordinary report completes in a few milliseconds.
    await page.evaluate(() => {
      const trace = { started: 0, terminated: 0, heartbeats: 0, hold: true };
      const pending = new Map<Worker, { message: unknown; options?: StructuredSerializeOptions | Transferable[] }>();
      const post = Worker.prototype.postMessage, terminate = Worker.prototype.terminate;
      Object.assign(window, { __curveReportTrace: trace, __releaseCurveReports: () => {
        trace.hold = false;
        for (const [worker, value] of pending) {
          pending.delete(worker); trace.started++; Reflect.apply(post, worker, [value.message, value.options ?? []]);
        }
      } });
      Worker.prototype.postMessage = function(message: unknown, options?: StructuredSerializeOptions | Transferable[]) {
        if ((message as { requestId?: string })?.requestId?.startsWith("curve-report:")) {
          if (trace.hold) pending.set(this, { message, options });
          else { trace.started++; Reflect.apply(post, this, [message, options ?? []]); }
        } else Reflect.apply(post, this, [message, options ?? []]);
      };
      Worker.prototype.terminate = function() {
        if (pending.delete(this)) trace.terminated++;
        Reflect.apply(terminate, this, []);
      };
      setInterval(() => { trace.heartbeats++; }, 20);
    });
    await page.getByRole("button", { name: "Curves", exact: true }).first().click();
    await page.getByTestId("curve-panel-reports").click();
    const report = page.getByTestId("curve-reports"), state = report.getByTestId("curve-report-job-state");
    await expect(state).toHaveAttribute("data-state", "running");
    await report.getByTestId("curve-report-cancel").click();
    await expect(state).toHaveAttribute("data-state", "cancelled");
    await expect(report.getByRole("button", { name: "Generate comprehensive report", exact: true })).toBeEnabled();
    await page.waitForTimeout(100);
    const trace = () => page.evaluate(() => (window as unknown as { __curveReportTrace: { started: number; terminated: number; heartbeats: number } }).__curveReportTrace);
    expect((await trace()).started).toBe(0); expect((await trace()).terminated).toBeGreaterThan(0); expect((await trace()).heartbeats).toBeGreaterThan(3);
    await expect(report.getByTestId("curve-report-comprehensive-measurements")).toHaveCount(0);
    await report.getByRole("button", { name: "Generate comprehensive report", exact: true }).click();
    await page.evaluate(() => (window as unknown as { __releaseCurveReports: () => void }).__releaseCurveReports());
    await expect(state).toHaveAttribute("data-state", "ready");
    await expect(report.getByTestId("curve-report-comprehensive-measurements")).toContainText("6.283");
    await report.getByLabel("Curve snapshot name").fill("Worker baseline");
    await report.getByRole("button", { name: "Save complete snapshot", exact: true }).click();
    const id = await report.getByLabel("Curve report source").inputValue();
    expect(id).not.toBe("");
    await report.getByLabel("Curve report source").selectOption("");
    const before = (await trace()).started;
    await page.evaluate(() => { (window as unknown as { __curveReportTrace: { hold: boolean } }).__curveReportTrace.hold = true; });
    await report.getByRole("button", { name: "Generate comprehensive report", exact: true }).click();
    await report.getByLabel("Curve report source").selectOption(id);
    await expect(state).toHaveAttribute("data-state", "cancelled");
    await page.waitForTimeout(100);
    expect((await trace()).started).toBe(before);
    await expect(report.getByTestId("curve-report-snapshot-status")).toContainText("Worker baseline");
    await expect(report.getByLabel("Curve report source")).toHaveValue(id);
    await report.getByLabel("Curve report source").selectOption("");
    await report.getByRole("button", { name: "Reliability", exact: true }).click();
    await report.getByRole("button", { name: "Run convergence and tolerance study", exact: true }).click();
    await report.getByTestId("curve-report-cancel").click();
    await expect(state).toHaveAttribute("data-state", "cancelled");
    await expect(report.getByTestId("curve-report-reliability")).toHaveCount(0);
    await report.getByRole("button", { name: "Run convergence and tolerance study", exact: true }).click();
    await page.evaluate(() => (window as unknown as { __releaseCurveReports: () => void }).__releaseCurveReports());
    await expect(state).toHaveAttribute("data-state", "ready");
    await expect(report.getByTestId("curve-report-reliability")).toContainText("Successive sample grids");
    await page.evaluate(() => { (window as unknown as { __curveReportTrace: { hold: boolean } }).__curveReportTrace.hold = true; });
    await report.getByRole("button", { name: "Generate comprehensive report", exact: true }).click();
    await report.getByRole("button", { name: "Close Curves Reports", exact: true }).click();
    await expect(page.getByTestId("curve-reports")).toHaveCount(0);
  } finally { await closeSurfaceApp(ctx); }
});
