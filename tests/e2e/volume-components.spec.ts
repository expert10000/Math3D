import { expect, test } from "@playwright/test";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { closeSurfaceApp, launchSurfaceApp, resetSurfaceAppState, resizeSurfaceAppWindow, type LaunchedSurfaceApp } from "./helpers/surfaceAppHarness";

test("Volume component selection qualifies analysis, restores history and retains all scientific tuples",async()=>{
  let context:LaunchedSurfaceApp|null=null;
  const directory=test.info().outputPath("scientific-fixture");await mkdir(directory,{recursive:true});
  const raw=join(directory,"channels.raw"),sidecar=join(directory,"channels.json");
  const values=new Float64Array(125*3),base=2**24;
  for(let i=0;i<125;i++){
    values[3*i]=10+i;
    values[3*i+1]=values[3*i+2]=i===0?-9999:base+.25+i*.5;
  }
  await writeFile(raw,new Uint8Array(values.buffer));
  await writeFile(sidecar,JSON.stringify({dimensions:[5,5,5],spacing:[1,2,3],origin:[0,0,0],direction:[1,0,0,0,1,0,0,0,1],
    centering:"point",scalarType:"float64",components:3,coordinateSystem:"laboratory",positionUnits:"mm",valueUnits:"K",
    missingValuePolicy:"sentinel",missingValueSentinel:-9999,byteOrder:"little-endian"}));
  try {
    context=await launchSurfaceApp();const {page,app}=context;
    await resizeSurfaceAppWindow(context,1680,1050);await resetSurfaceAppState(page);
    await app.evaluate(({dialog},files)=>{dialog.showOpenDialog=async()=>({canceled:false,filePaths:files});},[raw,sidecar]);
    await page.getByTestId("workspace-nav-volume").click();
    const inspector=page.getByTestId("volume-inspector"),heading=page.getByTestId("volume-view-switcher");
    const io=async()=>{await page.getByTestId("shared-inspector-tab-provenance").click();};
    const history=async()=>{await page.getByTestId("shared-inspector-tab-history").click();};
    await io();await inspector.getByTestId("volume-import-scientific").click();
    const selector=inspector.getByLabel("Volume scalar component");
    await expect(selector).toHaveValue("0");await expect(heading).toContainText("component 1 of 3");
    await selector.selectOption("1");await expect(heading).toContainText("component 2 of 3");
    await page.getByTestId("shared-inspector-tab-analysis").click();
    const analysis=inspector.getByTestId("volume-analysis-card");
    await analysis.getByTestId("volume-run-analysis").click();
    await expect(analysis.getByTestId("volume-analysis-status")).toHaveText("Volume analysis complete.");
    const counts=analysis.getByText("Finite / missing",{exact:true}).locator("..").locator("strong");
    await expect.poll(async()=>(await counts.innerText()).replace(/[^0-9]/g,"")).toBe("1241");
    const reportPath=test.info().outputPath("component-two-analysis.json");
    await app.evaluate(({session},file)=>session.defaultSession.once("will-download",(_event,item)=>item.setSavePath(file)),reportPath);
    await analysis.getByRole("button",{name:"Export JSON",exact:true}).click();
    await expect.poll(async()=>{try{return JSON.parse(await readFile(reportPath,"utf8")).volume.source.selectedComponent;}catch{return null;}}).toBe(1);
    const report=JSON.parse(await readFile(reportPath,"utf8"));
    expect(report.analysis.statistics.minimum).toBe(base+.75);expect(report.analysis.statistics.missingCount).toBe(1);
    expect(report.volume.spatial.valueUnits).toBe("K");expect(report.volume.spatial.positionUnits).toBe("mm");
    // Component 3 has identical values; its definition still invalidates component 2 results.
    await io();await selector.selectOption("2");await expect(heading).toContainText("component 3 of 3");
    await page.getByTestId("shared-inspector-tab-analysis").click();
    await expect(analysis.getByRole("button",{name:"Export JSON",exact:true})).toBeDisabled();
    await history();await inspector.getByRole("button",{name:"Undo",exact:true}).click();
    await expect(heading).toContainText("component 2 of 3");
    await inspector.getByRole("button",{name:"Redo",exact:true}).click();
    await expect(heading).toContainText("component 3 of 3");
    await inspector.getByTestId("volume-save-workspace").click();
    const saved=await page.evaluate(()=>JSON.parse(localStorage.getItem("math3d.volume.workspace.v1")!));
    expect(saved.sourceRecipe).toMatchObject({selectedComponent:2,sourceComponents:3});
    expect(JSON.stringify(saved)).not.toContain('"sourceValues"');
    await io();await selector.selectOption("0");await history();
    await inspector.getByTestId("volume-restore-workspace").click();await expect(heading).toContainText("component 3 of 3");
    // A reload drops session snapshots. Reimported original tuples can restore the saved selection.
    await page.reload();await page.getByTestId("workspace-nav-volume").click();
    await io();await inspector.getByTestId("volume-import-scientific").click();await expect(selector).toHaveValue("0");
    await history();await inspector.getByTestId("volume-restore-workspace").click();
    await expect(heading).toContainText("component 3 of 3");
    await io();await expect(selector).toHaveValue("2");
    const target=test.info().outputPath("all-components.npy");
    await app.evaluate(({dialog},file)=>{dialog.showSaveDialog=async()=>({canceled:false,filePath:file});},target);
    await inspector.getByRole("button",{name:"Export NPY",exact:true}).click();
    await expect.poll(async()=>{try{return (await readFile(target)).length;}catch{return 0;}}).toBeGreaterThan(values.byteLength);
    const exported=await readFile(target),headerLength=exported.readUInt16LE(8),offset=10+headerLength;
    expect(exported.subarray(10,offset).toString()).toContain("5, 5, 5, 3");
    expect(exported.subarray(10,offset).toString()).toContain("<f8");
    for(let i=0;i<values.length;i++)expect(exported.readDoubleLE(offset+i*8)).toBe(values[i]);
    expect(JSON.parse(await readFile(test.info().outputPath("all-components.json"),"utf8"))).toMatchObject({components:3,scalarType:"float64",missingValueSentinel:-9999});
    await page.screenshot({path:test.info().outputPath("selected-component-and-source-export.png")});
  } finally {await closeSurfaceApp(context);}
});
