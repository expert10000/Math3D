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
async function run(page:Page,graph=false,fixture="overlapping"){
  const panel=await open(page,graph);
  await panel.getByLabel("Closed mesh fixture").selectOption(fixture);
  await panel.getByRole("button",{name:"Check closed mesh"}).click();
  await panel.getByText("Geometric mesh diagnostics",{exact:true}).click();
  const view=panel.getByRole("region",{name:"Geometric mesh diagnostics"});
  await view.getByRole("button",{name:"Run geometric diagnostics"}).click();
  await expect(view.getByTestId("geometry-search-state")).toContainText("Search completed within scope");
  return {panel,view};
}
test("MK-I138–141 inspect overlapping shell pairs, local projection and partial search",async({page})=>{
  const {panel,view}=await run(page);
  await expect(view.getByRole("table",{name:"Geometric components"}).getByRole("row")).toHaveCount(3);
  expect(Number(await view.getByTestId("geometry-count-crossing").textContent())).toBeGreaterThan(0);
  await view.getByLabel("Geometric projection").selectOption("yz");
  await expect(view.getByRole("img",{name:"Selected triangle pair projected in local coordinates"})).toBeVisible();
  await view.getByLabel("Geometric pair budget").selectOption("1");
  await view.getByRole("button",{name:"Run geometric diagnostics"}).click();
  await expect(view.getByTestId("geometry-search-state")).toContainText("Search incomplete");
  await panel.getByLabel("Closed mesh fixture").selectOption("box");
  await panel.getByRole("button",{name:"Check closed mesh"}).click();
  await panel.getByText("Geometric mesh diagnostics",{exact:true}).click();
  await expect(view.getByTestId("geometry-search-state")).toHaveCount(0);
  await view.getByRole("button",{name:"Run geometric diagnostics"}).click();
  await expect(view.getByTestId("geometry-search-state")).toContainText("0 reported pair issues");
});
test("GC-127–132 filter geometric pair points, select a source issue and publish Graph/CSV",async({page})=>{
  const {view}=await run(page,true);
  await view.getByLabel("Geometric issue classification").selectOption("crossing");
  await view.getByLabel("Geometric component filter").selectOption("1");
  const table=view.getByRole("table",{name:"Geometric issue table"});
  const pair=table.getByRole("button").first(),label=await pair.innerText();
  await pair.click();
  await expect(view.getByLabel("Geometric face pair",{exact:true})).toHaveValue(label.replace(" / ","/"));
  await expect(view.getByTestId("geometry-issue-point").first()).toBeVisible();
  await view.getByRole("button",{name:"Plot geometric issues in Graph"}).click();
  await expect(view).toContainText("Geometric issue snapshot added to Graph");
  const d=page.waitForEvent("download");
  await view.getByRole("button",{name:"Download geometric issue CSV"}).click();
  const csv=await readFile(await (await d).path(),"utf8");
  expect(csv).toContain("mesh_checksum");expect(csv).toContain("crossing");
  await view.getByLabel("Geometric pair budget").selectOption("1");
  await view.getByRole("button",{name:"Run geometric diagnostics"}).click();
  await expect(view.getByRole("button",{name:"Plot geometric issues in Graph"})).toBeDisabled();
});
test("GUX-73–78 cold restore selected geometric evidence offline and preserve previous state after rejection",async({page,browser})=>{
  const {view}=await run(page,true);
  await view.getByLabel("Geometric issue classification").selectOption("crossing");
  await view.getByLabel("Geometric component filter").selectOption("1");
  await view.getByRole("table",{name:"Geometric issue table"}).getByRole("button").last().click();
  await view.getByLabel("Geometric projection").selectOption("xz");
  const pair=await view.getByLabel("Geometric face pair",{exact:true}).inputValue(),d=page.waitForEvent("download");
  await view.getByRole("button",{name:"Save geometric diagnostic archive"}).click();
  const raw=await readFile(await (await d).path(),"utf8");
  const fresh=await browser.newPage({baseURL:new URL(page.url()).origin,viewport:{width:412,height:846}});
  try {
    const target=await open(fresh,true);await fresh.context().setOffline(true);
    const send=(content:string)=>target.getByLabel("Reopen geometric diagnostic archive").setInputFiles({name:"geometry.json",mimeType:"application/json",buffer:Buffer.from(content)});
    await send(raw);
    const restored=target.getByRole("region",{name:"Geometric mesh diagnostics"});
    await expect(restored.getByLabel("Geometric face pair",{exact:true})).toHaveValue(pair);
    await expect(restored.getByLabel("Geometric projection")).toHaveValue("xz");
    await expect(restored.getByLabel("Geometric issue classification")).toHaveValue("crossing");
    await expect(restored.getByLabel("Geometric component filter")).toHaveValue("1");
    const bad=JSON.parse(raw);bad.payload.geometry.report.counts.crossing=999999;
    await send(JSON.stringify(bad));
    await expect(target.getByRole("alert")).toContainText("checksum");
    await expect(restored.getByLabel("Geometric face pair",{exact:true})).toHaveValue(pair);
  }finally{await fresh.close();}
});

test("MK-I142–145 and GC-133–138 compare strategies, select live source IDs and inspect nested probes",async({page})=>{
  const {view}=await run(page,true,"nested");
  await expect(view.getByLabel("Geometry strategy")).toHaveValue("bvh");
  await view.getByLabel("Diagnostic candidate pair").selectOption("0/1");
  await expect(view.getByTestId("adjacency-evidence")).toContainText("edge");
  await expect(view.getByTestId("adjacency-evidence")).toContainText("expected");
  const highlight=view.getByRole("img",{name:"Highlighted source faces"});
  await expect(highlight.locator("[data-face-id]")).toHaveCount(2);
  await expect(highlight.locator("[data-face-id='1']")).toHaveCount(1);
  await view.getByLabel("Geometry strategy").selectOption("sweep");
  await expect(highlight).toHaveCount(0);
  await view.getByRole("button",{name:"Run geometric diagnostics"}).click();
  await expect(view.getByRole("table",{name:"Strategy comparison"}).getByRole("row")).toHaveCount(3);
  await view.getByLabel("Component relation",{exact:true}).selectOption("1>0");
  await expect(view.getByTestId("containment-evidence")).toContainText("inside");
  await view.getByRole("button",{name:"Plot inside relations in Graph"}).click();
  await expect(view).toContainText("Inside relations added to Graph");
  const download=page.waitForEvent("download");
  await view.getByRole("button",{name:"Download strategy and relation CSV"}).click();
  expect(await readFile(await (await download).path(),"utf8")).toContain("1>0,1,0,inside");
  await view.getByLabel("Geometric pair budget").selectOption("1");
  await view.getByRole("button",{name:"Run geometric diagnostics"}).click();
  await expect(view.getByRole("button",{name:"Plot inside relations in Graph"})).toBeDisabled();
  await expect(view.getByTestId("containment-evidence")).toContainText("ambiguous");
});

test("GUX-79–84 restore a selected component relation and candidate in a fresh offline client",async({page,browser})=>{
  const {view}=await run(page,true,"nested");
  await view.getByLabel("Component relation",{exact:true}).selectOption("1>0");
  await view.getByLabel("Diagnostic candidate pair").selectOption({index:2});
  const pair=await view.getByLabel("Diagnostic candidate pair").inputValue();
  const download=page.waitForEvent("download");
  await view.getByRole("button",{name:"Save geometric diagnostic archive"}).click();
  const buffer=await readFile(await (await download).path());
  const fresh=await browser.newPage({baseURL:new URL(page.url()).origin,viewport:{width:412,height:846}});
  try {
    const target=await open(fresh,true);
    await fresh.context().setOffline(true);
    await target.getByLabel("Reopen geometric diagnostic archive").setInputFiles({name:"study.json",mimeType:"application/json",buffer});
    await expect(target.getByLabel("Diagnostic candidate pair")).toHaveValue(pair);
    await expect(target.getByLabel("Component relation",{exact:true})).toHaveValue("1>0");
    await expect(target.getByTestId("containment-evidence")).toContainText("inside");
  } finally { await fresh.close(); }
});

test("MK-I146–149 GC-139–144 GUX-85–90 inspect, plot and replay a cavity offline",async({page,browser})=>{
  const panel=await open(page,true);
  await panel.getByLabel("Closed mesh fixture").selectOption("cavity");
  await panel.getByText("Solid validity and shell volumes",{exact:true}).click();
  const ui=panel.getByRole("region",{name:"Exact solid study"});
  await ui.getByRole("button",{name:"Check solid validity"}).click();
  await expect(ui.getByTestId("solid-result")).toContainText("Material volume 21");
  await ui.getByRole("button",{name:/Shell 1 /}).click();
  await expect(ui.getByTestId("shell-detail")).toContainText("cavity · depth 1 · parent 0");
  await ui.getByRole("button",{name:"Plot shell volumes in Graph"}).click();
  await expect(ui).toContainText("Shell volumes added to Graph");
  const download=page.waitForEvent("download");
  await ui.getByRole("button",{name:"Save solid study"}).click();
  const buffer=await readFile(await (await download).path());
  await ui.getByLabel("Solid pair budget").selectOption("1");
  await ui.getByRole("button",{name:"Check solid validity"}).click();
  await expect(ui.getByTestId("solid-result")).toContainText("unresolved");
  await expect(ui.getByRole("button",{name:"Plot shell volumes in Graph"})).toBeDisabled();
  const fresh=await browser.newPage({baseURL:new URL(page.url()).origin,viewport:{width:412,height:846}});
  try{
    const target=await open(fresh);
    await target.getByText("Solid validity and shell volumes",{exact:true}).click();
    await fresh.context().setOffline(true);
    await target.getByLabel("Reopen solid study").setInputFiles({name:"solid.json",mimeType:"application/json",buffer});
    await expect(target.getByTestId("shell-detail")).toContainText("Shell 1 · cavity");
    await expect(target.getByTestId("solid-result")).toContainText("Material volume 21");
  }finally{await fresh.close()}
});

test("MK-I150–153 GC-145–150 GUX-91–96 link a Boolean face, export the mesh and replay both operands offline",async({page,browser})=>{
  const panel=await open(page,true);
  await panel.getByText("Mesh Boolean operations",{exact:true}).click();
  const ui=panel.getByRole("region",{name:"Boolean mesh study"});
  const execute=ui.getByRole("button",{name:"Run Boolean operation"});
  await ui.getByRole("combobox",{name:"Boolean operation",exact:true}).selectOption("intersection");
  await execute.click();
  await expect(ui.getByTestId("boolean-result")).toContainText("intersection · valid · 7.5");
  await ui.getByLabel("Output face").selectOption("2");
  const source=await ui.getByTestId("face-lineage").innerText();
  await expect(ui.locator('[data-face-id="2"]')).toHaveCount(1);
  await ui.getByRole("button",{name:"Plot Boolean volumes in Graph"}).click();
  await expect(ui).toContainText("Boolean volumes added to Graph");
  async function download(name:string){
    const waiting=page.waitForEvent("download");
    await ui.getByRole("button",{name}).click();
    return readFile(await (await waiting).path());
  }
  const mesh=JSON.parse((await download("Download indexed result")).toString());
  expect(mesh.indices.length).toBeGreaterThan(0);
  expect((await download("Download Boolean CSV")).toString()).toContain("24,24,7.5,");
  const buffer=await download("Save Boolean study");
  await ui.getByRole("combobox",{name:"Operand B",exact:true}).selectOption("Disjoint box");
  await expect(ui.getByTestId("boolean-result")).toHaveCount(0);
  await execute.click();
  await expect(ui.getByTestId("boolean-result")).toContainText("empty · 0");
  await expect(ui.getByRole("button",{name:"Download indexed result"})).toHaveCount(0);
  await ui.getByLabel("Boolean pair budget").selectOption("1");
  await execute.click();
  await expect(ui.getByTestId("boolean-result")).toContainText("withheld");
  await expect(ui.getByRole("button",{name:"Plot Boolean volumes in Graph"})).toBeDisabled();
  const fresh=await browser.newPage({baseURL:new URL(page.url()).origin,viewport:{width:412,height:846}});
  try{
    const target=await open(fresh);
    await target.getByText("Mesh Boolean operations",{exact:true}).click();
    await fresh.context().setOffline(true);
    const input=target.getByLabel("Reopen Boolean study");
    await input.setInputFiles({name:"ops.json",mimeType:"application/json",buffer});
    await expect(target.getByTestId("face-lineage")).toHaveText(source);
    await expect(target.getByTestId("boolean-result")).toContainText("intersection · valid · 7.5");
    await input.setInputFiles({name:"bad.json",mimeType:"application/json",buffer:Buffer.from("{}")});
    await expect(target.getByRole("region",{name:"Boolean mesh study"})).toContainText("checksum mismatch");
    await expect(target.getByTestId("face-lineage")).toHaveText(source);
  }finally{await fresh.close()}
});
