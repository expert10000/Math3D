import { test,expect,type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";
async function open(page:Page,graph=false){
  await page.addInitScript(()=>localStorage.setItem("math3d.computeEngines.firstLaunchSeen","1"));
  await page.goto("/");
  if(graph){
    await page.getByTestId("workspace-nav-graphs").click();
    const g=page.getByTestId("graphs-workspace");
    await g.getByLabel("Graph toolstrip").selectOption("Panel");
    await g.getByRole("button",{name:"Study · Sections"}).click();
  }else{
    await page.getByTestId("workspace-nav-kernel-lab").click();
    const lab=page.getByRole("region",{name:"Kernel Lab workspace"});
    await lab.getByRole("toolbar",{name:"Kernel Lab tools"}).getByRole("button",{name:"Notebook",exact:true}).click();
    await lab.getByText("Sections and continuation",{exact:true}).click();
  }
  await page.getByText("Closed mesh volume check",{exact:true}).click();
  return page.getByRole("region",{name:"Closed mesh volume study"});
}
async function setup(page:Page,graph=false){
  const panel=await open(page,graph);
  await panel.getByLabel("Closed mesh slab count").selectOption("16");
  await panel.getByRole("button",{name:"Check closed mesh"}).click();
  await panel.getByText("Mesh provider comparison",{exact:true}).click();
  const view=panel.getByRole("region",{name:"Mesh provider comparison"});
  const download=page.waitForEvent("download");
  await view.getByRole("button",{name:"Download mesh reference request"}).click();
  const req=JSON.parse(await readFile(await (await download).path(),"utf8"));
  const receipt={method:req.method,meshChecksum:req.meshChecksum,planId:req.planId,provider:"python",version:"TEST FIXTURE (not a live provider)",algorithm:"oriented-edge-integral/1",signedVolume:24,rows:req.samples.map((r:Record<string,number>)=>({...r,area:6,perimeter:10}))};
  const send=(r:unknown)=>view.getByLabel("Import mesh reference receipt").setInputFiles({name:"receipt.json",mimeType:"application/json",buffer:Buffer.from(JSON.stringify(r))});
  return {panel,view,receipt,send};
}
test("MK-I134–137 import comparison, refuse foreign plan and clear on recipe change",async({page})=>{
  const {panel,view,receipt,send}=await setup(page);
  await expect(view).toContainText("No receipt / not run");
  await send(receipt);
  await expect(view.getByTestId("mesh-reference-counts")).toHaveText("66 agreement · 0 disagreement · 0 missing");
  await send({...receipt,planId:"wrong"});
  await expect(view.getByRole("alert")).toContainText("does not match");
  await expect(view.getByTestId("mesh-reference-counts")).toHaveText("66 agreement · 0 disagreement · 0 missing");
  await view.getByRole("button",{name:"Run 16/32/64 native convergence"}).click();
  await expect(view.getByRole("table",{name:"Native convergence"}).getByRole("row")).toHaveCount(4);
  await panel.getByLabel("Closed mesh slab count").selectOption("32");
  await panel.getByRole("button",{name:"Check closed mesh"}).click();
  await panel.getByText("Mesh provider comparison",{exact:true}).click();
  await expect(view.getByTestId("mesh-reference-counts")).toHaveCount(0);
});
test("GC-121–126 profile residuals, Graph snapshot and CSV retain disagreement",async({page})=>{
  const {view,receipt,send}=await setup(page,true);
  receipt.rows[0].area=7;
  await send(receipt);
  await view.getByLabel("Reference profile series").selectOption("residual");
  await expect(view.getByTestId("reference-profile-selected")).toHaveText("Native − reference: -1");
  await view.getByRole("button",{name:"Plot mesh comparison in Graph"}).click();
  await expect(view).toContainText("Mesh comparison added to Graph");
  const d=page.waitForEvent("download");
  await view.getByRole("button",{name:"Download comparison CSV"}).click();
  const csv=await readFile(await (await d).path(),"utf8");
  expect(csv).toContain("disagreement,python");
  expect(csv).toContain(receipt.planId);
});
