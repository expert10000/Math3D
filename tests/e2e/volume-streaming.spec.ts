import { expect,test } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { mkdtemp,open,readFile,rm,utimes,writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join,resolve,dirname,basename } from "node:path";
import type { VolumeStreamApi } from "../../src/shared/volumeStreaming";
import type { SavedStreamRanking } from "../../renderer/src/volume/savedStreamRanking";
import { closeSurfaceApp,launchSurfaceApp,resetSurfaceAppState,resizeSurfaceAppWindow,type LaunchedSurfaceApp } from "./helpers/surfaceAppHarness";

test("Volume streams a bounded region from an 8 GiB file, cancels and exports only resident samples",async()=>{
  test.setTimeout(180_000);
  let context:LaunchedSurfaceApp|null=null;
  const directory=await mkdtemp(join(tmpdir(),"math3d-volume-stream-e2e-")),raw=join(directory,"large.raw"),sidecar=join(directory,"large.json");
  const fileBytes=8*1024**3,base=2**40;
  try {
    await writeFile(raw,new Uint8Array());
    if(process.platform==="win32")try{execFileSync("fsutil.exe",["sparse","setflag",raw],{windowsHide:true,stdio:"pipe"});}
      catch{test.skip(true,"Sparse-file marking unavailable; do not allocate an 8 GiB dense fixture.");}
    const file=await open(raw,"r+");
    try {
      await file.truncate(fileBytes);
      for(let z=0;z<4;z++)for(let y=0;y<4;y++) {
        const row=Buffer.alloc(64);
        for(let x=0;x<4;x++){const i=x+4*(y+4*z);row.writeDoubleLE(-i,x*16);row.writeDoubleLE(i===0?-99:base+.25+i,x*16+8);}
        await file.write(row,0,row.length,((1000+1024*((1000+y)+1024*(500+z)))*2*8));
      }
    } finally {await file.close();}
    await writeFile(sidecar,JSON.stringify({dimensions:[1024,1024,512],origin:[10,20,30],spacing:[.5,2,3],direction:[0,-1,0,1,0,0,0,0,1],
      centering:"cell",scalarType:"float64",components:2,coordinateSystem:"laboratory",positionUnits:"mm",valueUnits:"K",byteOrder:"little-endian",missingValuePolicy:"sentinel",missingValueSentinel:-99}));
    context=await launchSurfaceApp();const {page,app}=context;await resizeSurfaceAppWindow(context,1680,1050);await resetSurfaceAppState(page);
    const baselineRss=await app.evaluate(()=>process.memoryUsage().rss);
    await app.evaluate(({dialog},files)=>{dialog.showOpenDialog=async()=>({canceled:false,filePaths:files});},[raw,sidecar]);
    await page.getByTestId("workspace-nav-volume").click();await page.getByTestId("shared-inspector-tab-provenance").click();
    const panel=page.getByTestId("volume-streaming-panel"),inspector=page.getByTestId("volume-inspector"),heading=page.getByTestId("volume-view-switcher");
    await panel.getByTestId("volume-stream-open").click();await expect(panel.getByTestId("volume-stream-source")).toContainText("1024 × 1024 × 512");
    for(const axis of ["X","Y","Z"])await panel.getByLabel(`Stream region size ${axis}`).fill("4");
    for(const [axis,value] of [["X","1000"],["Y","1000"],["Z","500"]])await panel.getByLabel(`Stream region start ${axis}`).fill(value);
    await panel.getByLabel("Streamed Volume component").selectOption("1");
    await panel.getByTestId("volume-stream-load").click();await expect(panel.getByTestId("volume-stream-status")).toContainText("Loaded 4 × 4 × 4 region");
    await expect(heading).toContainText("X 1000–1003");await expect(heading).toContainText("component 2 of 2");
    await panel.getByText("Loaded region read diagnostics",{exact:true}).click();
    await expect(panel.getByTestId("volume-stream-read-diagnostics")).toHaveText("Read 1024 bytes · largest read 64 bytes · resident scalar view 512 bytes.");
    const afterRss=await app.evaluate(()=>process.memoryUsage().rss);expect(Math.max(0,afterRss-baselineRss)).toBeLessThan(256*1024*1024);
    await writeFile(test.info().outputPath("bounded-read.json"),JSON.stringify({sourceBytes:fileBytes,bytesRead:1024,maxReadBytes:64,residentScalarBytes:512,mainRssBefore:baselineRss,mainRssAfter:afterRss},null,2));
    // A real longer read can be cancelled; the already displayed region stays intact.
    for(const axis of ["X","Y","Z"]){await panel.getByLabel(`Stream region start ${axis}`).fill("0");await panel.getByLabel(`Stream region size ${axis}`).fill("128");}
    await panel.getByTestId("volume-stream-load").click();await panel.getByTestId("volume-stream-cancel").click();
    await expect(panel.getByTestId("volume-stream-status")).toContainText(/cancelled|superseded/);
    await expect(heading).toContainText("X 1000–1003");
    await panel.getByTestId("volume-stream-load").click();
    await page.getByTestId("volume-preset-card-sphere").click();
    await expect(heading.getByRole("heading",{name:"Sphere",exact:true})).toBeVisible();
    await expect(panel.getByTestId("volume-stream-status")).toContainText(/cancelled|superseded|withheld/);
    // Explicitly load the resident region again after the source change.
    for(const axis of ["X","Y","Z"])await panel.getByLabel(`Stream region size ${axis}`).fill("4");
    for(const [axis,value] of [["X","1000"],["Y","1000"],["Z","500"]])await panel.getByLabel(`Stream region start ${axis}`).fill(value);
    await panel.getByTestId("volume-stream-load").click();await expect(panel.getByTestId("volume-stream-status")).toContainText("Loaded 4 × 4 × 4 region");
    await page.getByTestId("shared-inspector-tab-analysis").click();const analysis=inspector.getByTestId("volume-analysis-card");
    await analysis.getByTestId("volume-run-analysis").click();await expect(analysis.getByTestId("volume-analysis-status")).toHaveText("Volume analysis complete.");
    const reportPath=test.info().outputPath("region-analysis.json");
    await app.evaluate(({session},target)=>session.defaultSession.once("will-download",(_event,item)=>item.setSavePath(target)),reportPath);
    await analysis.getByRole("button",{name:"Export JSON",exact:true}).click();
    await expect.poll(async()=>{try{return JSON.parse(await readFile(reportPath,"utf8")).analysis.statistics.finiteCount;}catch{return 0;}}).toBe(63);
    const report=JSON.parse(await readFile(reportPath,"utf8"));
    expect(report.volume.spatial).toMatchObject({dimensions:[4,4,4],origin:[-1990,520,1530],components:1,valueUnits:"K"});
    expect(report.volume.source).toMatchObject({selectedComponent:1,sourceComponents:2,streamedRegion:{dimensions:[1024,1024,512],origin:[1000,1000,500],size:[4,4,4]}});
    expect(report.analysis.statistics.minimum).toBe(base+1.25);
    await page.getByTestId("shared-inspector-tab-provenance").click();
    const target=test.info().outputPath("resident.npy");
    await app.evaluate(({dialog},file)=>{dialog.showSaveDialog=async()=>({canceled:false,filePath:file});},target);
    await inspector.getByRole("button",{name:"Export NPY",exact:true}).click();
    await expect.poll(async()=>{try{return (await readFile(target)).length;}catch{return 0;}}).toBeGreaterThan(512);
    const exported=await readFile(target),offset=10+exported.readUInt16LE(8);expect(exported.length-offset).toBe(512);
    expect(Number.isNaN(exported.readDoubleLE(offset))).toBe(true);for(let i=1;i<64;i++)expect(exported.readDoubleLE(offset+i*8)).toBe(base+.25+i);
    expect(JSON.parse(await readFile(test.info().outputPath("resident.json"),"utf8"))).toMatchObject({dimensions:[4,4,4],components:1,origin:[-1990,520,1530]});
    await utimes(raw,new Date(),new Date(Date.now()+2000));await panel.getByTestId("volume-stream-load").click();
    await expect(panel.getByTestId("volume-stream-status")).toContainText("source changed");await expect(heading).toContainText("X 1000–1003");
    await panel.getByRole("button",{name:"Close file",exact:true}).click();await expect(panel.getByTestId("volume-stream-status")).toContainText("File closed");
    await expect(heading).toContainText("X 1000–1003");
    await page.screenshot({path:test.info().outputPath("resident-region-after-close.png")});
  } finally {
    await closeSurfaceApp(context);
    const target=resolve(directory);if(dirname(target)!==resolve(tmpdir())||!basename(target).startsWith("math3d-volume-stream-e2e-"))throw new Error("Unsafe streamed Volume fixture cleanup.");
    await rm(target,{recursive:true,force:true});
  }
});

test("Volume compares whole-file thresholds while the loaded region stays visible", async () => {
  test.setTimeout(180_000);
  let context: LaunchedSurfaceApp | null = null;
  try {
    context = await launchSurfaceApp();
    const { page, app, profileDir } = context;
    const raw = join(profileDir, "scan.raw"), sidecar = join(profileDir, "scan.json");
    const dimensions = [256, 128, 128], count = 256 * 128 * 128, base = 2 ** 40;
    const chunk = Buffer.alloc(1024 * 1024), tuples = chunk.byteLength / 16;
    for (let i = 0; i < tuples; i++) {
      chunk.writeDoubleLE(2 * base, i * 16);
      chunk.writeDoubleLE([base - .5, base, base + .75, -99][i % 4], i * 16 + 8);
    }
    const file = await open(raw, "w");
    try {
      for (let offset = 0; offset < count; offset += tuples) await file.writeFile(chunk);
      const tail = Buffer.alloc(8);
      tail.writeDoubleLE(base + 99.5);
      await file.write(tail, 0, 8, count * 16 - 8);
    } finally { await file.close(); }
    await writeFile(sidecar, JSON.stringify({
      dimensions, scalarType: "float64", components: 2, byteOrder: "little-endian", valueUnits: "K",
      missingValuePolicy: "sentinel", missingValueSentinel: -99,
    }));
    await app.evaluate(({ dialog }, files) => { dialog.showOpenDialog = async () => ({ canceled: false, filePaths: files }); }, [raw, sidecar]);
    await resizeSurfaceAppWindow(context, 1680, 1050);
    await resetSurfaceAppState(page);
    await page.getByTestId("workspace-nav-volume").click();
    await page.getByTestId("shared-inspector-tab-provenance").click();
    const panel = page.getByTestId("volume-streaming-panel"), heading = page.getByTestId("volume-view-switcher");
    const component = panel.getByLabel("Streamed Volume component");
    const scan = panel.getByTestId("volume-stream-scan"), status = panel.getByTestId("volume-stream-scan-status");
    const result = panel.getByTestId("volume-stream-scan-result");
    await panel.getByTestId("volume-stream-open").click();
    await expect(panel.getByTestId("volume-stream-source")).toContainText("256 × 128 × 128");
    await component.selectOption("1");
    for (const axis of ["X", "Y", "Z"]) await panel.getByLabel(`Stream region size ${axis}`).fill("4");
    await panel.getByTestId("volume-stream-load").click();
    await expect(panel.getByTestId("volume-stream-status")).toContainText("Loaded 4 × 4 × 4 region");
    const displayedRegion = await heading.innerText();
    await panel.getByLabel("Whole-file scan threshold").fill(String(base));

    // Interact on the first actual native progress event so the outcome does
    // not depend on how quickly Playwright can click on a fast disk.
    const interrupt = async (action: "cancel" | "component" | "threshold" | "close") => {
      await page.evaluate(action => {
        const api = (window as Window & { volumeStream: VolumeStreamApi }).volumeStream;
        const panel = document.querySelector<HTMLElement>('[data-testid="volume-streaming-panel"]')!;
        const stop = api.onScanProgress(() => {
          stop();
          panel.dataset.scanInterrupted = action;
          if (action === "component") {
            const select = panel.querySelector<HTMLSelectElement>('select[aria-label="Streamed Volume component"]')!;
            select.value = "0";
            select.dispatchEvent(new Event("change", { bubbles: true }));
          } else if (action === "threshold") {
            const input = panel.querySelector<HTMLInputElement>('input[aria-label="Whole-file scan threshold 2"]')!;
            const setInputValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
            setInputValue.call(input, "0");
            input.dispatchEvent(new Event("input", { bubbles: true }));
          } else {
            const button = action === "cancel"
              ? panel.querySelector<HTMLButtonElement>('[data-testid="volume-stream-scan-cancel"]')
              : Array.from(panel.querySelectorAll("button")).find(button => button.textContent === "Close file");
            button?.click();
          }
        });
      }, action);
      await scan.click();
      await expect(panel).toHaveAttribute("data-scan-interrupted", action);
    };
    await interrupt("cancel");
    await expect(status).toContainText("cancelled");
    await expect(scan).toBeEnabled();
    await expect(result).toHaveCount(0);
    await interrupt("component");
    await expect(component).toHaveValue("0");
    await expect(status).toContainText("Source component changed");
    await expect(scan).toBeEnabled();
    await expect(result).toHaveCount(0);

    await component.selectOption("1");
    await scan.click();
    await expect(status).toHaveText("Whole-file scan complete.");
    await expect(result).toContainText("Whole-file result");
    await expect(result).toContainText("Component 2 of 2");
    await expect(result).toContainText(`Range: ${base - .5} to ${base + 99.5} K`);
    const numericRow = async (label: string) => (await result.getByText(label, { exact: false }).textContent())!
      .split(": ")[1].split(" / ").map(value => Number(value.replace(/[^0-9]/g, "")));
    const group = count / 4;
    expect(await numericRow("Finite / missing")).toEqual([3 * group + 1, group - 1]);
    expect(await numericRow("Below / equal / above")).toEqual([group, group, group + 1]);
    await result.getByText("Scan provenance", { exact: true }).click();
    await expect(result).toContainText("Read 67108864 bytes · largest read 1048576 bytes · voxel bytes returned 0");
    await expect.poll(() => heading.innerText()).toBe(displayedRegion);

    const add = panel.getByRole("button", { name: "Add threshold" });
    await add.click();
    await expect(result).toHaveCount(0);
    await expect(scan).toBeDisabled();
    const second = panel.getByLabel("Whole-file scan threshold 2");
    await second.fill(String(base));
    await expect(panel.getByText("Threshold values must be distinct.")).toBeVisible();
    await expect(scan).toBeDisabled();
    await second.fill(String(base + .75));
    await add.click();
    await panel.getByLabel("Whole-file scan threshold 3").fill(String(base - .5));
    await panel.getByRole("checkbox", { name: "Locate matches above each threshold" }).check();
    await interrupt("cancel");
    await expect(status).toContainText("cancelled");
    await expect(scan).toBeEnabled();
    await expect(panel.getByRole("button", { name: /^Inspect matches above/ })).toHaveCount(0);
    await interrupt("threshold");
    await expect(second).toHaveValue("0");
    await expect(status).toContainText("Thresholds changed");
    await expect(scan).toBeEnabled();
    await expect(result).toHaveCount(0);

    await second.fill(String(base + .75));
    await scan.click();
    await expect(status).toHaveText("Whole-file scan complete.");
    const table = result.getByRole("table", { name: "Whole-file threshold counts" });
    const rows = table.locator("tbody tr");
    const cells = await rows.evaluateAll(items => items.map(row => Array.from(row.querySelectorAll("th, td"), cell => cell.textContent ?? "")));
    expect(cells.map(([level, ...counts]) => [Number(level), ...counts.map(value => Number(value.replace(/[^0-9]/g, "")))])).toEqual([
      [base, group, group, group + 1],
      [base + .75, 2 * group, group, 1],
      [base - .5, 0, group, 2 * group + 1],
    ]);
    await result.getByText("Scan provenance", { exact: true }).click();
    await expect(result).toContainText("Read 67108864 bytes · largest read 1048576 bytes · voxel bytes returned 0");
    await expect.poll(() => heading.innerText()).toBe(displayedRegion);

    await interrupt("close");
    await expect(panel.getByTestId("volume-stream-status")).toContainText("File closed");
    await expect(result).toHaveCount(0);
    await expect.poll(() => heading.innerText()).toBe(displayedRegion);
  } finally { await closeSurfaceApp(context); }
});

test("Volume locates whole-file threshold matches and opens the qualified region", async () => {
  test.setTimeout(180_000);
  let context: LaunchedSurfaceApp | null = null;
  try {
    context = await launchSurfaceApp();
    const { app, page, profileDir } = context;
    const raw = join(profileDir, "match-bounds.raw"), sidecar = join(profileDir, "match-bounds.json");
    const dimensions = [256, 128, 128], tupleBytes = 16;
    const file = await open(raw, "w");
    try {
      await file.truncate(256 * 128 * 128 * tupleBytes);
      for (const [x, y, z, component, value] of [
        [190,70,110,1,12], [194,73,112,1,20], [20,20,20,1,10], [1,1,1,0,500],
      ]) {
        const sample = Buffer.alloc(8);
        sample.writeDoubleLE(value);
        await file.write(sample, 0, 8, (x + 256 * (y + 128 * z)) * tupleBytes + component * 8);
      }
    } finally { await file.close(); }
    await writeFile(sidecar, JSON.stringify({
      dimensions, scalarType:"float64", components:2, byteOrder:"little-endian", valueUnits:"K",
      origin:[10,20,30], spacing:[0.5,2,3], direction:[0,-1,0,1,0,0,0,0,1], positionUnits:"mm",
    }));
    await app.evaluate(({ dialog }, files) => {
      dialog.showOpenDialog = async () => ({ canceled:false, filePaths:files });
    }, [raw, sidecar]);
    await resizeSurfaceAppWindow(context, 1680, 1050);
    await resetSurfaceAppState(page);
    await page.getByTestId("workspace-nav-volume").click();
    await page.getByTestId("shared-inspector-tab-provenance").click();
    const panel = page.getByTestId("volume-streaming-panel");
    const heading = page.getByTestId("volume-view-switcher");
    const loadStatus = panel.getByTestId("volume-stream-status");
    await panel.getByTestId("volume-stream-open").click();
    await panel.getByLabel("Streamed Volume component").selectOption("1");
    for (const axis of ["X","Y","Z"]) await panel.getByLabel(`Stream region size ${axis}`).fill("4");
    await panel.getByTestId("volume-stream-load").click();
    await expect(loadStatus).toContainText("Loaded 4 × 4 × 4 region");
    await expect(heading).toContainText("X 0–3, Y 0–3, Z 0–3");
    await panel.getByLabel("Whole-file scan threshold", { exact:true }).fill("10");
    for (const [index, threshold] of [[2,15],[3,9],[4,20]]) {
      await panel.getByRole("button", { name:"Add threshold" }).click();
      await panel.getByLabel(`Whole-file scan threshold ${index}`, { exact:true }).fill(String(threshold));
    }
    await panel.getByRole("checkbox", { name:"Locate matches above each threshold" }).check();
    await panel.getByTestId("volume-stream-scan").click();
    await expect(panel.getByTestId("volume-stream-scan-status")).toHaveText("Whole-file scan complete.");
    await expect(heading).toContainText("X 0–3, Y 0–3, Z 0–3");
    const result = panel.getByTestId("volume-stream-scan-result");
    const counts = result.getByRole("table").locator("tbody tr");
    expect(await counts.evaluateAll(rows=>rows.map(row=>Number(row.lastElementChild!.textContent)))).toEqual([2,1,3,0]);
    const bounds = result.getByRole("list", { name:"Above-threshold sample bounds" });
    const above = (threshold:number) => bounds.getByRole("listitem").filter({hasText:`Above ${threshold} K`});
    const inspect = (threshold:number) => above(threshold).getByRole("button", { name:`Inspect matches above ${threshold} K` });
    await expect(above(10)).toContainText("X 190–194, Y 70–73, Z 110–112");
    await expect(above(15)).toContainText("X 194–194, Y 73–73, Z 112–112");
    await expect(above(9)).toContainText("Partial view around first match at (20, 20, 20)");
    await expect(above(20)).toContainText("No samples above this threshold.");
    await expect(inspect(20)).toHaveCount(0);
    await result.getByText("Scan provenance", { exact:true }).click();
    await expect(result).toContainText("Read 67108864 bytes · largest read 1048576 bytes · voxel bytes returned 0");

    await inspect(10).click();
    await expect(loadStatus).toContainText("Loaded 9 × 8 × 7 region");
    await expect(heading).toContainText("X 188–196, Y 68–75, Z 108–114 · component 2 of 2");
    const inspector = page.getByTestId("volume-inspector");
    const exportRegion = async (basename:string) => {
      const target = test.info().outputPath(`${basename}.npy`);
      await app.evaluate(({ dialog }, filename) => {
        dialog.showSaveDialog = async () => ({ canceled:false, filePath:filename });
      }, target);
      await inspector.getByRole("button", { name:"Export NPY", exact:true }).click();
      await expect.poll(async()=>{
        try { return (await readFile(test.info().outputPath(`${basename}.json`))).length; }
        catch { return 0; }
      }).toBeGreaterThan(0);
      const payload = await readFile(target), offset = 10 + payload.readUInt16LE(8);
      return {
        scalar:(index:number)=>payload.readDoubleLE(offset + index*8),
        metadata:JSON.parse(await readFile(test.info().outputPath(`${basename}.json`),"utf8")),
      };
    };
    const crop = await exportRegion("match-crop");
    expect(crop.metadata).toMatchObject({dimensions:[9,8,7],origin:[-126,114,354],positionUnits:"mm",valueUnits:"K"});
    expect(crop.scalar(2 + 9 * (2 + 8 * 2))).toBe(12);
    expect(crop.scalar(6 + 9 * (5 + 8 * 4))).toBe(20);

    await inspect(9).click();
    await expect(loadStatus).toContainText("Partial view around the first match.");
    await expect(heading).toContainText("X 0–63, Y 0–63, Z 0–63 · component 2 of 2");
    const partial = await exportRegion("first-match");
    expect(partial.metadata.dimensions).toEqual([64,64,64]);
    expect(partial.scalar(20 + 64 * (20 + 64 * 20))).toBe(10);

    await utimes(sidecar, new Date(), new Date(Date.now()+3000));
    await inspect(15).click();
    await expect(loadStatus).toContainText("Volume metadata changed");
    await expect(result).toHaveCount(0);
    await expect(heading).toContainText("X 0–63, Y 0–63, Z 0–63 · component 2 of 2");
  } finally { await closeSurfaceApp(context); }
});

test("Volume counts iso edges across a whole-file seam without replacing the displayed region", async () => {
  test.setTimeout(180_000);
  let context: LaunchedSurfaceApp | null = null;
  try {
    context=await launchSurfaceApp();
    const {app,page,profileDir}=context;
    const raw=join(profileDir,"iso-seam.raw"), sidecar=join(profileDir,"iso-seam.json");
    const file=await open(raw,"w"), chunk=Buffer.alloc(1024*1024);
    try {
      for (const value of [-1e-200,3e-200]) {
        for(let offset=0;offset<chunk.length;offset+=16) {
          chunk.writeDoubleLE(500,offset);
          chunk.writeDoubleLE(value,offset+8);
        }
        for(let i=0;i<32;i++)await file.writeFile(chunk);
      }
    } finally { await file.close(); }
    await writeFile(sidecar,JSON.stringify({dimensions:[256,128,128],scalarType:"float64",components:2,byteOrder:"little-endian",centering:"cell"}));
    await app.evaluate(({dialog},files)=>{dialog.showOpenDialog=async()=>({canceled:false,filePaths:files});},[raw,sidecar]);
    await resizeSurfaceAppWindow(context,1680,1050);
    await resetSurfaceAppState(page);
    await page.getByTestId("workspace-nav-volume").click();
    await page.getByTestId("shared-inspector-tab-provenance").click();
    const panel=page.getByTestId("volume-streaming-panel"), heading=page.getByTestId("volume-view-switcher");
    await panel.getByTestId("volume-stream-open").click();
    await panel.getByLabel("Streamed Volume component").selectOption("1");
    for (const axis of ["X","Y","Z"]) await panel.getByLabel(`Stream region size ${axis}`).fill("4");
    await panel.getByTestId("volume-stream-load").click();
    await expect(heading).toContainText("X 0–3, Y 0–3, Z 0–3");
    await panel.getByRole("checkbox",{name:"Count iso crossings"}).check();
    await panel.getByRole("checkbox",{name:"Rank matching regions"}).check();
    await panel.getByRole("checkbox",{name:"Measure threshold region"}).check();
    const scan=panel.getByTestId("volume-stream-scan"), status=panel.getByTestId("volume-stream-scan-status");
    const result=panel.getByTestId("volume-stream-scan-result"), iso=panel.getByTestId("volume-stream-iso-crossings");
    const cancelOnProgress=()=>page.evaluate(()=>{
      const api=(window as Window & {volumeStream:VolumeStreamApi}).volumeStream;
      const stop=api.onScanProgress(()=>{
        stop();
        document.querySelector<HTMLButtonElement>('[data-testid="volume-stream-scan-cancel"]')?.click();
      });
    });
    await cancelOnProgress();
    await scan.click();
    await expect(status).toContainText("cancelled");
    await expect(scan).toBeEnabled();
    await expect(iso).toHaveCount(0);
    await expect(panel.getByTestId("volume-stream-threshold-region")).toHaveCount(0);
    await scan.click();
    await expect(status).toHaveText("Whole-file scan complete.");
    await expect.poll(async()=>(await iso.locator("strong").innerText()).replace(/[^0-9]/g,"")).toBe("32768");
    await expect.poll(async()=>(await iso.locator("div").innerText()).split("·").map(axis=>Number(axis.replace(/[^0-9]/g,""))))
      .toEqual([0,0,32768]);
    await expect(result.getByRole("region",{name:"Ranked matching regions"})).toContainText("Showing 8 of 8 matching tiles");
    await result.getByText("Scan provenance",{exact:true}).click();
    await expect(result).toContainText("read scratch: 2097152 bytes");
    await expect(result).toContainText("voxel bytes returned 0");
    await expect(heading).toContainText("X 0–3, Y 0–3, Z 0–3");
    await panel.getByLabel("Whole-file scan threshold",{exact:true}).fill("1");
    await expect(iso).toHaveCount(0);
    await utimes(sidecar,new Date(),new Date(Date.now()+3000));
    await scan.click();
    await expect(status).toContainText("Volume metadata changed");
    await expect(iso).toHaveCount(0);
    await expect(heading).toContainText("X 0–3, Y 0–3, Z 0–3");
  } finally { await closeSurfaceApp(context); }
});

test("Volume measures the whole-file threshold region with physical face categories", async () => {
  test.setTimeout(180_000);
  let context: LaunchedSurfaceApp | null = null;
  try {
    context=await launchSurfaceApp();
    const {app,page,profileDir}=context;
    const raw=join(profileDir,"threshold-region.raw"), sidecar=join(profileDir,"threshold-region.json");
    const dimensions=[192,128,4], payload=Buffer.alloc(192*128*4*16);
    for (let offset=0;offset<payload.length;offset+=16) payload.writeDoubleLE(500,offset);
    for (const index of [65_535,65_536]) payload.writeDoubleLE(5,index*16+8);
    const yNeighbor=(65_535+192)*16+8;
    payload.writeDoubleLE(1,yNeighbor);
    await writeFile(raw,payload);
    await writeFile(sidecar,JSON.stringify({dimensions,scalarType:"float64",components:2,byteOrder:"little-endian",
      centering:"cell",origin:[10,20,30],spacing:[-1,2,3],direction:[2,1,0,0,1,0,0,0,1],positionUnits:"mm",
      missingValuePolicy:"sentinel",missingValueSentinel:99}));
    await app.evaluate(({dialog},files)=>{dialog.showOpenDialog=async()=>({canceled:false,filePaths:files});},[raw,sidecar]);
    await resizeSurfaceAppWindow(context,1680,1050);
    await resetSurfaceAppState(page);
    await page.getByTestId("workspace-nav-volume").click();
    await page.getByTestId("shared-inspector-tab-provenance").click();
    const panel=page.getByTestId("volume-streaming-panel"), heading=page.getByTestId("volume-view-switcher");
    const openFile=panel.getByTestId("volume-stream-open"), component=panel.getByLabel("Streamed Volume component");
    const measure=panel.getByRole("checkbox",{name:"Measure threshold region"});
    const threshold=panel.getByLabel("Whole-file scan threshold",{exact:true});
    const scan=panel.getByTestId("volume-stream-scan"), status=panel.getByTestId("volume-stream-scan-status");
    const result=panel.getByTestId("volume-stream-scan-result"), region=panel.getByTestId("volume-stream-threshold-region");
    await openFile.click();
    await component.selectOption("1");
    for (const axis of ["X","Y","Z"]) await panel.getByLabel(`Stream region size ${axis}`).fill("4");
    await panel.getByTestId("volume-stream-load").click();
    await expect(heading).toContainText("X 0–3, Y 0–3, Z 0–3");
    await threshold.fill("1");
    await measure.check();
    await expect(panel.getByRole("button",{name:"Add threshold",exact:true})).toBeDisabled();
    await scan.click();
    await expect(status).toHaveText("Whole-file scan complete.");
    await expect(region).toContainText("Volume: 24 mm³");
    await expect(region).toContainText(/Total exposed face area: 56[.,]9705627 mm²/);
    await expect(region).toContainText(/Against known unselected cells: 56[.,]9705627 mm²/);
    await expect(region).toContainText("Against missing samples: 0 mm²");
    await expect(region).toContainText("At file exterior: 0 mm²");
    await result.getByText("Scan provenance",{exact:true}).click();
    await expect(result).toContainText("Read 4322304 bytes · largest read 1048576 bytes · voxel bytes returned 0");
    await expect(result).toContainText("read scratch: 2097152 bytes");
    await expect(heading).toContainText("X 0–3, Y 0–3, Z 0–3");

    await panel.getByRole("button",{name:"Close file",exact:true}).click();
    await expect(panel).toContainText("File closed. The loaded region remains available.");
    await expect(region).toHaveCount(0);
    payload.writeDoubleLE(99,yNeighbor);
    await writeFile(raw,payload);
    await openFile.click();
    await component.selectOption("1");
    await measure.check();
    await scan.click();
    await expect(status).toHaveText("Whole-file scan complete.");
    await expect(region).toContainText("Volume: 24 mm³");
    await expect(region).toContainText(/Total exposed face area: 56[.,]9705627 mm²/);
    await expect(region).toContainText(/Against known unselected cells: 50[.,]9705627 mm²/);
    await expect(region).toContainText("Against missing samples: 6 mm²");
    await threshold.fill("2");
    await expect(region).toHaveCount(0);
    await utimes(sidecar,new Date(),new Date(Date.now()+3000));
    await scan.click();
    await expect(status).toContainText("Volume metadata changed");
    await expect(region).toHaveCount(0);
    await expect(heading).toContainText("X 0–3, Y 0–3, Z 0–3");
  } finally { await closeSurfaceApp(context); }
});

test("Volume ranks whole-file hotspots and opens a clipped edge tile", async () => {
  test.setTimeout(240_000);
  let context: LaunchedSurfaceApp | null = null;
  try {
    context = await launchSurfaceApp();
    const { app, page } = context;
    const raw = test.info().outputPath("ranked-hotspots.raw"), sidecar = test.info().outputPath("ranked-hotspots.json");
    const rankingPath = test.info().outputPath("hotspot-ranking.json");
    const [nx,ny,nz] = [260,130,66], payloadBytes = nx*ny*nz*16;
    const file = await open(raw,"w");
    try {
      await file.truncate(payloadBytes);
      const sample = Buffer.alloc(8);
      const writeSample = async (x:number,y:number,z:number,component:number,value:number) => {
        sample.writeDoubleLE(value);
        await file.write(sample,0,8,(x+nx*(y+ny*z))*16+component*8);
      };
      for (const [x,y,z,count] of [[1,1,1,2],[192,64,0,9],[128,0,0,5],[256,128,64,5]]) {
        const rowWidth=Math.min(64,nx-x);
        for(let i=0;i<count;i++)await writeSample(x+i%rowWidth,y+Math.floor(i/rowWidth),z,1,12);
      }
      await writeSample(64,0,0,1,10);
      await writeSample(64,0,1,1,999);
      await writeSample(64,0,2,1,Infinity);
      await writeSample(64,0,3,1,NaN);
      await writeSample(64,0,4,0,500);
    } finally { await file.close(); }
    await writeFile(sidecar,JSON.stringify({
      dimensions:[nx,ny,nz],scalarType:"float64",components:2,byteOrder:"little-endian",valueUnits:"K",
      origin:[10,20,30],spacing:[0.5,2,3],direction:[0,-1,0,1,0,0,0,0,1],positionUnits:"mm",
      missingValuePolicy:"sentinel",missingValueSentinel:999,
    }));
    await app.evaluate(({dialog},files)=>{
      dialog.showOpenDialog=async()=>({canceled:false,filePaths:files});
    },[raw,sidecar]);
    await resizeSurfaceAppWindow(context,1680,1050);
    await resetSurfaceAppState(page);
    await page.getByTestId("workspace-nav-volume").click();
    await page.getByTestId("shared-inspector-tab-provenance").click();
    const panel=page.getByTestId("volume-streaming-panel"), heading=page.getByTestId("volume-view-switcher");
    const status=panel.getByTestId("volume-stream-scan-status"), loadStatus=panel.getByTestId("volume-stream-status");
    const scan=panel.getByTestId("volume-stream-scan"), result=panel.getByTestId("volume-stream-scan-result");
    await panel.getByTestId("volume-stream-open").click();
    await panel.getByLabel("Streamed Volume component").selectOption("1");
    for (const axis of ["X","Y","Z"]) await panel.getByLabel(`Stream region size ${axis}`).fill("4");
    await panel.getByTestId("volume-stream-load").click();
    await expect(loadStatus).toContainText("Loaded 4 × 4 × 4 region");
    await expect(heading).toContainText("X 0–3, Y 0–3, Z 0–3");
    const threshold=panel.getByLabel("Whole-file scan threshold",{exact:true});
    await threshold.fill("10");
    await panel.getByRole("checkbox",{name:"Rank matching regions"}).check();
    await expect(panel.getByRole("button",{name:"Add threshold"})).toBeDisabled();
    await page.evaluate(()=>{
      const api=(window as Window & {volumeStream:VolumeStreamApi}).volumeStream;
      const stop=api.onScanProgress(()=>{
        stop();
        document.querySelector<HTMLButtonElement>('[data-testid="volume-stream-scan-cancel"]')?.click();
      });
    });
    await scan.click();
    await expect(status).toContainText("cancelled");
    await expect(result).toHaveCount(0);
    await expect(scan).toBeEnabled();

    await scan.click();
    await expect(status).toHaveText("Whole-file scan complete.");
    await expect(heading).toContainText("X 0–3, Y 0–3, Z 0–3");
    const ranking=result.getByRole("region",{name:"Ranked matching regions"});
    await expect(ranking).toContainText("Showing 4 of 4 matching tiles");
    await expect(ranking.getByRole("listitem").locator("strong")).toHaveText([
      "9 above threshold","5 above threshold","5 above threshold","2 above threshold",
    ]);
    await expect(ranking.getByRole("listitem").nth(1)).toContainText("X 128–191, Y 0–63, Z 0–63");
    await expect(ranking.getByRole("listitem").nth(2)).toContainText("X 256–259, Y 128–129, Z 64–65");
    await result.getByText("Scan provenance",{exact:true}).click();
    await expect(result).toContainText(`Read ${payloadBytes} bytes · largest read 1048576 bytes · voxel bytes returned 0`);
    await expect(result).toContainText("Tile counters: 120 bytes");
    await app.evaluate(({session},target)=>session.defaultSession.once("will-download",(_event,item)=>item.setSavePath(target)),rankingPath);
    await result.getByRole("button",{name:"Save ranking",exact:true}).click();
    await expect.poll(async()=>{
      try { return (await readFile(rankingPath)).length; } catch { return 0; }
    }).toBeGreaterThan(0);
    const saved: SavedStreamRanking = JSON.parse(await readFile(rankingPath,"utf8"));
    expect(saved).toMatchObject({component:1,threshold:10,aboveCount:21});
    expect(saved.ranking.tiles.map(tile=>tile.aboveCount)).toEqual([9,5,5,2]);
    const inspect=(rank:number)=>ranking.getByRole("button",{name:`Inspect ranked region ${rank}`});
    await inspect(3).click();
    await expect(loadStatus).toContainText("Loaded 4 × 2 × 2 region");
    await expect(heading).toContainText("X 256–259, Y 128–129, Z 64–65 · component 2 of 2");

    await threshold.fill("12");
    await expect(ranking).toHaveCount(0);
    await scan.click();
    await expect(ranking).toContainText("Showing 0 of 0 matching tiles");
    await expect(ranking.getByRole("button",{name:/^Inspect ranked region/})).toHaveCount(0);
    await threshold.fill("10");
    await scan.click();
    await expect(inspect(1)).toBeEnabled();
    await utimes(sidecar,new Date(),new Date(Date.now()+3000));
    await inspect(1).click();
    await expect(loadStatus).toContainText("Volume metadata changed");
    await expect(ranking).toHaveCount(0);
    await expect(heading).toContainText("X 256–259, Y 128–129, Z 64–65");

    await closeSurfaceApp(context);
    context=null;
    context=await launchSurfaceApp();
    const reopened = context.page, reopenedApp = context.app;
    await reopenedApp.evaluate(({dialog},files)=>{
      dialog.showOpenDialog=async()=>({canceled:false,filePaths:files});
    },[raw,sidecar]);
    await resizeSurfaceAppWindow(context,1680,1050);
    await resetSurfaceAppState(reopened);
    await reopened.getByTestId("workspace-nav-volume").click();
    await reopened.getByTestId("shared-inspector-tab-provenance").click();
    const reopenedPanel = reopened.getByTestId("volume-streaming-panel");
    const reopenedHeading = reopened.getByTestId("volume-view-switcher");
    const reopenedStatus = reopenedPanel.getByTestId("volume-stream-status");
    const savedResult = reopenedPanel.getByTestId("volume-stream-saved-ranking");
    const notice = reopenedPanel.getByTestId("volume-stream-ranking-notice");
    const chooseRanking = async (path:string) => {
      const chooser = reopened.waitForEvent("filechooser");
      await reopenedPanel.getByRole("button",{name:"Open saved ranking…"}).click();
      await (await chooser).setFiles(path);
    };
    await reopenedPanel.getByTestId("volume-stream-open").click();
    await expect(reopenedPanel.getByTestId("volume-stream-source")).toContainText("ranked-hotspots.raw");
    const originalView = await reopenedHeading.innerText();
    await reopened.evaluate(()=>{
      const api=(window as Window & {volumeStream:VolumeStreamApi}).volumeStream;
      api.onScanProgress(()=>{ document.body.dataset.rankingScanStarted="true"; });
    });

    const invalidPath = test.info().outputPath("invalid-ranking.json");
    const invalid = structuredClone(saved);
    invalid.ranking.tiles[2].size[0]++;
    await writeFile(invalidPath,JSON.stringify(invalid));
    await chooseRanking(invalidPath);
    await expect(notice).toContainText("invalid counts or tile bounds");
    await expect(savedResult).toHaveCount(0);
    await expect.poll(()=>reopenedHeading.innerText()).toBe(originalView);

    const wrongCountPath = test.info().outputPath("wrong-count-ranking.json");
    const wrongCount = structuredClone(saved);
    wrongCount.ranking.tiles[2].aboveCount--;
    wrongCount.aboveCount--;
    await writeFile(wrongCountPath,JSON.stringify(wrongCount));
    await chooseRanking(wrongCountPath);
    await savedResult.getByRole("button",{name:"Inspect ranked region 3"}).click();
    await expect(reopenedStatus).toContainText("tile count differs from the saved ranking");
    await expect.poll(()=>reopenedHeading.innerText()).toBe(originalView);

    await chooseRanking(rankingPath);
    await expect(savedResult).toContainText("Component 2 of 2 · Threshold 10 K");
    await expect(savedResult.getByRole("listitem").locator("strong")).toHaveText([
      "9 above threshold","5 above threshold","5 above threshold","2 above threshold",
    ]);
    await expect.poll(()=>reopenedHeading.innerText()).toBe(originalView);
    await savedResult.getByRole("button",{name:"Inspect ranked region 3"}).click();
    await expect(reopenedStatus).toContainText("Saved tile count verified.");
    await expect(reopenedHeading).toContainText("X 256–259, Y 128–129, Z 64–65 · component 2 of 2");
    await reopenedPanel.getByText("Loaded region read diagnostics",{exact:true}).click();
    await expect(reopenedPanel.getByTestId("volume-stream-read-diagnostics")).toContainText("Read 256 bytes");
    await expect(reopened.locator("body")).not.toHaveAttribute("data-ranking-scan-started","true");
    const target=test.info().outputPath("ranked-edge.npy"), metadataPath=test.info().outputPath("ranked-edge.json");
    await reopenedApp.evaluate(({dialog},filename)=>{
      dialog.showSaveDialog=async()=>({canceled:false,filePath:filename});
    },target);
    await reopened.getByTestId("volume-inspector").getByRole("button",{name:"Export NPY",exact:true}).click();
    await expect.poll(async()=>{
      try { return (await readFile(metadataPath)).length; } catch { return 0; }
    }).toBeGreaterThan(0);
    expect(JSON.parse(await readFile(metadataPath,"utf8"))).toMatchObject({
      dimensions:[4,2,2],origin:[-246,148,222],positionUnits:"mm",valueUnits:"K",
    });
    const exported=await readFile(target), offset=10+exported.readUInt16LE(8);
    const values=Array.from({length:16},(_,i)=>exported.readDoubleLE(offset+i*8));
    expect(values.filter(value=>value===12)).toHaveLength(5);
    expect(values.filter(value=>value===0)).toHaveLength(11);

    await reopenedPanel.getByRole("button",{name:"Close file",exact:true}).click();
    await expect(reopenedStatus).toContainText("File closed");
    await utimes(raw,new Date(),new Date(Date.now()+3000));
    await reopenedPanel.getByTestId("volume-stream-open").click();
    await chooseRanking(rankingPath);
    await expect(notice).toContainText("different file generation");
    await expect(savedResult).toHaveCount(0);
    await expect(reopenedHeading).toContainText("X 256–259, Y 128–129, Z 64–65");
  } finally { await closeSurfaceApp(context); }
});
