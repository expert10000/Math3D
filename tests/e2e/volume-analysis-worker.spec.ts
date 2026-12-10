import { writeFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";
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
