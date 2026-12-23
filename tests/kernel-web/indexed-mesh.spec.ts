import {test,expect,type Page} from "@playwright/test";
import {readFile} from "node:fs/promises";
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
async function study(page:Page,fixture:string,graph=true){
 const parent=await open(page,graph);
 await parent.getByLabel("Closed mesh fixture").selectOption(fixture);
 await parent.getByText("Indexed mesh studies",{exact:true}).click();
 return parent.getByRole("region",{name:"Indexed mesh studies"});
}
async function restore(page:Page,fresh:Page){
 const download=page.waitForEvent("download");
 await page.getByRole("button",{name:"Save indexed study",exact:true}).click();
 const buffer=await readFile(await (await download).path());
 const view=await study(fresh,"box",false);
 await fresh.context().setOffline(true);
 await view.getByLabel("Reopen indexed study").setInputFiles({name:"study.json",mimeType:"application/json",buffer});
 await expect(view).toContainText("Archive recomputed");
 return view;
}
test("MK-I154–157 GC-151–156 GUX-97–102 inspect and replay a torus generator",async({page,browser})=>{
 const view=await study(page,"torus");
 await view.getByRole("button",{name:"Run mesh study"}).click();
 await expect(view.getByTestId("mesh-betti")).toContainText("(1, 2, 1)");
 await view.getByLabel("Mesh edge path").selectOption("2");
 const trace=await view.getByTestId("mesh-path").innerText();
 await expect(view.getByTestId("mesh-trace")).toHaveCount(1);
 await view.getByRole("button",{name:"Plot mesh study in Graph"}).click();
 await expect(view).toContainText("Mesh study added to Graph");
 const fresh=await browser.newPage({baseURL:new URL(page.url()).origin,viewport:{width:412,height:846}});
 try{const second=await restore(page,fresh);
 await expect(second.getByLabel("Mesh edge path")).toHaveValue("2");
 await expect(second.getByTestId("mesh-path")).toHaveText(trace);
 }finally{await fresh.close()}
});
