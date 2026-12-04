import {test,expect} from "@playwright/test";
import {mkdtempSync,rmSync} from "node:fs";
import path from "node:path";
import os from "node:os";
import type {ElectronApplication} from "playwright";
import {launchRepoElectron} from "./helpers/electronLauncher";
const root=path.resolve(__dirname,"../..");

test("Geometry report keeps a single object preview compact across window sizes",async({},info)=>{
  test.setTimeout(120000);
  const profile=mkdtempSync(path.join(os.tmpdir(),"math3d-report-layout-"));let app:ElectronApplication|null=null;
  try{
    const env:NodeJS.ProcessEnv={...process.env,APPDATA:profile,LOCALAPPDATA:profile};delete env.ELECTRON_RUN_AS_NODE;
    app=await launchRepoElectron({args:["."],cwd:root,env});const page=await app.firstWindow();await page.waitForLoadState("domcontentloaded");
    await page.setViewportSize({width:2240,height:1200});
    await page.evaluate(()=>{localStorage.clear();localStorage.setItem("math3d.computeEngines.firstLaunchSeen","1");});await page.reload();
    await page.getByRole("button",{name:"Geometry",exact:true}).first().click();
    await page.getByTestId("geometry-professional-panel-analysis").click();
    await page.getByRole("button",{name:"Hide toolbars",exact:true}).click();
    await page.getByTestId("geometry-open-report").click();
    const report=page.getByTestId("geometry-report"),views=report.getByTestId("geometry-report-object-views"),grid=views.getByTestId("geometry-report-object-images");
    await expect(grid.locator("img")).toHaveCount(1,{timeout:30000});
    for(const [width,height]of [[2240,1200],[1280,800],[820,1000]]){
      await page.setViewportSize({width,height});
      await expect.poll(async()=>Math.round((await grid.locator("img").boundingBox())?.height??0)).toBeLessThanOrEqual(120);
      const image=await grid.locator("img").boundingBox(),card=await grid.locator("article").boundingBox();
      expect(image!.width).toBeLessThanOrEqual(210);expect(image!.height).toBeGreaterThan(30);expect(card!.height).toBeLessThanOrEqual(150);expect(Math.round(card!.width)).toBeLessThanOrEqual(440);
      expect(await report.evaluate(element=>element.scrollWidth<=element.clientWidth+1)).toBe(true);
      if(width>900)expect((await page.getByTestId("main-viewer").boundingBox())!.y).toBeLessThanOrEqual(80);
      await report.locator(".geometry-report-body").evaluate(element=>{element.scrollTop=0;});
      await page.screenshot({path:info.outputPath(`geometry-report-compact-${width}.png`),fullPage:true});
    }
    await page.setViewportSize({width:1920,height:1080});await report.getByRole("tab",{name:"Views",exact:true}).click();
    const hero=views.getByTestId("geometry-report-view-hero");await expect(hero).toBeVisible();expect(Math.round((await hero.boundingBox())!.height)).toBeLessThanOrEqual(300);
    await expect(views.getByRole("button",{name:"Front · +Z",exact:true})).toBeVisible();
    await report.locator(".geometry-report-body").evaluate(element=>{element.scrollTop=0;});
    await page.screenshot({path:info.outputPath("geometry-report-focused-view.png"),fullPage:true});
  }finally{if(app)await app.close().catch(()=>{});rmSync(profile,{recursive:true,force:true});}
});
