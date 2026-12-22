import { test, expect, type Page } from "@playwright/test";
async function openClosedMesh(page: Page, graph = false) {
  await page.addInitScript(() => localStorage.setItem("math3d.computeEngines.firstLaunchSeen", "1"));
  await page.goto("/");
  if (graph) {
    await page.getByTestId("workspace-nav-graphs").click();
    const g = page.getByTestId("graphs-workspace");
    await g.getByLabel("Graph toolstrip").selectOption("Panel");
    await g.getByRole("button", {name:"Study · Sections"}).click();
  } else {
    await page.getByTestId("workspace-nav-kernel-lab").click();
    const lab = page.getByRole("region", {name:"Kernel Lab workspace"});
    await lab.getByRole("toolbar",{name:"Kernel Lab tools"}).getByRole("button",{name:"Notebook",exact:true}).click();
    await lab.getByText("Sections and continuation",{exact:true}).click();
  }
  await page.getByText("Closed mesh volume check",{exact:true}).click();
  return page.getByRole("region",{name:"Closed mesh volume study"});
}
test("MK-I130–133 compare a box and reject an open shell", async ({page}) => {
  const panel = await openClosedMesh(page);
  await panel.getByRole("button",{name:"Check closed mesh"}).click();
  await expect(panel.getByTestId("closed-signed-volume")).toHaveText("24");
  await expect(panel.getByTestId("closed-slice-volume")).toHaveText("24");
  await panel.getByLabel("Closed mesh selected slab").fill("12");
  await expect(panel.getByTestId("closed-mesh-selected")).toContainText("1.4375");
  await panel.getByLabel("Closed mesh fixture").selectOption("open");
  await expect(panel.getByTestId("closed-signed-volume")).toHaveCount(0);
  await panel.getByRole("button",{name:"Check closed mesh"}).click();
  await expect(panel).toContainText("Shell checks failed");
  await expect(panel.getByTestId("closed-slice-volume")).toHaveText("Unavailable");
  await expect(panel.getByLabel("Closed mesh selected slab")).toHaveCount(0);
});
test("GC-115–120 plot a separate closed mesh cumulative snapshot in Graph", async ({page})=>{
  const panel=await openClosedMesh(page,true);
  await panel.getByLabel("Closed mesh slab count").selectOption("16");
  await panel.getByRole("button",{name:"Check closed mesh"}).click();
  await panel.getByLabel("Closed mesh profile quantity").selectOption("cumulative");
  await expect(panel.getByTestId("closed-mesh-sample")).toHaveCount(16);
  await panel.getByLabel("Closed mesh selected slab").fill("16");
  await expect(panel.getByRole("region",{name:"Closed mesh profile"})).toContainText("24 · Cumulative volume");
  await panel.getByRole("button",{name:"Plot closed mesh profile in Graph"}).click();
  await expect(panel).toContainText("Closed mesh profile added to Graph");
  const d=page.waitForEvent("download");
  await panel.getByRole("button",{name:"Download mesh profile CSV"}).click();
  expect((await d).suggestedFilename()).toBe("closed-mesh-profile.csv");
});
import { readFile } from "node:fs/promises";
test("GUX-61–66 replay archived mesh bytes offline in a fresh portrait Graph client",async({page,browser})=>{
  const panel=await openClosedMesh(page,true);
  await panel.getByRole("button",{name:"Check closed mesh"}).click();
  await panel.getByLabel("Closed mesh profile quantity").selectOption("cumulative");
  await panel.getByLabel("Closed mesh selected slab").fill("12");
  const download=page.waitForEvent("download");
  await panel.getByRole("button",{name:"Save mesh volume archive"}).click();
  const raw=await readFile(await (await download).path(),"utf8");
  const fresh=await browser.newPage({baseURL:new URL(page.url()).origin,viewport:{width:412,height:846}});
  try {
    const target=await openClosedMesh(fresh,true);
    await fresh.context().setOffline(true);
    const send=(content:string)=>target.getByLabel("Reopen mesh volume archive").setInputFiles({name:"mesh.json",mimeType:"application/json",buffer:Buffer.from(content)});
    await send(raw);
    await expect(target.getByTestId("closed-signed-volume")).toHaveText("24");
    await expect(target.getByLabel("Closed mesh selected slab")).toHaveValue("12");
    await expect(target.getByLabel("Closed mesh profile quantity")).toHaveValue("cumulative");
    const tampered=JSON.parse(raw);tampered.report.volume=100;
    await send(JSON.stringify(tampered));
    await expect(target.getByRole("alert")).toContainText("measurements differ");
    await expect(target.getByLabel("Closed mesh selected slab")).toHaveValue("12");
  } finally {await fresh.close();}
});
