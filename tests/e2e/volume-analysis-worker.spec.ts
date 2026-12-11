import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { expect, test } from "@playwright/test";
import type { ElectronApplication, Page } from "playwright";
import { closeSurfaceApp, launchSurfaceApp, resetSurfaceAppState, resizeSurfaceAppWindow, type LaunchedSurfaceApp } from "./helpers/surfaceAppHarness";

test("real 128³ Volume analysis keeps the UI responsive, cancels and withholds stale work",async()=>{
  let context:LaunchedSurfaceApp|null=null;
  const evidence=async(name:string,value:unknown)=>{
    const path=test.info().outputPath(`${name}.json`);
    await writeFile(path,JSON.stringify(value,null,2));
    await test.info().attach(name,{path,contentType:"application/json"});
  };
  const lifecycle:{event:string;at:number;url:string}[]=[];
  try {
    context=await launchSurfaceApp();
    const {page}=context;
    page.on("worker",worker=>{
      if(!worker.url().includes("volumeAnalysisWorker"))return;
      lifecycle.push({event:"created",at:Date.now(),url:worker.url()});
      worker.on("close",()=>lifecycle.push({event:"closed",at:Date.now(),url:worker.url()}));
    });
    await resizeSurfaceAppWindow(context,1680,1050);await resetSurfaceAppState(page);
    await page.getByTestId("workspace-nav-volume").click();
    const controls=page.getByTestId("volume-detailed-controls"),inspector=page.getByTestId("volume-inspector");
    const sample=async(size:number)=>{
      for(const axis of ["x","y","z"])await controls.getByLabel(`Volume dim N${axis}`).fill(String(size));
      await controls.getByTestId("volume-apply-sampling").click();
      await expect(page.getByTestId("volume-inspector-selection")).toContainText(`${size} × ${size} × ${size}`);
    };
    await sample(128);
    await page.getByTestId("shared-inspector-tab-analysis").click();
    const run=inspector.getByTestId("volume-run-analysis"),status=inspector.getByTestId("volume-analysis-status");
    const activeWorkers=()=>page.workers().filter(worker=>worker.url().includes("volumeAnalysisWorker"));
    await run.click();await expect(status).toContainText("Computing derivatives");
    await expect.poll(()=>activeWorkers().length).toBe(1);
    const heartbeat=await page.evaluate(async()=>{
      const delays:number[]=[];
      for(let i=0;i<8;i++){
        const started=performance.now();await new Promise<void>(resolve=>setTimeout(resolve,20));
        delays.push(performance.now()-started);
      }
      return {samples:delays,maxDelayMs:Math.max(...delays)};
    });
    await evidence("128-cubed-renderer-heartbeat",heartbeat);
    expect(heartbeat.maxDelayMs).toBeLessThan(1000);
    await inspector.getByTestId("volume-cancel-analysis").click({timeout:2000});
    await expect(status).toHaveText("Volume analysis cancelled.");await expect(run).toBeEnabled();
    await expect.poll(()=>activeWorkers().length,{timeout:10_000}).toBe(0);
    await expect(inspector.getByText("0 records",{exact:true})).toBeVisible();
    // A settings edit must stop its worker and publish no stale history records.
    await run.click();await expect(status).toContainText("Computing derivatives");
    await inspector.getByLabel("Volume analysis threshold").fill("0.5");
    await expect(status).toContainText("settings changed. Analysis cancelled.");
    await expect.poll(()=>activeWorkers().length,{timeout:10_000}).toBe(0);
    await expect(run).toBeEnabled();await expect(inspector.getByText("0 records",{exact:true})).toBeVisible();
    const profileName="volume-analysis:ready-to-render";
    expect(await page.evaluate(name=>performance.getEntriesByName(name).length,profileName)).toBe(0);
    // Measure visible result publication inside the renderer so check polling
    // and Playwright click setup do not inflate the renderer timing.
    await page.evaluate(name=>{
      const inspector=document.querySelector('[data-testid="volume-inspector"]')!;
      const observer=new MutationObserver(()=>{
        if(inspector.querySelector('[data-testid="volume-analysis-status"]')?.textContent!=="Volume analysis complete.")return;
        const entry=performance.getEntriesByName(name,"measure").at(-1);
        if(!entry)return;
        performance.measure("volume-analysis:visible", { start: entry.startTime, end: performance.now() });
        observer.disconnect();
      });
      observer.observe(inspector,{subtree:true,childList:true,characterData:true});
    },profileName);
    // Finish a real large request after cancellation, then publish a new grid.
    const started=Date.now();await run.click();await expect(status).toHaveText("Volume analysis complete.",{timeout:120_000});
    const finiteMissing=inspector.getByText("Finite / missing",{exact:true}).locator("..").locator("strong");
    await expect.poll(async()=>(await finiteMissing.innerText()).replace(/[^0-9]/g,"")).toBe("20971520");
    await expect(inspector.getByText("5 records",{exact:true})).toBeVisible();
    await expect.poll(()=>activeWorkers().length).toBe(0);
    const profile=await page.evaluate(name=>{
      const measure=performance.getEntriesByName(name,"measure").at(-1) as PerformanceMeasure;
      const visible=performance.getEntriesByName("volume-analysis:visible","measure").at(-1)!;
      const detail=measure.detail as {
        preparationMs:number; workerRoundTripMs:number; workerExecutionMs:number; dispatchAndReturnMs:number;
        installAndQueueMs:number; inputBytes:number; outputArrayBytes:number; phases:{phase:string;durationMs:number}[];
      };
      return {...detail, readyToRenderMs:measure.duration, visibleMs:visible.duration, renderAndCommitMs:visible.duration-measure.duration};
    },profileName);
    expect(profile.inputBytes).toBe(128**3*4);
    expect(profile.outputArrayBytes).toBe(128**3*51);
    expect(profile.phases.map(phase=>phase.phase)).toEqual(["Worker setup","Computing derivatives","Measuring threshold regions","Computing statistics","Finding critical candidates","Measuring iso crossings"]);
    for (const duration of [profile.preparationMs,profile.workerRoundTripMs,profile.workerExecutionMs,profile.dispatchAndReturnMs,
      profile.installAndQueueMs,profile.renderAndCommitMs,...profile.phases.map(phase=>phase.durationMs)])
      expect(Number.isFinite(duration)&&duration>=0).toBe(true);
    expect(profile.preparationMs+profile.workerRoundTripMs+profile.installAndQueueMs).toBeCloseTo(profile.readyToRenderMs,2);
    expect(profile.phases.reduce((sum,phase)=>sum+phase.durationMs,0)).toBeCloseTo(profile.workerExecutionMs,2);
    await evidence("128-cubed-full-analysis",{dimensions:[128,128,128],finiteCount:2097152,wallTimeMs:Date.now()-started,profile});
    await sample(16);await run.click();await expect(status).toHaveText("Volume analysis complete.");
    await expect.poll(async()=>(await finiteMissing.innerText()).replace(/[^0-9]/g,"")).toBe("40960");
    await expect(inspector.getByText("10 records",{exact:true})).toBeVisible();
    expect(await page.evaluate(name=>performance.getEntriesByName(name,"measure").length,profileName)).toBe(1);
  } finally {
    await evidence("analysis-worker-lifecycle",lifecycle);
    await closeSurfaceApp(context);
  }
});

const readTiming = (page: Page, scope: "full" | "summary") => page.evaluate(mode => {
  const name = mode === "full" ? "volume-analysis:ready-to-render" : "volume-analysis:summary-ready-to-render";
  const entry = performance.getEntriesByName(name, "measure").at(-1) as PerformanceMeasure;
  return {
    readyToRenderMs: entry.duration, startedAt: entry.startTime,
    ...entry.detail as { workerExecutionMs: number; inputBytes: number; outputArrayBytes: number; phases: { phase: string; durationMs: number }[] },
  };
}, scope);

async function readExport(page: Page, app: ElectronApplication, scope: "full" | "summary", fileName: string) {
  const target = test.info().outputPath(fileName);
  await app.evaluate(({ session }, file) => session.defaultSession.once("will-download", (_event, item) => item.setSavePath(file)), target);
  const inspector = page.getByTestId("volume-inspector");
  const name = scope === "full" ? "Export JSON" : "Export statistics and iso counts JSON";
  await inspector.getByRole("button", { name, exact: true }).click();
  let result: unknown;
  await expect.poll(async () => {
    try { result = JSON.parse(await readFile(target, "utf8")); return true; }
    catch { return false; }
  }).toBe(true);
  return result as {
    format?: string;
    source?: { dimensions: number[]; sampledGridFingerprint: string };
    statistics?: { sampleCount: number; finiteCount: number; missingCount: number };
    iso?: { isoValue: number; belowCount: number; equalCount: number; aboveCount: number; crossingEdgeCount: number };
    analysis?: { statistics: unknown; iso: unknown };
    publication?: { source: { hash: string } };
  };
}

test("Volume Statistics + Iso Counts matches Full Analysis on a paired 128³ run", async () => {
  test.setTimeout(240_000);
  let context: LaunchedSurfaceApp | null = null;
  try {
    context = await launchSurfaceApp();
    const { page, app } = context;
    await resizeSurfaceAppWindow(context, 1680, 1050);
    await resetSurfaceAppState(page);
    await page.getByTestId("workspace-nav-volume").click();
    const controls = page.getByTestId("volume-detailed-controls");
    const inspector = page.getByTestId("volume-inspector");
    const status = inspector.getByTestId("volume-analysis-status");
    const full = inspector.getByTestId("volume-run-analysis");
    const summary = inspector.getByTestId("volume-run-scalar-summary");
    for (const axis of ["x", "y", "z"]) await controls.getByLabel(`Volume dim N${axis}`).fill("128");
    await controls.getByTestId("volume-apply-sampling").click({ timeout: 60_000 });
    await expect(page.getByTestId("volume-inspector-selection")).toContainText("128 × 128 × 128");
    await page.getByTestId("shared-inspector-tab-analysis").click();
    const timings: ({ scope: "full" | "summary" } & Awaited<ReturnType<typeof readTiming>>)[] = [];
    for (const scope of ["full", "summary", "summary", "full"] as const) {
      await (scope === "full" ? full : summary).click();
      await expect(status).toHaveText(scope === "full" ? "Volume analysis complete." : "Statistics + Iso Counts complete.", { timeout: 120_000 });
      const timing = await readTiming(page, scope);
      expect(timing.startedAt).toBeGreaterThan(timings.at(-1)?.startedAt ?? 0);
      expect(timing.inputBytes).toBe(128 ** 3 * 4);
      expect(timing.outputArrayBytes).toBe(scope === "full" ? 128 ** 3 * 51 : 0);
      timings.push({ scope, ...timing });
    }
    const baseline = await readExport(page, app, "full", "full-128.json");
    const comparison = await readExport(page, app, "summary", "summary-128.json");
    expect(comparison.format).toBe("math3d.volume-statistics-iso-counts");
    expect(comparison.statistics).toEqual(baseline.analysis?.statistics);
    expect(comparison.iso).toEqual(baseline.analysis?.iso);
    expect(comparison.source?.sampledGridFingerprint).toBe(baseline.publication?.source.hash);
    expect(comparison).not.toHaveProperty("analysis");
    await expect(inspector.getByText("10 records", { exact: true })).toBeVisible();
    const file = test.info().outputPath("paired-volume-summary-timings.json");
    const total = (scope: "full" | "summary") => timings.filter(item => item.scope === scope).reduce((sum, item) => sum + item.readyToRenderMs, 0);
    await writeFile(file, JSON.stringify({ paired128: timings, paired128Speedup: total("full") / total("summary") }, null, 2) + "\n");
    await test.info().attach("Volume summary timings", { path: file, contentType: "application/json" });
  } finally {
    await closeSurfaceApp(context);
  }
});

test("Volume Statistics + Iso Counts analyzes a real 256³ import and withholds cancelled or stale results", async () => {
  test.setTimeout(240_000);
  let context: LaunchedSurfaceApp | null = null;
  try {
    context = await launchSurfaceApp();
    const { page, app, profileDir } = context;
    await resizeSurfaceAppWindow(context, 1680, 1050);
    await resetSurfaceAppState(page);
    const raw = join(profileDir, "summary-grid.raw"), sidecar = join(profileDir, "summary-grid.json");
    const values = new Float32Array(256 ** 3);
    values.fill(-1, 0, values.length / 2);
    values.fill(1, values.length / 2);
    await writeFile(raw, new Uint8Array(values.buffer));
    await writeFile(sidecar, JSON.stringify({
      dimensions: [256, 256, 256], spacing: [.1, .2, .3], origin: [0, 0, 0], direction: [1, 0, 0, 0, 1, 0, 0, 0, 1],
      centering: "point", scalarType: "float32", components: 1, coordinateSystem: "laboratory", positionUnits: "mm", valueUnits: "K",
      missingValuePolicy: "nan", byteOrder: "little-endian",
    }));
    await app.evaluate(({ dialog }, files) => { dialog.showOpenDialog = async () => ({ canceled: false, filePaths: files }); }, [raw, sidecar]);
    await page.getByTestId("workspace-nav-volume").click();
    const controls = page.getByTestId("volume-detailed-controls");
    const inspector = page.getByTestId("volume-inspector");
    const status = inspector.getByTestId("volume-analysis-status");
    const full = inspector.getByTestId("volume-run-analysis");
    const summary = inspector.getByTestId("volume-run-scalar-summary");
    const summaryResult = inspector.getByTestId("volume-scalar-summary");
    const activeWorkers = () => page.workers().filter(worker => worker.url().includes("volumeAnalysisWorker")).length;
    await page.getByTestId("shared-inspector-tab-provenance").click();
    await inspector.getByTestId("volume-import-scientific").click();
    await expect(page.getByTestId("volume-inspector-selection")).toContainText("256 × 256 × 256", { timeout: 80_000 });
    await page.getByTestId("shared-inspector-tab-analysis").click();
    await expect(summaryResult).toHaveCount(0);
    await full.click();
    await expect(status).toContainText("Try Statistics + Iso Counts");
    expect(activeWorkers()).toBe(0);

    await summary.click();
    await expect(status).toContainText("Computing statistics");
    await expect.poll(activeWorkers).toBe(1);
    await inspector.getByTestId("volume-cancel-analysis").click();
    await expect(status).toHaveText("Volume analysis cancelled.");
    await expect.poll(activeWorkers).toBe(0);
    await expect(summaryResult).toHaveCount(0);

    await summary.click();
    await expect(status).toContainText("Computing statistics");
    await controls.getByRole("slider", { name: /^Iso / }).press("ArrowRight");
    await expect(status).toContainText("settings changed. Analysis cancelled.");
    await expect.poll(activeWorkers).toBe(0);
    await expect(summaryResult).toHaveCount(0);

    await summary.click();
    await expect(status).toHaveText("Statistics + Iso Counts complete.", { timeout: 120_000 });
    await expect(summaryResult).toContainText("256 × 256 × 256");
    const large = await readExport(page, app, "summary", "summary-256.json");
    expect(large.source?.dimensions).toEqual([256, 256, 256]);
    expect(large.statistics).toMatchObject({ sampleCount: 256 ** 3, finiteCount: 256 ** 3, missingCount: 0 });
    expect(large.iso).toMatchObject({ belowCount: 256 ** 3 / 2, equalCount: 0, aboveCount: 256 ** 3 / 2, crossingEdgeCount: 256 ** 2 });
    expect(large.iso!.isoValue).not.toBe(0);
    const largeTiming = await readTiming(page, "summary");
    expect(largeTiming.inputBytes).toBe(256 ** 3 * 4);
    expect(largeTiming.outputArrayBytes).toBe(0);
    expect(largeTiming.phases.map(phase => phase.phase)).toEqual(["Worker setup", "Computing statistics", "Measuring iso crossings"]);
    await expect(inspector.getByText("0 records", { exact: true })).toBeVisible();
    await test.info().attach("256-cubed Volume summary timing", { body: JSON.stringify(largeTiming, null, 2), contentType: "application/json" });
  } finally {
    await closeSurfaceApp(context);
  }
});
