import { expect,test } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { mkdtemp,open,readFile,rm,utimes,writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join,resolve,dirname,basename } from "node:path";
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
