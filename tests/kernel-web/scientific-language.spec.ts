import { test, expect, type Page } from "@playwright/test";
async function commands(page: Page) {
  await page.addInitScript(() => localStorage.setItem("math3d.computeEngines.firstLaunchSeen", "1"));
  await page.goto("/");
  await page.getByTestId("open-command-bar").click();
  const bar = page.getByRole("dialog", { name: "Math3D command bar" });
  const editor = bar.getByRole("textbox", { name: "Command bar" });
  const submit = async (source: string) => {
    await editor.fill(source);
    await editor.press("Control+Enter");
  };
  return { bar, editor, submit, result: bar.getByLabel("Command result") };
}
test("Scientific commands keep delayed definitions across previews and show numerical evidence", async ({
  page,
}) => {
  const { bar, editor, submit, result } = await commands(page);
  await submit("a=2; f[x_]:=a*x; g[x_]=a*x");
  await editor.fill("a=4; {f[3],g[3]}");
  await bar.getByRole("button", { name: "Preview plan" }).click();
  await expect(bar.getByRole("region", { name: "Command plan" })).toContainText("Plan ready");
  await editor.press("Control+Enter");
  await expect(result).toHaveText("{12,6}");
  await submit("f[x_]:=f[x]; f[1]");
  await expect(bar.getByRole("alert")).toContainText("LANG010");
  await submit("Map[f,Range[3]]");
  await expect(result).toHaveText("{4,8,12}");
  await submit("Cancel[(x^2-1)/(x-1)]");
  await expect(bar.locator(".scientific-result")).toContainText("!= 0");
  await submit("LinearSolve[{{1,0},{0,0.00000000000001}},{1,1}]");
  await expect(bar.getByRole("alert")).toContainText("Near-singular");
  await submit("NIntegrate[Exp[-x^2],{x,-1,1}]");
  await expect(result).toContainText("1.49364826");
  await bar.getByText("Calculation evidence", { exact: true }).click();
  await expect(bar.locator(".scientific-result")).toContainText("adaptive-simpson");
});
test("Scientific commands report catenoid convergence and explicitly open a Mesh snapshot", async ({
  page,
}) => {
  const { bar, submit, result } = await commands(page);
  const c = "ParametricPlot3D[{Cosh[v] Cos[u],Cosh[v] Sin[u],v},{u,0,2 Pi},{v,-1.25,1.25}]";
  await submit("M3DReport[" + c + "]");
  await expect(result).toContainText("49 common interior samples");
  await submit(c);
  await bar.getByRole("button", { name: "Open snapshot in Mesh" }).click();
  await expect(bar).toHaveCount(0);
  await expect(page.getByTestId("workspace-nav-mesh")).toHaveAttribute("aria-pressed", "true");
});
test("Scientific commands add one open chart snapshot to Geometry on request", async ({ page }) => {
  const { bar, submit } = await commands(page);
  await submit("Plot3D[x*y,{x,0,1},{y,0,1}]");
  await bar.getByRole("button", { name: "Add snapshot to Geometry" }).click();
  await expect(bar).toHaveCount(0);
  await expect(page.getByTestId("workspace-nav-geometry")).toHaveAttribute("aria-pressed", "true");
  await expect(
    page.getByRole("button", { name: "Plot3D · Native · 17 × 17 · open chart In scene", exact: true }),
  ).toHaveCount(1);
  await expect(page.getByRole("textbox", { name: "Name", exact: true })).toHaveValue(
    "Plot3D · Native · 17 × 17 · open chart",
  );
  await expect(page.getByText(/After: mesh V289 F512/)).toBeVisible();
});

test("Notebook documents preserve title, selection and inert receipt history across reload", async ({
  page,
}) => {
  const { bar, submit } = await commands(page);
  await submit('nb=NotebookPut[Notebook[{Cell["Radius study","Title"]}]]');
  await expect(bar.getByRole("heading", { name: "Radius study" })).toBeVisible();
  await submit('NotebookWrite[nb,Cell["Note","Text"]]');
  await bar.getByRole("button", { name: "Edit cell 2" }).click();
  await submit('NotebookWrite[nb,Cell["Replacement","Text"]]');
  await expect(bar.getByText("Replacement", { exact: true })).toBeVisible();
  await page.reload();
  await page.getByTestId("open-command-bar").click();
  await expect(bar.getByText("Replacement", { exact: true })).toBeVisible();
  await bar.getByText("Immutable revisions", { exact: true }).click();
  await bar.locator("summary").filter({ hasText: "nb r2" }).click();
  await bar.getByRole("button", { name: "Verify replay" }).click();
  await expect(bar.getByText(/Verified sha256:/)).toBeVisible();
});
test("Portable source inspection and copying leave the active session untouched", async ({ page }) => {
  const { bar, editor, submit, result } = await commands(page);
  await submit("a=7");
  await bar.getByText("Portable source and manifest", { exact: true }).click();
  const file = bar.getByLabel("Inspect file");
  await file.setInputFiles({ name: "study.wl", mimeType: "text/plain", buffer: Buffer.from("a=19") });
  await expect(bar.getByText("Ready for review. No execution.", { exact: true })).toBeVisible();
  await expect(editor).toHaveValue("a=7");
  await bar.getByRole("button", { name: "Copy to editor" }).click();
  await expect(editor).toHaveValue("a=19");
  await submit("a");
  await expect(result).toHaveText("7");
  await file.setInputFiles({
    name: "unsafe.wl",
    mimeType: "text/plain",
    buffer: Buffer.from('Hold[Get["file"]]'),
  });
  await expect(bar.getByText(/LANG009/)).toBeVisible();
  await expect(bar.getByRole("button", { name: "Copy to editor" })).toHaveCount(0);
});

test("Scientific studies expose channel source and downloadable sweep evidence", async ({ page }) => {
  const { bar, editor, result } = await commands(page);
  await bar.getByText("Scientific studies", { exact: true }).click();
  await bar.getByLabel("Prepared state").selectOption("1");
  await bar.getByRole("button", { name: "Insert channel" }).click();
  await expect(editor).toHaveValue("M3DQubitChannel[M3DDensityMatrix[{0,1}],3,25/100,0]");
  await editor.press("Control+Enter");
  await expect.poll(async () => JSON.parse((await result.textContent()) || "[]")?.[0]?.[0]?.[0]).toBeCloseTo(0.125, 12);
  await bar.getByRole("button", { name: "Ring torus", exact: true }).click();
  await editor.press("Control+Enter");
  await expect(result).toContainText("6 valid");
  const data = bar.getByRole("region", { name: "Ring torus dataset" });
  await expect(data.getByRole("row")).toHaveCount(8);
  await expect(data.getByText("Requires R > r")).toBeVisible();
  await expect(data.getByRole("link", { name: "Download CSV" })).toHaveAttribute("download", "torus.csv");
});

test("MK-I78–81 compare valid rings, replay evidence and stage the selected chart", async ({page})=>{
  const {bar,editor,submit}=await commands(page);
  await submit("M3DTorusSweep[1,4,1,7]");
  const panel=bar.getByRole("region",{name:"Ring torus dataset"});
  await expect(panel.getByLabel("Selected radius").locator("option")).toHaveCount(6);
  await panel.getByLabel("Reference radius").selectOption("4");
  await panel.getByText("Profile convergence").click();
  await expect(panel.getByRole("img",{name:"Relative errors by profile sides"})).toBeVisible();
  await expect(panel.getByText("256 sides",{exact:false})).toBeVisible();
  const file=page.waitForEvent("download");
  await panel.getByText("Save comparison").click();
  const path=await (await file).path();
  await submit("1+2");
  await bar.getByText("Scientific studies",{exact:true}).click();
  const replay=bar.getByRole("region",{name:"Saved torus comparison"});
  const input=replay.getByLabel("Replay torus comparison");
  await input.setInputFiles(path!);
  await expect(replay).toContainText("Verified against a recomputed sweep");
  await expect(replay.getByLabel("Reference radius")).toHaveValue("4");
  await expect(editor).toHaveValue("1+2");
  await replay.getByRole("button",{name:"Edit selected surface command"}).click();
  await expect(editor).toHaveValue(/^ParametricPlot3D\[\{\(4\+1 Cos/);
  await input.setInputFiles({name:"broken.json",mimeType:"application/json",buffer:Buffer.from("{}")});
  await expect(replay).toContainText("Invalid torus comparison");
  await expect(replay.getByLabel("Selected radius")).toHaveCount(0);
});

test("MK-I82–85 stage a ring mesh, inspect a coarser grid and export that geometry", async ({page})=>{
  const {bar,editor,submit,result}=await commands(page);
  await submit("M3DTorusSweep[1,4,1,7]");
  const panel=bar.getByRole("region",{name:"Ring torus dataset"});
  await panel.getByLabel("Selected radius").selectOption("4");
  await panel.getByLabel("Segments per axis").selectOption("32");
  await panel.getByRole("button",{name:"Edit mesh study command"}).click();
  await expect(editor).toHaveValue("M3DTorusMeshStudy[3,1,32]");
  await expect(result).toHaveCount(0);
  await editor.press("Control+Enter");
  await expect(result).toContainText("2048 triangles");
  const mesh=bar.getByRole("region",{name:"Ring mesh comparison"});
  await mesh.getByLabel("Mesh refinement").selectOption("0");
  await expect(mesh).toContainText("64 vertices · 192 edges · 128 faces · χ = 0");
  const path=mesh.getByRole("img").locator("path");
  const before=await path.getAttribute("d");
  await mesh.getByRole("slider",{name:/Mesh tilt/}).press("ArrowRight");
  await expect(path).not.toHaveAttribute("d",before!);
  for(const [name,file] of [["Download selected OBJ","ring-8.obj"],["Download mesh study","ring-study.json"]]){
    const event=page.waitForEvent("download");
    await mesh.getByRole("button",{name}).click();
    const download=await event;
    expect(download.suggestedFilename()).toBe(file);
    const raw=await (await import("node:fs/promises")).readFile((await download.path())!,"utf8");
    if(file.endsWith(".obj"))expect(raw.match(/^f /gm)).toHaveLength(128);
    else expect(JSON.parse(raw)).toMatchObject({selectedSegments:8,study:{n:32,R:3,r:1}});
  }
  await submit("M3DTorusMeshStudy[1,1,32]");
  await expect(mesh).toHaveCount(0);
  await expect(bar.getByRole("alert")).toBeVisible();
});

test("MK-I86–89 link curvature layers, probes and the selected triangle level to Mesh", async ({page})=>{
  const {bar,submit}=await commands(page);
  await submit("M3DSurfaceMeshStudy[Sphere[2],33]");
  const panel=bar.getByRole("region",{name:"Surface mesh comparison"});
  await expect(panel).toContainText("28 shared interior probes");
  await panel.getByLabel("Quantity").selectOption("H");
  await panel.getByLabel("Layer").selectOption("mesh");
  await expect(panel.getByLabel("Linked curvature probe")).toContainText("Analytical -0.5");
  await panel.getByLabel("v sample").press("Home");
  await expect(panel.getByLabel("Linked curvature probe")).toContainText("pole");
  await expect(panel.getByText("Open probe in Surface")).toBeDisabled();
  await panel.getByRole("img",{name:"Curvature heatmap"}).click();
  await expect(panel.getByLabel("Linked curvature probe")).toContainText("compared");
  await panel.getByRole("button",{name:"17 × 17"}).click();
  await expect(panel.getByRole("img",{name:"Curvature convergence"})).toBeVisible();
  await panel.getByText("Open 480 triangles in Mesh").click();
  await expect(bar).toHaveCount(0);
  await expect(page.getByTestId("workspace-nav-mesh")).toHaveAttribute("aria-pressed","true");
});

test("MK-I86–89 send a custom chart probe to Surface", async ({page})=>{
  const {bar,submit}=await commands(page);
  await submit("M3DSurfaceMeshStudy[ParametricPlot3D[{u,v,u*v},{u,-1,1},{v,-1,1}],17]");
  const panel=bar.getByRole("region",{name:"Surface mesh comparison"});
  await expect(panel).toContainText("Open surface");
  await panel.getByLabel("u sample").press("ArrowRight");
  await panel.getByText("Open probe in Surface").click();
  await expect(bar).toHaveCount(0);
  await expect(page.getByTestId("workspace-nav-surfaces")).toHaveAttribute("aria-pressed","true");
});

test("MK-I86–89 admit saddle and cylinder studies through the command bar", async ({page})=>{
  const {bar,submit}=await commands(page);
  for(const [input,kind] of [["M3DSaddle[1/2]","saddle"],["Cylinder[1]","cylinder"]]){
    await submit("M3DSurfaceMeshStudy["+input+",33]");
    const panel=bar.getByRole("region",{name:"Surface mesh comparison"});
    await expect(panel).toContainText("Curvature · "+kind);
    await expect(panel).toContainText("49 shared interior probes");
    await expect(panel.getByLabel("Linked curvature probe")).toContainText("compared");
  }
});

test("MK-I90–93 rotate a section, inspect topology and switch refinement", async ({page})=>{
  const {bar,submit}=await commands(page)
  await submit("M3DSurfaceMeshStudy[Cylinder[1],33]")
  const panel=bar.getByRole("region",{name:"Surface mesh comparison"})
  await panel.getByText("Align κ1").click()
  const cut=panel.getByLabel("Normal section",{exact:true})
  const first=await cut.innerText()
  await panel.getByText("Align κ2").click()
  await expect(cut).not.toHaveText(first)
  await expect(cut.getByRole("img")).toBeVisible()
  await panel.getByText("Gauss–Bonnet · χ = 0").click()
  await expect(panel).toContainText("64 boundary vertices")
  await panel.getByText("17 × 17",{exact:true}).click()
  await expect(panel).toContainText("32 boundary vertices")
  await expect(panel.getByRole("table",{name:"Refinement evidence"}).getByRole("row")).toHaveCount(4)
  await submit("M3DSurfaceMeshStudy[Sphere[2],17]")
  await expect(panel).toContainText("Umbilic")
  await expect(panel.getByText("Align κ1")).toHaveCount(0)
})

test("MK-I94–97 inspect transport, invalidate and replay the initial data",async({page})=>{
 const {bar,submit}=await commands(page)
 await submit("M3DSurfaceMeshStudy[Sphere[2],17]")
 const panel=bar.getByRole("region",{name:"Surface mesh comparison"})
 await panel.getByText("Geodesic and parallel transport",{exact:true}).click()
 await panel.getByText("Trace geodesic",{exact:true}).click()
 const result=panel.getByLabel("Path result",{exact:true})
 await expect(result).toContainText("completed")
 await expect(result).toContainText("Endpoint gap")
 await panel.getByLabel("Accepted sample").press("Home")
 await expect(result).toContainText("s = 0 · UV")
 await panel.getByText("Copy settings to recipe").click()
 await panel.getByLabel("Path length").fill("0.5")
 await expect(result).toHaveCount(0)
 await panel.getByText("Replay path",{exact:true}).click()
 await expect(result).toContainText("completed")
 await expect(panel.getByLabel("Path length")).toHaveValue("0.75")
})
