import {expect, test} from "@playwright/test";

test.beforeEach(async ({page}) => {
  await page.addInitScript(() => localStorage.setItem("math3d.computeEngines.firstLaunchSeen", "1"));
  await page.goto("/");
  await page.getByTestId("workspace-nav-kernel-lab").click();
});

test("MK-I98 strict job selection and exact comparison from Plot",async({page})=>{
  const {cell,source,run}=await openSession(page);
  await source.fill("Plot[x^2,{x,0,2}]");
  await run();
  await cell.getByText("Calculate and compare",{exact:true}).click();
  const panel=cell.getByRole("region",{name:"Graph calculation"});
  await panel.getByRole("combobox",{name:"Operation",exact:true}).selectOption("integrate");
  await panel.getByRole("combobox",{name:"Job",exact:true}).selectOption("wolfram");
  await panel.getByRole("button",{name:"Calculate",exact:true}).click();
  await expect(panel.getByRole("alert")).toContainText("unavailable");
  await panel.getByRole("combobox",{name:"Job",exact:true}).selectOption("native");
  await panel.getByRole("button",{name:/Compare Native/}).click();
  await expect(panel.getByTestId("graph-evidence")).toContainText("8/3");
  await expect(panel.getByTestId("graph-evidence")).toContainText("unavailable");
});

test("primary navigation opens the independent Lab and retains an edited notebook", async ({page}) => {
  const lab=page.getByRole("region",{name:"Kernel Lab workspace"});
  const toolbar=lab.getByRole("toolbar",{name:"Kernel Lab tools"});
  await expect(page.getByTestId("architecture-explorer-panel")).toHaveCount(0);
  await expect(page.getByTestId("workspace-nav-kernel-lab")).toHaveAttribute("aria-pressed","true");
  await lab.getByRole("button",{name:"Run calculation",exact:true}).click();
  await expect(lab.getByRole("img",{name:/Result plot/})).toBeVisible();
  await lab.getByRole("slider",{name:/Plot probe/}).press("End");
  await expect(lab.getByText(/x = 3 · y = 24/)).toBeVisible();
  await lab.getByRole("button",{name:"Add calculation to notebook"}).click();
  await expect(lab.getByRole("textbox",{name:"Formula 3",exact:true})).toHaveValue("x^3 - 3*x + 1");
  await lab.getByLabel("Notebook title").fill("Native derivatives");
  await lab.getByRole("button",{name:"Run all",exact:true}).click();
  await expect(lab.getByText("Verified all cells",{exact:true})).toBeVisible();
  await toolbar.getByRole("button",{name:"History"}).click();
  await expect(lab.locator("summary").filter({hasText:/Notebook · Native derivatives/})).toBeVisible();
  await toolbar.getByRole("button",{name:"Notebook"}).click();
  await page.getByTestId("workspace-nav-graphs").click();
  await expect(lab).toHaveCount(0);
  await page.getByRole("button",{name:"Workspace back",exact:true}).click();
  await expect(lab.getByLabel("Notebook title")).toHaveValue("Native derivatives");
});

test("field worker refines, replays a portable mesh and clears results on edits", async ({page}) => {
  const lab=page.getByRole("region",{name:"Kernel Lab workspace"});
  await lab.getByRole("toolbar",{name:"Kernel Lab tools"}).getByRole("button",{name:"Fields"}).click();
  const field=lab.getByRole("region",{name:"Field laboratory"});
  await field.getByRole("button",{name:"Solve field"}).click();
  await expect(field.getByText("u = 0.5 · v = 0.5",{exact:true})).toBeVisible();
  await field.getByRole("button",{name:"Refine at probe"}).click();
  await expect(field.getByRole("rowheader",{name:"64 × 64"})).toBeVisible();
  await expect(field.getByText("u = 0.5 · v = 0.5",{exact:true})).toBeVisible();
  const ready=page.waitForEvent("download");
  await field.getByRole("button",{name:"Export field Project"}).click();
  const download=await ready;
  await field.getByLabel("Domain").selectOption("cylinder");
  await expect(field.getByRole("img",{name:"Selected field row"})).toHaveCount(0);
  await field.getByLabel("Replay field Project").setInputFiles((await download.path())!);
  await expect(field.getByRole("status")).toContainText("Replay matched");
  await expect(field.getByLabel("Domain")).toHaveValue("square");
  await expect(field.getByLabel("Subdivisions")).toHaveValue("64");
});

test("offline comparison recomputes the receipt instead of trusting its verdict",async({page})=>{
  const lab=page.getByRole("region",{name:"Kernel Lab workspace"});
  await lab.getByText("Native and Wolfram · Side by side",{exact:true}).click();
  const file=lab.getByLabel("Wolfram numerical reference");
  const wire={version:1,digits:15,profile:"optimum",objective:"(x-3)^2+2*(y+1)^2",lower:[0,-2],upper:[2,2],values:[2,-1,1]};
  const upload=()=>file.setInputFiles({name:"optimum.json",mimeType:"application/json",
    buffer:Buffer.from(JSON.stringify({name:"optimum",schemaVersion:1,result:{wire,passes:true}}))});
  await upload();
  await expect(lab.getByText(/optimum · Agreement within tolerance/)).toBeVisible();
  wire.values[2]=0;
  await upload();
  await expect(lab.getByText(/optimum · Discrepancy/)).toBeVisible();
});

test("Architecture Explorer shares the full calculator and notebook with main navigation",async({page})=>{
  const lab=page.getByRole("region",{name:"Kernel Lab workspace"});
  const architecture=page.getByTestId("architecture-workspace-panel");
  await lab.getByRole("textbox",{name:"Lab input",exact:true}).fill("x^4+1");
  await lab.getByRole("button",{name:"Explore architecture"}).click();
  await expect(page.getByTestId("workspace-nav-architecture")).toHaveAttribute("aria-pressed","true");
  await architecture.getByRole("button",{name:"Kernel Lab",exact:true}).click();
  await expect(lab.getByRole("textbox",{name:"Lab input",exact:true})).toHaveValue("x^4+1");
  await page.getByTestId("workspace-nav-architecture").click();
  await architecture.getByRole("button",{name:"Notebook",exact:true}).click();
  await lab.getByLabel("Notebook title").fill("Architecture handoff");
  await page.getByRole("button",{name:"Workspace back",exact:true}).click();
  await expect(architecture).toBeVisible();
  await page.getByRole("button",{name:"Workspace forward",exact:true}).click();
  await expect(lab.getByLabel("Notebook title")).toHaveValue("Architecture handoff");
});

test("Pauli X links the probability and Bloch plots and restores the selected sample",async({page})=>{
  await page.getByRole("toolbar",{name:"Kernel Lab tools"}).getByRole("button",{name:"Quantum"}).click();
  const panel=page.getByRole("region",{name:"Two-state quantum study"});
  await panel.getByRole("button",{name:"Pauli X"}).click();
  await panel.getByRole("button",{name:"Evolve state"}).click();
  const slider=panel.getByRole("slider",{name:"Time sample"});
  await slider.fill("64");
  await expect(panel.getByText(/^t = .*P\(1\) = 1$/)).toBeVisible();
  await expect(panel.getByRole("img",{name:/Projected Bloch/})).toBeVisible();
  const ready=page.waitForEvent("download");
  await panel.getByRole("button",{name:"Export quantum Project"}).click();
  const file=await (await ready).path();
  await panel.getByRole("button",{name:"Pauli Z"}).click();
  await expect(slider).toHaveCount(0);
  await panel.getByLabel("Replay quantum Project").setInputFiles(file!);
  await expect(slider).toHaveValue("64");
  await expect(panel.getByText(/^t = .*P\(1\) = 1$/)).toBeVisible();
});

test("Journey builder opens pins without execution and replays a linked child",async({page})=>{
  await page.getByTestId("workspace-nav-architecture").click();
  await page.getByTestId("architecture-workspace-panel").getByRole("button",{name:"Journey builder"}).click();
  const panel=page.getByRole("region",{name:"Scientific journey"});
  await panel.getByRole("button",{name:"Run journey"}).click();
  const ready=page.waitForEvent("download");
  await panel.getByRole("link",{name:"Export pinned Project"}).click();
  const file=await (await ready).path();
  await panel.getByRole("button",{name:"Torus example"}).click();
  await panel.getByLabel("Open pinned Project").setInputFiles(file!);
  await expect(panel.getByText(/^Pins opened/)).toBeVisible();
  await expect(panel.getByText("Job and provenance")).toHaveCount(0);
  await panel.getByRole("button",{name:"Replay journey"}).click();
  await expect(panel.getByText("Replay matched",{exact:true})).toBeVisible();
  await expect(panel.getByText(/^Parent sha256:/)).toBeVisible();
});

test("linked spectral studies follow a three-state transfer and clear stale results",async({page})=>{
  await page.getByRole("toolbar",{name:"Kernel Lab tools"}).getByRole("button",{name:"Spectral"}).click();
  const panel=page.getByRole("region",{name:"Spectral laboratory"});
  await panel.getByRole("button",{name:"Complex coupling"}).click();
  await panel.getByRole("button",{name:"Resolve spectrum"}).click();
  await panel.getByRole("button",{name:/^λ2/}).click();
  await expect(panel.getByText(/^Eigenvector 2/)).toBeVisible();
  await panel.getByLabel("Duration").fill(String(Math.PI/Math.SQRT2));
  await panel.getByRole("button",{name:"Evolve amplitudes"}).click();
  await panel.getByLabel("Linked time sample").press("End");
  await expect(panel.getByRole("button",{name:"P(2) = 1",exact:true})).toBeVisible();
  await expect(panel.getByLabel("Matrix time")).toHaveValue(String(Math.PI/Math.SQRT2));
  await panel.getByRole("button",{name:"Row 2, column 0"}).click();
  await expect(panel.getByText(/^A\[2, 0\]/)).toBeVisible();
  await panel.getByLabel("Hermitian matrix H").fill("[[0,1],[0,0]]");
  await expect(panel.getByRole("img",{name:"State probabilities against time"})).toHaveCount(0);
  await panel.getByRole("button",{name:"Resolve spectrum"}).click();
  await expect(panel.getByRole("alert")).toContainText("conjugate transpose");
});

test("Architecture compares an exact example and opens the same operation in Kernel Lab",async({page})=>{
  await page.getByTestId("workspace-nav-architecture").click();
  const panel=page.getByTestId("architecture-workspace-panel");
  await panel.getByRole("button",{name:"Engine diagnostics"}).click();
  const engines=panel.getByRole("region",{name:"Live mathematical engines"});
  await expect(engines.getByRole("region",{name:"Engine readiness"})).toContainText("Blocked");
  await engines.getByLabel("Demonstration").selectOption("2");
  await engines.getByRole("button",{name:"Compare available engines"}).click();
  await expect(engines.getByRole("table",{name:"Performance and accuracy"})).toContainText("Exact match");
  await engines.getByLabel("Filter operations").fill("determinant");
  await expect(engines.getByRole("table",{name:"Live provider capabilities"})).toContainText("Verified");
  await engines.getByRole("button",{name:"Open example in Kernel Lab"}).click();
  const lab=page.getByRole("region",{name:"Kernel Lab workspace"});
  await expect(lab.getByRole("textbox",{name:"Lab input",exact:true})).toHaveValue("1 2; 3 4");
  await lab.getByRole("button",{name:"Run calculation"}).click();
  await expect(lab.getByText("Completed",{exact:true})).toBeVisible();
  await page.getByTestId("workspace-nav-architecture").click();
  await engines.getByRole("button",{name:"Open Spectral in Kernel Lab"}).click();
  await expect(lab.getByRole("region",{name:"Spectral laboratory"})).toBeVisible();
});

test("Density distinguishes entanglement, mixing and unequal subsystems and accepts Spectral snapshots",async({page})=>{
  const toolbar=page.getByRole("toolbar",{name:"Kernel Lab tools"});
  await toolbar.getByRole("button",{name:"Density",exact:true}).click();
  const panel=page.getByRole("region",{name:"Density laboratory"});
  const witness=panel.getByRole("article",{name:"Entanglement witness"});
  await expect(witness.getByText("Entangled",{exact:true})).toBeVisible();
  await panel.getByRole("button",{name:"Joint state [0, 3]",exact:true}).click();
  await expect(panel.getByText("ρ[0, 3] = 0 + 0.5i",{exact:true})).toBeVisible();
  await panel.getByLabel("White noise").press("End");
  await expect(witness).toContainText("Consistent with separability");
  await panel.getByRole("button",{name:"Classical mixture"}).click();
  await expect(witness).toContainText("Consistent with separability");
  await panel.getByRole("button",{name:"Qubit × qutrit"}).click();
  await panel.getByLabel("Subsystem dimensions").selectOption("3");
  await panel.getByRole("button",{name:"Keep B"}).click();
  await expect(panel.getByRole("group",{name:"Subsystem B"}).getByRole("button")).toHaveCount(4);
  await panel.getByRole("button",{name:"Save to history"}).click();
  await expect(panel.getByRole("status")).toContainText("Saved to history");
  await panel.getByLabel("State input").fill("[1,1]");
  await expect(panel.getByRole("alert")).toContainText("unit norm");
  await expect(witness).toHaveCount(0);
  await toolbar.getByRole("button",{name:"Spectral",exact:true}).click();
  const spectral=page.getByRole("region",{name:"Spectral laboratory"});
  for(const name of ["Four-site ring","Resolve spectrum","Evolve amplitudes","Inspect snapshot in Density"])
    await spectral.getByRole("button",{name,exact:true}).click();
  await expect(panel).toContainText("Spectral at t = 0");
  await expect(witness).toBeVisible();
});

test("Quantum checks replay raw values, isolate a discrepancy and open both example inputs",async({page})=>{
  const arch=page.getByTestId("architecture-workspace-panel");
  await page.getByTestId("workspace-nav-architecture").click();
  await arch.getByRole("button",{name:"Quantum checks"}).click();
  const panel=arch.getByRole("region",{name:"Quantum reference checks"});
  await expect(panel.getByRole("status")).toContainText("Native only");
  const grid=Array.from({length:5},(_,i)=>i*Math.PI/8);
  const series={
    energies:[-1,-1,1,1],
    operators:grid.flatMap(t=>Array.from({length:16},(_,i)=>{
      const r=Math.floor(i/4),c=i%4;
      return [r===c?Math.cos(t):0,r+c===3?-Math.sin(t):0];
    }).flat()),
    amplitudes:grid.flatMap(t=>[Math.cos(t),0,0,0,0,0,0,-Math.sin(t)]),
    probabilities:grid.flatMap(t=>[Math.cos(t)**2,0,0,Math.sin(t)**2])
  };
  const upload=()=>panel.getByLabel("Load spectral.json").setInputFiles({
    name:"spectral.json",mimeType:"application/json",buffer:Buffer.from(JSON.stringify({
      schemaVersion:1,scope:"local-development",commit:"a".repeat(40),runId:"79a55a86-21e0-41ab-b063-c776692778ed",
      name:"spectral",result:{passes:true,wire:{version:1,digits:15,fixture:"XX/00",basis:["00","01","10","11"],grid,series}}
    }))
  });
  await upload();
  await expect(panel.getByRole("status")).toContainText("Agreement · 224 entries");
  series.amplitudes[23]*=-1;
  await upload();
  await expect(panel.getByRole("status")).toContainText("Discrepancy");
  await expect(panel.getByLabel("Reference entry")).toHaveValue("23");
  await panel.getByLabel("Mismatches only").check();
  await expect(panel.getByRole("table").getByRole("button")).toHaveCount(1);
  await panel.getByRole("button",{name:"Open Spectral example"}).click();
  await expect(page.getByLabel("Hermitian matrix H")).toHaveValue("[[0,0,0,1],[0,0,1,0],[0,1,0,0],[1,0,0,0]]");
  await page.getByTestId("workspace-nav-architecture").click();
  await panel.getByRole("button",{name:"D-22 · Density"}).click();
  await expect(panel.getByRole("status")).toContainText("Native only");
  await panel.getByRole("button",{name:"Open Density example"}).click();
  await expect(page.getByRole("region",{name:"Density laboratory"})).toContainText("Bell pair");
});

test("Surface commands retain analytic probes and explicitly open a new Surface",async({page},info)=>{
  await page.setViewportSize({width:1440,height:1100});
  const lab=page.getByRole("region",{name:"Kernel Lab workspace"});
  await lab.getByRole("toolbar",{name:"Kernel Lab tools"}).getByRole("button",{name:"Commands",exact:true}).click();
  const cell=lab.getByRole("region",{name:"Native command editor",exact:true});
  const button=(name:string)=>cell.getByRole("button",{name,exact:true});
  await button("ParametricPlot3D · Torus").click();
  await button("Run native command").click();
  const chart=cell.getByRole("region",{name:"Analytic Surface preview"});
  const gaussian=chart.locator("dl > div").filter({hasText:"Gaussian K"}).locator("dd");
  await expect(gaussian).toHaveText("-0.5");
  await chart.getByRole("slider",{name:"Surface parameter v"}).press("Home");
  await expect(gaussian).toHaveText("0.25");
  await chart.getByRole("combobox",{name:"Preview resolution"}).selectOption("13");
  await expect(chart.locator("polygon")).toHaveCount(144);
  await expect(gaussian).toHaveText("0.25");
  await button("Save surface probe").click();
  await expect(chart).toContainText("Saved to history");
  await button("Catenoid").click();
  await expect(chart).toHaveCount(0);
  await button("Run native command").click();
  await expect(gaussian).toHaveText("-1");
  await button("Atlas torus controls").click();
  await cell.getByRole("slider",{name:"Major radius"}).press("End");
  await expect(cell.getByRole("textbox",{name:"Native command",exact:true})).toHaveValue(/8\+1 Cos/);
  await cell.screenshot({path:info.outputPath("native-surface-commands.png")});
  await button("Open editable Surface copy").click();
  await expect(lab).toBeHidden();
  await expect(page.getByTestId("workspace-nav-surfaces")).toHaveAttribute("aria-pressed","true");
});

test("Graph commands inspect layers, vary a control and stage an explicit curve",async({page},info)=>{
  const lab=page.getByRole("region",{name:"Kernel Lab workspace"});
  await lab.getByRole("toolbar",{name:"Kernel Lab tools"}).getByRole("button",{name:"Commands",exact:true}).click();
  const cell=lab.getByRole("region",{name:"Native command editor",exact:true});
  const button=(name:string)=>cell.getByRole("button",{name,exact:true});
  const chart=cell.getByRole("region",{name:"Graph preview",exact:true});
  await button("ListPlot").click();
  await button("Run native command").click();
  await expect(chart.locator("circle")).toHaveCount(4);
  await expect(chart.locator("polyline")).toHaveCount(0);
  await button("Manipulate").click();
  await expect(chart).toHaveCount(0);
  await button("Run native command").click();
  await expect(chart.locator("polyline")).toHaveCount(2);
  await chart.getByRole("checkbox").first().uncheck();
  await chart.getByRole("combobox",{name:"Inspect layer"}).selectOption("1");
  await expect(chart.locator("polyline")).toHaveCount(1);
  await chart.getByRole("slider",{name:"Manipulate parameter"}).press("End");
  await chart.getByRole("slider",{name:"Curve probe"}).press("Home");
  await expect(chart.locator("code")).toContainText("4");
  await expect(chart.locator("output")).toContainText("Point (0, 1)");
  await button("Save graph probe").click();
  await chart.screenshot({path:info.outputPath("native-graph-commands.png")});
  await button("Review curve in Graph").click();
  await expect(lab).toBeHidden();
  await expect(page.getByTestId("workspace-nav-graphs")).toHaveAttribute("aria-pressed","true");
});

test("Graphics3D previews a variable sphere and opens an editable Geometry object",async({page})=>{
  await page.setViewportSize({width:1600,height:1050});
  const lab=page.getByRole("region",{name:"Kernel Lab workspace"});
  await lab.getByRole("toolbar",{name:"Kernel Lab tools"}).getByRole("button",{name:"Commands",exact:true}).click();
  const cell=lab.getByRole("region",{name:"Native command editor",exact:true});
  await cell.getByRole("button",{name:"Variable sphere",exact:true}).click();
  await cell.getByRole("button",{name:"Run native command",exact:true}).click();
  const preview=cell.getByRole("region",{name:"3D command preview"});
  await preview.getByRole("slider",{name:"Solid parameter"}).press("End");
  await expect(preview).toContainText("Volume 523.599");
  await preview.getByRole("button",{name:"Add to Geometry"}).click();
  await expect(page.getByTestId("workspace-nav-geometry")).toHaveAttribute("aria-pressed","true");
  const inspector=page.getByTestId("geometry-native-command");
  await inspector.locator("summary").click();
  const source=inspector.getByRole("textbox",{name:"Geometry command"});
  await expect(source).toHaveValue("Sphere[{0,0,0},5]");
  await source.fill("Sphere[{0,0,0},-2]");
  await inspector.getByRole("button",{name:"Apply to object"}).click();
  await expect(inspector.getByRole("alert")).toBeVisible();
  await source.fill("Sphere[{1,2,3},2]");
  await inspector.getByRole("button",{name:"Apply to object"}).click();
  await expect(inspector.getByRole("button",{name:"Apply to object"})).toBeDisabled();
  await expect(source).toHaveValue("Sphere[{1,2,3},2]");
});

test("Graphics3D transfers a composed snapshot into Mesh",async({page})=>{
  const lab=page.getByRole("region",{name:"Kernel Lab workspace"});
  await lab.getByRole("toolbar",{name:"Kernel Lab tools"}).getByRole("button",{name:"Commands",exact:true}).click();
  const cell=lab.getByRole("region",{name:"Native command editor",exact:true});
  await cell.getByRole("button",{name:"Rotate and translate",exact:true}).click();
  await cell.getByRole("button",{name:"Run native command",exact:true}).click();
  await expect(cell.getByRole("region",{name:"3D command preview"})).toContainText("2 objects");
  await cell.getByRole("button",{name:"Open Mesh snapshot"}).click();
  await expect(page.getByTestId("workspace-nav-mesh")).toHaveAttribute("aria-pressed","true");
});

test("Exact commands share the inspector and editable notebook",async({page})=>{
  const lab=page.getByRole("region",{name:"Kernel Lab workspace"});
  const toolbar=lab.getByRole("toolbar",{name:"Kernel Lab tools"});
  await toolbar.getByRole("button",{name:"Commands",exact:true}).click();
  const cell=lab.getByRole("region",{name:"Native command editor",exact:true});
  await cell.locator("summary").filter({hasText:"Command Explorer"}).click();
  await cell.getByRole("searchbox").fill("NotebookPut");
  await expect(cell.getByText(/Command editor front end · Title and Text string cells only/)).toBeVisible();
  const source=cell.getByRole("textbox",{name:"Native command",exact:true});
  await source.fill("D[x^4,x]");
  await cell.getByRole("button",{name:"Run native command"}).click();
  await cell.getByLabel("Derivative order").selectOption("2");
  await expect(source).toHaveValue("D[x^4,{x,2}]");
  await expect(cell.getByLabel("Command result")).toHaveText("12*x^2");
  await cell.getByLabel("Symbolic probe").press("End");
  await expect(cell.getByText(/Numerical value at x = 5/)).toContainText("300");
  await cell.getByLabel("Derivative order").selectOption("1");
  await cell.getByRole("button",{name:"Add command to notebook"}).click();
  await expect(lab.getByLabel("Formula 3",{exact:true})).toHaveValue("(x^4)");
  await expect(lab.getByText("Verified all cells",{exact:true})).toBeVisible();
  await lab.getByText("Insert Math3D command",{exact:true}).click();
  await lab.getByLabel("Polynomial command").fill("Integrate[x^2,x]");
  await lab.getByRole("button",{name:"Insert as editable cell"}).click();
  await expect(lab.getByLabel("Formula 4",{exact:true})).toHaveValue("(x^2)");
  await expect(lab.getByText("Verified all cells",{exact:true})).toBeVisible();
});

test("Plan preview locates held effects and never publishes a result",async({page})=>{
  const lab=page.getByRole("region",{name:"Kernel Lab workspace"});
  await lab.getByRole("toolbar",{name:"Kernel Lab tools"}).getByRole("button",{name:"Commands",exact:true}).click();
  const cell=lab.getByRole("region",{name:"Native command editor",exact:true});
  const source=cell.getByRole("textbox",{name:"Native command",exact:true});
  await source.fill("D[x^2,x];\nPlot[Run[1],{x,0,1}]");
  await cell.getByRole("button",{name:"Preview plan"}).click();
  const plan=cell.getByRole("region",{name:"Command plan"});
  await expect(plan).toContainText("LANG009");
  await plan.getByRole("button",{name:"Line 2, column 6"}).click();
  expect(await source.evaluate((el:HTMLTextAreaElement)=>el.value.slice(el.selectionStart,el.selectionEnd))).toBe("Run[1]");
  await expect(cell.getByLabel("Command result")).toHaveCount(0);
  await source.fill("D[x^2,x]");
  await expect(plan).toHaveCount(0);
  await cell.getByRole("button",{name:"Preview plan"}).click();
  await expect(plan).toContainText("local x");
  await expect(plan).toContainText("Plan ready");
});

test("Exact arithmetic and guarded simplification remain inspectable",async({page})=>{
  const lab=page.getByRole("region",{name:"Kernel Lab workspace"});
  await lab.getByRole("toolbar",{name:"Kernel Lab tools"}).getByRole("button",{name:"Commands",exact:true}).click();
  const cell=lab.getByRole("region",{name:"Native command editor",exact:true});
  const source=cell.getByRole("textbox",{name:"Native command",exact:true});
  const run=cell.getByRole("button",{name:"Run native command"});
  await source.fill("1/3+1/6");
  await run.click();
  await expect(cell.getByLabel("Command result")).toHaveText("1/2");
  await expect(cell.getByText(/Numerical approximation/)).toContainText("0.5");
  await source.fill("Simplify[Sqrt[x^2]]");
  await run.click();
  await expect(cell.getByLabel("Command result")).toHaveText("Abs[x]");
  await cell.getByRole("combobox",{name:"Assumption",exact:true}).selectOption("x>0");
  await expect(source).toHaveValue("Simplify[Sqrt[x^2],x>0]");
  await expect(cell.getByLabel("Command result")).toHaveText("x");
  await cell.getByLabel("Symbolic probe").press("Home");
  await expect(cell.getByText(/Numerical value at x/)).toContainText("Unavailable");
});

test("Notebook preserves the selected Factor operation",async({page})=>{
  const lab=page.getByRole("region",{name:"Kernel Lab workspace"});
  await lab.getByRole("toolbar",{name:"Kernel Lab tools"}).getByRole("button",{name:"Commands",exact:true}).click();
  const cell=lab.getByRole("region",{name:"Native command editor",exact:true});
  await cell.getByRole("textbox",{name:"Native command",exact:true}).fill("Factor[x^2-1]");
  await cell.getByRole("button",{name:"Run native command"}).click();
  await cell.getByRole("button",{name:"Add command to notebook"}).click();
  await expect(lab.getByLabel("Formula 3",{exact:true})).toHaveValue("((x^2)-1)");
  await expect(lab.getByRole("combobox",{name:"Operation",exact:true}).nth(2)).toHaveValue("factor");
  await expect(lab.getByText("Verified all cells",{exact:true})).toBeVisible();
});

test("MK-I70–73 plans, evaluates and replays private packages in the native worker",async({page})=>{
  const {cell,source,button}=await openSession(page);
  const result=cell.getByRole("region",{name:"Runtime evidence"});
  await cell.getByText("Native runtime · isolated session",{exact:true}).click();
  await button("Find signatures").click();
  await expect(result).toContainText("GCD");
  await source.fill("1/3+1/6");
  await button("Plan in isolation").click();
  await expect(result).toContainText("ready");
  await button("Evaluate in isolation").click();
  await expect(result).toContainText('"display": "1/2"');
  await cell.getByText("Local command packages",{exact:true}).click();
  await button("Activate packages").click();
  await cell.getByRole("slider",{name:"height"}).press("ArrowRight");
  await expect(result).toContainText('"display": "10"');
  await button("Replay last result").click();
  await expect(result).toContainText("curves@1.0.0");
  await source.fill("M3DTorusSweep[1,10,1,256]");
  await button("Unload packages").click();
  // Hold worker startup until cancellation, even on a fast cached machine.
  let release!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  const workerUrl = /languageRuntimeWorker[^/]*\.(js|ts)(\?.*)?$/;
  await page.route(workerUrl, async route => {
    await gate;
    await route.continue().catch(() => undefined);
  }, { times: 1 });
  try {
    const loading = page.waitForRequest(workerUrl, { timeout: 10000 });
    await button("Evaluate in isolation").click();
    await loading;
    await button("Cancel calculation").click();
  } finally {
    release();
  }
  await expect(cell.getByText("Cancelled",{exact:true})).toBeVisible();
  await expect(result).toHaveCount(0);
  await button("Evaluate in isolation").click();
  await expect(result).toContainText("256/256");
});

test("GC-06 reviews the second layer as an editable parametric snapshot and GC-24 replays the study",async({page})=>{
  const lab=page.getByRole("region",{name:"Kernel Lab workspace"});
  await lab.getByRole("toolbar",{name:"Kernel Lab tools"}).getByRole("button",{name:"Commands",exact:true}).click();
  const cell=lab.getByRole("region",{name:"Native command editor",exact:true});
  await cell.getByRole("textbox",{name:"Native command",exact:true}).fill(
    "Show[Plot[x^2,{x,0,1}],ParametricPlot[{Cos[q],Sin[q]},{q,0,2 Pi}]]");
  await cell.getByRole("button",{name:"Run native command"}).click();
  await cell.getByRole("combobox",{name:"Inspect layer"}).selectOption("1");
  await cell.getByRole("button",{name:"Review curve in Graph"}).click();
  await page.getByRole("button",{name:/Review Kernel Lab curve/}).click();
  const editor=page.getByRole("dialog",{name:"Create graph"});
  await expect(editor.getByLabel("Parametric x expression",{exact:true})).toHaveValue("cos(t)");
  await expect(editor.getByLabel("Parametric y expression",{exact:true})).toHaveValue("sin(t)");
  await expect(editor).toContainText("layer 2");
  await editor.getByLabel("Parametric name",{exact:true}).fill("Lab circle");
  await editor.getByRole("button",{name:"Preview",exact:true}).click();
  await editor.getByRole("button",{name:"Create graph",exact:true}).click();
  await expect(page.getByRole("button",{name:"Select Lab circle",exact:true})).toBeVisible();
  await page.getByRole("button",{name:"Select Lab circle",exact:true}).click();
  const study = page.locator("summary:visible").filter({hasText:/^Linked trace study$/}).locator("..");
  await study.getByText("Linked trace study",{exact:true}).click();
  const action=(name:string)=>study.getByRole("button",{name,exact:true}).click();
  await action("Preview capture");
  await expect(study.getByText(/Sampled length 6\.283/)).toBeVisible();
  await action("Keep study");
  await action("Preview freeze");
  await action("Keep study");
  const download=page.waitForEvent("download");
  await action("Save history");
  const path=await (await download).path();
  await action("Undo study");
  await expect(study.getByText(/capture · linked/)).toBeVisible();
  await study.getByLabel("Reopen study").setInputFiles(path!);
  await expect(study.getByText(/freeze · frozen/)).toBeVisible();
});

async function openSession(page:import("@playwright/test").Page){
  const lab=page.getByRole("region",{name:"Kernel Lab workspace"});
  await lab.getByRole("toolbar",{name:"Kernel Lab tools"}).getByRole("button",{name:"Commands",exact:true}).click();
  const cell=lab.getByRole("region",{name:"Native command editor",exact:true});
  const source=cell.getByRole("textbox",{name:"Native command",exact:true});
  const button=(name:string)=>cell.getByRole("button",{name,exact:true});
  const run=()=>button("Run native command").click();
  return {cell,source,button,run};
}

test("MK-L56 gallery and inspector share a torus, restore an exported history and reject invalid edits",async({page})=>{
  await page.setViewportSize({width:1440,height:1100});
  const {cell,source,button}=await openSession(page);
  await cell.getByText("Command gallery",{exact:true}).press("Enter");
  await button("Edit gallery snapshot").click();
  await expect(source).toHaveValue(/3\+1 Cos/);
  await button("Open gallery surface").click();
  const panel=page.getByRole("region",{name:"Surface commands",exact:true});
  const action=(name:string)=>panel.getByRole("button",{name,exact:true}).click();
  const draft=panel.getByLabel("Surface command draft");
  const show=async(R:number)=>{
    await action("Show surface command");
    await expect(draft).toHaveValue(new RegExp(R+"\\+1 Cos"));
  };
  await show(3);
  const original=await draft.inputValue();
  const atlas=page.getByTestId("native-surface-atlas");
  await atlas.locator("summary").click();
  const major=atlas.getByLabel("Atlas parameter R",{exact:true});
  await major.fill("4");
  await atlas.getByRole("button",{name:"Apply parameters to current Surface"}).click();
  await show(4);
  await action("Compare committed chart with command");
  await expect(panel.getByText("Four landmarks · matched")).toBeVisible();
  await draft.fill(original.replaceAll("3+","1+"));
  await action("Preview radius edit");
  await expect(panel.getByRole("status")).toContainText("Ring torus");
  await expect(panel.getByText("Apply to this surface")).toHaveCount(0);
  await draft.fill(original);
  await action("Preview radius edit");
  await action("Apply to this surface");
  await show(3);
  await action("Undo surface edit");
  await show(4);
  const ready=page.waitForEvent("download");
  await action("Export history");
  const path=await (await ready).path();
  await page.reload();
  await page.getByTestId("workspace-nav-kernel-lab").click();
  const fresh=await openSession(page);
  await fresh.cell.getByText("Command gallery",{exact:true}).click();
  await fresh.button("Open gallery surface").click();
  await show(3);
  await panel.getByLabel("Review surface file").setInputFiles(path);
  await action("Open verified history");
  await show(4);
  await action("Redo surface edit");
  await show(3);
  await atlas.locator("summary").click();
  await expect(major).toHaveValue("3");
});

test("MK-I77 gallery snapshots are keyboard accessible at phone width without executing",async({page})=>{
  const {cell,source}=await openSession(page);
  await page.setViewportSize({width:390,height:850});
  await cell.getByText("Command gallery",{exact:true}).press("Enter");
  const selector=cell.getByLabel("Gallery example");
  await selector.selectOption({label:"Graph · samples"});
  await expect(cell.getByText(/Points only\. No analytic/)).toBeVisible();
  await cell.getByRole("button",{name:"Edit gallery snapshot"}).press("Enter");
  await expect(source).toHaveValue(/^ListPlot/);
  await expect(cell.getByRole("button",{name:"Open gallery surface"})).toHaveCount(0);
  await expect(cell.getByRole("alert")).toHaveCount(0);
});

test("Session definitions survive edits and reject a partial reassignment",async({page})=>{
  const {cell,source,button,run}=await openSession(page);
  await button("Evaluate derivative at 2").click();
  await run();
  await expect(cell.getByLabel("Command result")).toHaveText("9");
  const defs=cell.getByRole("region",{name:"Session definitions"});
  await expect(defs).toContainText("w = 9");
  await source.fill("a=1/3;");
  await run();
  await expect(cell.getByLabel("Command result")).toHaveCount(0);
  await source.fill("a=4;\nD[x,y]");
  await run();
  await expect(cell.getByRole("alert")).toContainText("2:5");
  await source.fill("a+1/6");
  await run();
  await expect(cell.getByLabel("Command result")).toHaveText("1/2");
  await button("Clear definitions").click();
  await expect(defs).toHaveCount(0);
});

test("Session Plot keeps gaps and opens an editable derivative in Graph",async({page})=>{
  const {cell,source,button,run}=await openSession(page);
  await source.fill("Plot[1/x,{x,-1,1},PlotRange->{-4,4}]");
  await run();
  const chart=cell.getByRole("region",{name:"Graph preview"});
  await expect(chart).toContainText("1 missing");
  await expect(chart.locator("polyline")).toHaveCount(2);
  await button("Plot derivative").click();
  await run();
  await expect(chart).toContainText("121 samples");
  await expect(chart.getByLabel("Curve values")).toContainText("Point (0, -3)");
  await expect(chart.locator("code")).toContainText("x^2");
  await button("Review curve in Graph").click();
  await expect(page.getByTestId("workspace-nav-graphs")).toHaveAttribute("aria-pressed","true");
  await page.getByRole("button",{name:/Review Kernel Lab function/}).click();
  const form=page.getByRole("form",{name:"New function",exact:true});
  await expect(form.getByLabel("Function expression",{exact:true})).toHaveValue("((3*(x^2))-3)");
  await expect(form.getByLabel("Domain minimum")).toHaveValue("-3");
  await expect(form.getByLabel("Domain maximum")).toHaveValue("3");
  await form.getByLabel("Function expression",{exact:true}).fill("x^2+1");
  await expect(form.getByLabel("Function expression",{exact:true})).toHaveValue("x^2+1");
});

test("Geometry commands preview, discard and update a box by stable ID",async({page})=>{
  const {cell,source,button,run}=await openSession(page);
  const review=cell.getByRole("region",{name:"Geometry changes"});
  await button("Create box1").click();
  await button("Preview plan").click();
  await expect(cell.getByRole("region",{name:"Command plan"})).toContainText("Plan ready");
  await run();
  await expect(review.getByRole("listitem")).toHaveCount(5);
  await button("Discard preview").click();
  await expect(review).toHaveCount(0);
  await run();
  await button("Apply to Geometry").click();
  const geometry=page.getByTestId("workspace-nav-geometry");
  await expect(geometry).toHaveAttribute("aria-pressed","true");
  await page.getByTestId("workspace-nav-kernel-lab").click();
  await button("Create box1").click();
  await run();
  await expect(cell.getByRole("alert")).toContainText("already exists");
  await button("Update box1 and plot").click();
  await run();
  await expect(review).toContainText("w = 9");
  await expect(cell.getByRole("region",{name:"Graph preview"})).toBeVisible();
  await button("Apply to Geometry").click();
  await expect(geometry).toHaveAttribute("aria-pressed","true");
  await page.getByTestId("workspace-nav-kernel-lab").click();
  await source.fill('M3DSelect["box1"]');
  await run();
  await review.locator("summary").click();
  await expect(review.locator("pre")).toContainText("add box as box1 width=9");
});

test("Shared command bar and notebook retain immutable results across edits",async({page})=>{
  const {source,cell,run}=await openSession(page);
  await source.fill("w=9;w");
  await run();
  const hash=await cell.locator("p[role=status] code").innerText();
  // Same typed output as the CLI fixture. Independent of editor provenance.
  expect(hash).toEqual("sha256:139ff33f8ff46fd0c51df9f01df06dcae13a0e7bb77c3d2cd0c2236b897f337e");
  await page.getByTestId("open-command-bar").click();
  const dialog=page.getByRole("dialog",{name:"Math3D command bar"});
  const area=dialog.getByRole("textbox",{name:"Command bar"});
  await expect(area).toBeFocused();
  await page.setViewportSize({width:390,height:780});
  await page.emulateMedia({colorScheme:"dark"});
  await area.fill("plot");
  await expect(dialog).toContainText("Case sensitive");
  expect(await dialog.evaluate(el=>el.scrollWidth<=el.clientWidth)).toBe(true);
  await page.emulateMedia({colorScheme:"light"});
  await area.fill("a=1;\nD[x,y]");
  await area.press("Control+Enter");
  await expect(dialog.getByRole("alert")).toContainText("2:5");
  await area.fill("w=9;w");
  await area.press("Control+Enter");
  await expect(dialog.getByLabel("Command result")).toHaveText("9");
  await expect(dialog.locator("p[role=status] code")).toHaveText(hash);
  await area.press("Escape");
  await expect(dialog).toHaveCount(0);
  await page.setViewportSize({width:1400,height:900});
  await page.getByRole("toolbar",{name:"Kernel Lab tools"}).getByRole("button",{name:"Notebook",exact:true}).click();
  await page.getByText("Session command cells",{exact:true}).click();
  const draft=page.getByRole("textbox",{name:"Notebook command 1"});
  await draft.fill("w");
  await draft.press("Control+Enter");
  const notebook=page.getByRole("region",{name:"Notebook command 1 editor"});
  await expect(notebook.getByLabel("Command result")).toHaveText("9");
  await expect(notebook.locator("p[role=status] code")).toHaveText(hash);
  await draft.fill("w+1");
  await expect(notebook).toContainText("Stale result");
  await draft.press("Control+Enter");
  await expect(notebook.getByLabel("Command result")).toHaveText("10");
  await expect(notebook).toContainText("Command history · 4");
});

test("Grouped command undo redo and cold reopen preserve width nine",async({page})=>{
  const {source,cell,button,run}=await openSession(page);
  const lab=page.getByTestId("workspace-nav-kernel-lab");
  await button("Derivative → box → plot").click();
  await run();
  await expect(cell.getByRole("region",{name:"Geometry changes"})).toContainText("w = 9");
  await source.press("Control+Shift+Enter");
  await expect(lab).toHaveAttribute("aria-pressed","false");
  await lab.click();
  await button("Undo command program").click();
  await source.fill('M3DSelect["box1"]');
  await run();
  await expect(cell.getByRole("alert")).toBeVisible();
  await button("Redo command program").click();
  await run();
  const review=cell.getByRole("region",{name:"Geometry changes"});
  await review.locator("summary").click();
  await expect(review.locator("pre")).toContainText("add box as box1 width=9");
  await source.fill("Incomplete[");
  await cell.getByText("Local command project",{exact:true}).click();
  await button("Save command project").click();
  await expect(cell.getByText("Command project saved.")).toBeVisible();
  await page.reload();
  await lab.click();
  await openSession(page);
  await cell.getByText("Local command project",{exact:true}).click();
  await button("Review saved project").click();
  const saved=cell.getByRole("region",{name:"Saved command project"});
  await expect(saved).toContainText("box1 · width 9");
  await expect(saved).toContainText("Selection · box1 · 1 receipts");
  await button("Restore saved project").click();
  await lab.click();
  await expect(source).toHaveValue("Incomplete[");
  await expect(cell.getByRole("alert")).toHaveCount(0);
  await expect(cell.getByRole("region",{name:"Session definitions"})).toHaveCount(0);
  await expect(cell).toContainText("Command history · 1");
});

test("Geometry inspector copies and previews an edit without committing on copy",async({page})=>{
  await page.setViewportSize({width:1600,height:1050});
  const {source,cell,run}=await openSession(page);
  await source.fill("Cuboid[{0,0,0},{2,3,4}]");
  await run();
  await cell.getByRole("button",{name:"Add to Geometry"}).click();
  await page.getByRole("button",{name:"Copy as commands",exact:true}).click();
  const bar=page.getByRole("dialog",{name:"Math3D command bar"});
  const area=bar.getByRole("textbox",{name:"Command bar"});
  await expect(area).toHaveValue(/M3DSceneAdd.*"Width"->2/);
  await expect(bar).toContainText("Command history · 1");
  await area.press("Escape");
  await page.getByRole("button",{name:"Edit as commands",exact:true}).click();
  await area.fill((await area.inputValue()).replace('"Width"->2','"Width"->9'));
  await area.press("Control+Enter");
  await expect(bar.getByRole("region",{name:"Geometry changes"})).toContainText("width 2 → 9");
  await area.press("Control+Shift+Enter");
  await expect(bar).toHaveCount(0);
  await page.getByRole("button",{name:"Edit as commands",exact:true}).click();
  await expect(area).toHaveValue(/"Width"->9/);
  await expect(bar).toContainText("Command history · 2");
});

test("Keyboard apply rejects an older Lab preview after a command bar edit",async({page})=>{
  const {source,cell,run,button}=await openSession(page);
  const lab=page.getByTestId("workspace-nav-kernel-lab");
  await button("Create box1").click();
  await run();
  await button("Apply to Geometry").click();
  await lab.click();
  await source.fill('M3DSceneSet["box1","Width"->9]');
  await run();
  await expect(cell.getByRole("region",{name:"Geometry changes"})).toContainText("width 4 → 9");
  await page.getByTestId("open-command-bar").click();
  const bar=page.getByRole("dialog",{name:"Math3D command bar"});
  const area=bar.getByRole("textbox",{name:"Command bar"});
  await area.fill('M3DSceneSet["box1","Width"->3]');
  await area.press("Control+Enter");
  await area.press("Control+Shift+Enter");
  await expect(bar).toHaveCount(0);
  await lab.click();
  await source.press("Control+Shift+Enter");
  await expect(cell.getByRole("alert")).toContainText("LANG008");
  await expect(cell).toContainText("Command history · 2");
  await run();
  await expect(cell.getByRole("region",{name:"Geometry changes"})).toContainText("width 3 → 9");
});

test("GC-10 rotates a helix and opens three editable coordinates",async({page})=>{
  const lab=page.getByRole("region",{name:"Kernel Lab workspace"});
  await lab.getByRole("toolbar",{name:"Kernel Lab tools"}).getByRole("button",{name:"Commands",exact:true}).click();
  await lab.getByRole("button",{name:"3D helix",exact:true}).click();
  await lab.getByRole("button",{name:"Run native command"}).click();
  const view=lab.getByRole("region",{name:"Space curve"});
  await expect(view).toContainText("1.5708");
  await view.getByText("Speed, distance and Frenet frame").click();
  await expect(view).toContainText("Curvature 0.500000 · Torsion 0.500000");
  await expect(view).toContainText("Distance from start ≈ 2.22144");
  const path=view.locator("path");
  const before=await path.getAttribute("d");
  await view.getByRole("slider",{name:"Rotate"}).press("ArrowRight");
  await expect(path).not.toHaveAttribute("d",before!);
  await view.getByRole("button",{name:"Open in Curves"}).click();
  const pitch=page.getByLabel("Curve z expression",{exact:true});
  await expect(pitch).toHaveValue("t");
  await pitch.fill("2*t");
  await expect(pitch).toHaveValue("2*t");
});

for(const [head,kind,label] of [["PolarPlot","polar","Polar"],["ContourPlot","contour","Implicit"]]){
  test("GC-11 creates an editable "+kind+" graph",async({page})=>{
    const lab=page.getByRole("region",{name:"Kernel Lab workspace"});
    await lab.getByRole("toolbar",{name:"Kernel Lab tools"}).getByRole("button",{name:"Commands",exact:true}).click();
    await lab.getByRole("button",{name:head,exact:true}).first().click();
    await lab.getByRole("button",{name:"Run native command"}).click();
    await lab.getByRole("button",{name:"Review in Graph",exact:true}).click();
    await page.getByRole("button",{name:new RegExp("Review Kernel Lab "+kind)}).click();
    const editor=page.getByRole("dialog",{name:"Create graph"});
    await editor.getByLabel(label+" name",{exact:true}).fill("Lab "+kind);
    await editor.getByRole("button",{name:"Preview",exact:true}).click();
    await editor.getByRole("button",{name:"Create graph",exact:true}).click();
    await expect(page.getByRole("button",{name:"Select Lab "+kind,exact:true})).toBeVisible();
    if(kind==="contour"){
      await page.getByRole("button",{name:"Select Lab contour",exact:true}).click();
      const local=page.locator("summary:visible").filter({hasText:"Local curve geometry"}).locator("..");
      await local.locator("summary").click();
      await expect(local).toContainText("Off curve");
      await local.getByLabel("Point x",{exact:true}).fill("1");
      await expect(local).toContainText("Osculating center (0, 0)");
      const file=page.waitForEvent("download");
      await local.getByText("Save point evidence").click();
      const path=await (await file).path();
      await local.getByLabel("Point x",{exact:true}).fill("0");
      await local.getByLabel("Replay point evidence").setInputFiles(path!);
      await expect(local).toContainText("Point verified");
      await expect(local.getByLabel("Point x",{exact:true})).toHaveValue("1");
      const line=local.getByRole("region",{name:"Line intersections"});
      await line.getByText("Find intersections").click();
      await expect(line).toContainText("2 distinct intersections");
      await line.getByText("Sign intervals and lengths").click();
      await expect(line).toContainText("F < 0 · length ≈ 2");
      await expect(line.getByRole("img",{name:"Polynomial signs along the line"})).toBeVisible();
      const signDownload=page.waitForEvent("download");
      await line.getByText("Save sign evidence").click();
      const signs=await (await signDownload).path();
      await line.getByLabel("Verify sign evidence").setInputFiles(signs!);
      await expect(line).toContainText("Sign intervals verified for this line.");
      await line.getByLabel("Direction x").fill("0");
      await line.getByLabel("Direction y").fill("1");
      await line.getByText("Find intersections").click();
      await expect(line).toContainText("Order 2 · same sign");
      await line.getByText("Sign intervals and lengths").click();
      await expect(line).toContainText("F < 0 · length ≈ 0");
      await line.getByLabel("Verify sign evidence").setInputFiles(signs!);
      await expect(line).toContainText("Sign evidence differs");
      const evidence=page.waitForEvent("download");
      await line.getByText("Save line evidence").click();
      const saved=await (await evidence).path();
      await line.getByLabel("Direction x").fill("1");
      await expect(line.getByRole("img")).toHaveCount(0);
      await line.getByLabel("Replay line evidence").setInputFiles(saved!);
      await expect(line).toContainText("Line section verified");
      const area=page.locator("summary:visible").filter({hasText:"Implicit region area"}).locator("..");
      await area.locator("summary").click();
      await area.getByRole("button",{name:"Bound region area"}).click();
      const bounds=area.getByRole("region",{name:"Area bounds"});
      await expect(bounds.getByRole("img",{name:"Polynomial sign cells"})).toBeVisible();
      await expect(bounds).toContainText("Centroid (0, 0)");
      await bounds.getByRole("button",{name:"Extrude region"}).click();
      await expect(bounds).toContainText("Analytical volume 6.283185");
      await expect(bounds.getByText("Open extrusion in Mesh")).toBeVisible();
      const areaDownload=page.waitForEvent("download");
      await bounds.getByText("Save area evidence").click();
      const areaPath=await (await areaDownload).path();
      const summary=JSON.parse(await (await import("node:fs/promises")).readFile(areaPath!,"utf8"));
      expect(summary.negative.min).toBeLessThan(Math.PI);
      expect(summary.negative.max).toBeGreaterThan(Math.PI);
      await bounds.getByLabel("Verify area evidence").setInputFiles(areaPath!);
      await expect(bounds).toContainText("Area bounds verified for this window.");
      await area.getByLabel("Subdivision depth").selectOption("7");
      await expect(bounds).toHaveCount(0);
      await area.getByRole("button",{name:"Bound region area"}).click();
      await bounds.getByLabel("Verify area evidence").setInputFiles(areaPath!);
      await expect(bounds).toContainText("Area evidence differs");
      await area.getByLabel("Minimum x").fill("3");
      await area.getByRole("button",{name:"Bound region area"}).click();
      await expect(area.getByRole("alert")).toContainText("increasing integer bounds");
    }
  });
}

test("GC-12 distinguishes exact length from traversal estimates",async({page})=>{
  const lab=page.getByRole("region",{name:"Kernel Lab workspace"});
  await lab.getByRole("toolbar",{name:"Kernel Lab tools"}).getByRole("button",{name:"Commands",exact:true}).click();
  const cell=lab.getByRole("region",{name:"Native command editor",exact:true});
  for(const [command,text] of [["ArcLength","2 Pi"],["M3DTraversalLength","estimated tolerance"],["FrenetSerretSystem","{{1/2, 1/2}"]]){
    await cell.getByRole("button",{name:command,exact:true}).first().click();
    await cell.getByRole("button",{name:"Run native command"}).click();
    await expect(cell.getByLabel("Command result")).toContainText(text);
  }
});

test("GC-54 saves a Graph region, opens its mesh and reconstructs it after a cold reload",async({page})=>{
  async function openStudy(){
    await page.getByTestId("workspace-nav-graphs").click();
    const menu=page.locator(".graph2d-toolbar-menu:visible");
    await menu.locator("summary").first().click();
    await menu.getByRole("button",{name:"Region study",exact:true}).click();
    return page.getByRole("dialog",{name:"Implicit region study"});
  }
  const dialog=await openStudy();
  await dialog.getByLabel("Polynomial F(x,y)").fill("4*(x-1)^2+y^2-1");
  await dialog.getByText("Measure region",{exact:true}).click();
  await expect(dialog).toContainText("Centroid (1, 0)");
  await dialog.getByLabel("Boundary edge").press("ArrowRight");
  await dialog.getByLabel("Extrusion height").fill("3");
  await dialog.getByText("Extrude region",{exact:true}).click();
  await expect(dialog).toContainText("Analytical volume 4.712389");
  const download=page.waitForEvent("download");
  await dialog.getByText("Save region study").click();
  const path=await (await download).path();
  const before=await dialog.getByRole("region",{name:"Region measurements"}).innerText();
  await dialog.getByText("Open extrusion in Mesh").click();
  await expect(page.getByTestId("workspace-nav-mesh")).toHaveAttribute("aria-pressed","true");
  await page.reload();
  await page.getByTestId("workspace-nav-kernel-lab").click();
  const reopened=await openStudy();
  await reopened.getByLabel("Open region study").setInputFiles(path!);
  await expect(reopened).toContainText("Verified study and rebuilt extrusion");
  expect(await reopened.getByRole("region",{name:"Region measurements"}).innerText()).toBe(before);
  await expect(reopened.getByLabel("Boundary edge")).toHaveValue("1");
  await expect(reopened.getByLabel("Extrusion height")).toHaveValue("3");
  await reopened.getByText("Open extrusion in Mesh").click();
  await expect(page.getByTestId("workspace-nav-mesh")).toHaveAttribute("aria-pressed","true");
});

test("GC-60 inspect a Boolean hole and replay the extrusion in Mesh",async({page})=>{
  await page.getByTestId("workspace-nav-graphs").click()
  const menu=page.locator(".graph2d-toolbar-menu:visible")
  await menu.locator("summary").first().click()
  await menu.getByRole("button",{name:"Region study",exact:true}).click()
  const dialog=page.getByRole("dialog",{name:"Implicit region study"})
  await dialog.getByText("Measure region",{exact:true}).click()
  await dialog.getByLabel("Set operation").selectOption("difference")
  await expect(dialog).toContainText("components 1 · holes 1 · χ 0")
  await dialog.getByLabel("Boundary loop").selectOption("1")
  await expect(dialog).toContainText("Signed area -")
  await dialog.getByText("Extrude region",{exact:true}).click()
  const save=page.waitForEvent("download")
  await dialog.getByText("Save region study").click()
  const path=await (await save).path()
  await dialog.getByLabel("Polynomial G(x,y)").fill("x")
  await expect(dialog.getByText("Open extrusion in Mesh")).toHaveCount(0)
  await dialog.getByLabel("Open region study").setInputFiles(path!)
  await expect(dialog.getByLabel("Boundary loop")).toHaveValue("1")
  await dialog.getByText("Open extrusion in Mesh").click()
  await expect(page.getByTestId("workspace-nav-mesh")).toHaveAttribute("aria-pressed","true")
})

test("GC-66 verify Green identities for a hole and clear stale evidence",async({page})=>{
  await page.getByTestId("workspace-nav-graphs").click()
  const menu=page.locator(".graph2d-toolbar-menu:visible")
  await menu.locator("summary").first().click()
  await menu.getByRole("button",{name:"Region study",exact:true}).click()
  const d=page.getByRole("dialog",{name:"Implicit region study"})
  await d.getByText("Measure region",{exact:true}).click()
  await d.getByLabel("Set operation").selectOption("difference")
  await d.getByText("Green’s theorem and density").click()
  await d.getByText("Integrate field").click()
  const evidence=d.getByLabel("Green comparison")
  await expect(evidence).toContainText("hole · circulation -")
  await d.getByLabel("Field P",{exact:true}).fill("x")
  await expect(evidence).toHaveCount(0)
  await d.getByText("Verify field recipe").click()
  await expect(evidence).toContainText("hole · circulation -")
  await expect(d.getByLabel("Field P",{exact:true})).toHaveValue("-y")
})
