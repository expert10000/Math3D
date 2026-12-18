import {expect,test} from "@playwright/test";
test("MK-ARCH-01–04 reachable from Kernel, keyboard drill-down, browser reload and close",async({page})=>{
  await page.goto("/");
  await page.getByTestId("kernel-workspace-toggle").click();
  await page.getByTestId("kernel-open-architecture").click();
  const panel=page.getByTestId("architecture-explorer-panel");
  await expect(panel).toBeVisible();
  const native=panel.getByTestId("architecture-node-native");
  await native.focus(); await page.keyboard.press("Enter");
  await expect(native).toHaveAttribute("aria-pressed","true");
  await panel.getByTestId("architecture-domain-surface").click();
  await panel.getByTestId("architecture-family-intrinsic-differential-operators").click();
  await panel.getByTestId("architecture-capability-native.surface.laplace-beltrami").click();
  await expect(panel.getByTestId("architecture-selected-capability")).toContainText("prepareMathematicalIntrinsicField");
  await expect(panel.getByTestId("architecture-selected-capability")).toContainText("Not run in this view");
  await expect(page).toHaveURL(/m3dArchCapability=native.surface.laplace-beltrami/);
  await page.reload();
  await expect(panel.getByTestId("architecture-selected-capability")).toContainText("Laplace–Beltrami operator");
  await panel.getByRole("button",{name:"Up",exact:true}).click();
  await expect(panel.getByTestId("architecture-capability-native.surface.laplace-beltrami")).toBeVisible();
  await panel.getByRole("button",{name:"Back",exact:true}).click();
  await expect(panel.getByTestId("architecture-selected-capability")).toBeVisible();
  await panel.getByRole("button",{name:"Close architecture"}).click();
  await expect(panel).toHaveCount(0);
  await expect(page).not.toHaveURL(/m3dArchitecture/);
});
test("capabilities entry, search and narrow layout",async({page})=>{
  await page.goto("/");
  await page.getByTestId("scientific-capabilities-toggle").click();
  await page.getByTestId("capabilities-open-architecture").click();
  const panel=page.getByTestId("architecture-explorer-panel");
  await panel.getByPlaceholder("Search capabilities or IDs").fill("laplace");
  await expect(panel.getByTestId("architecture-capability-native.surface.laplace-beltrami")).toBeVisible();
  await page.setViewportSize({width:390,height:844});
  await expect(panel.getByTestId("architecture-list-native")).toBeVisible();
  await expect(panel.getByTestId("architecture-svg")).not.toBeVisible();
  await panel.getByTestId("architecture-capability-native.surface.laplace-beltrami").click();
  await expect(panel.getByTestId("architecture-selected-capability")).toContainText("native.surface.laplace-beltrami");
});

test("implementation, dependency graph and backend matrix expose reviewed metadata without automatic discovery",async({page})=>{
  await page.goto("/?m3dArchitecture=mathematical-kernel&m3dArchDomain=surface&m3dArchFamily=intrinsic-differential-operators&m3dArchCapability=native.surface.laplace-beltrami");
  const panel=page.getByTestId("architecture-explorer-panel");
  await panel.getByRole("button",{name:"Implementation",exact:true}).click();
  await expect(panel.getByTestId("architecture-implementation-explorer")).toContainText("prepareMathematicalIntrinsicField");
  await panel.getByRole("button",{name:"Dependencies",exact:true}).click();
  await expect(panel.getByTestId("architecture-dependency-explorer")).toContainText("Fundamental forms and metric");
  await panel.getByRole("button",{name:"Backend matrix",exact:true}).click();
  await expect(panel.getByTestId("architecture-matrix-receipt")).toContainText("No discovery receipt");
  await panel.getByPlaceholder("Search capabilities or IDs").fill("Laplace–Beltrami");
  await expect(panel.getByTestId("architecture-matrix-native.surface.laplace-beltrami")).toContainText("Local source");
  await expect(panel.getByTestId("architecture-matrix-native.surface.laplace-beltrami")).toContainText("Not observed");
  await panel.getByTestId("architecture-matrix-native.surface.laplace-beltrami").getByRole("button").click();
  await expect(panel.getByTestId("architecture-selected-capability")).toContainText("Laplace–Beltrami operator");
});

test("MK-ARCH-08–10 explicit native example, independent verification and retained evidence",async({page})=>{
  await page.goto("/?m3dArchitecture=mathematical-kernel");
  const panel=page.getByTestId("architecture-explorer-panel");
  await panel.getByPlaceholder("Search capabilities or IDs").fill("graph2d.roots");
  await panel.getByTestId("architecture-capability-graph2d.roots").click();
  await panel.getByRole("button",{name:"Execution",exact:true}).click();
  await expect(panel).toContainText("No matching observed jobs");
  await panel.getByRole("button",{name:"Examples",exact:true}).click();
  await expect(panel.getByRole("button",{name:"Save result and evidence"})).toHaveCount(0);
  await panel.getByRole("button",{name:"Run example",exact:true}).click();
  await expect(panel).toContainText("pass · max absolute error 0",{timeout:20000});
  await panel.getByRole("button",{name:"Save result and evidence"}).click();
  await expect(panel).toContainText("Standalone workflow, experiment, result and comparison retained");
  await page.reload();
  await panel.getByRole("button",{name:"Evidence",exact:true}).click();
  await expect(panel).toContainText("observed pass");
});

test("MK-ARCH-11 Atlas launch preserves parameters, native offline sampling and Workbook handoff",async({page,context})=>{
  await page.goto("/?atlasVersion=1&atlasSurface=torus&atlasP_R=2.4&atlasP_r=0.6&atlasU=1&atlasV=2&atlasMetric=H");
  const launch=page.getByTestId("native-atlas-launch-dialog");
  await expect(launch).toBeVisible();
  await launch.getByRole("button",{name:"Inspect curvature capability",exact:true}).click();
  await expect(launch).toHaveCount(0);
  const panel=page.getByTestId("architecture-explorer-panel");
  await expect(panel.getByTestId("architecture-theory")).toBeVisible();
  await expect(panel.getByLabel("Atlas parameter R",{exact:true})).toHaveValue("2.4");
  await expect(panel.getByLabel("Atlas parameter r",{exact:true})).toHaveValue("0.6");
  await expect(panel.getByLabel("Atlas probe u",{exact:true})).toHaveValue("1");
  await expect(panel.getByLabel("Atlas probe v",{exact:true})).toHaveValue("2");
  await panel.getByLabel("Grid").selectOption("9",{timeout:10000});
  await context.setOffline(true);
  try{
    await panel.getByRole("button",{name:"Compute native maps",exact:true}).click();
    await expect(panel.getByTestId("native-surface-atlas-result")).toContainText("Consistent within tolerance");
  }finally{await context.setOffline(false);}
  await panel.getByRole("button",{name:"Create curvature evidence Workbook",exact:true}).click();
  await expect(panel).toHaveCount(0);
  await expect.poll(()=>page.evaluate(()=>{
    const books=JSON.parse(localStorage.getItem("math3d.workbooks.v1")??"[]");
    const book=books.find((b:{title:string})=>b.title==="Atlas torus — curvature evidence");
    const block=book?.stages.flatMap((s:{blocks:unknown[]})=>s.blocks).find((b:{title:string})=>b.title==="Math3D architecture evidence v1");
    return block?JSON.parse(block.text).receipt.payload.reference:null;
  })).toMatchObject({surfaceId:"torus",parameters:{R:2.4,r:0.6},point:[1,2],metric:"H"});
  await page.reload();
  await expect.poll(()=>page.evaluate(()=>JSON.parse(localStorage.getItem("math3d.workbooks.v1")??"[]").some((b:{title:string})=>b.title==="Atlas torus — curvature evidence"))).toBe(true);
});

test("MK-ARCH-12 responsive Theory navigation and native-only fallback",async({page})=>{
  await page.goto("/?m3dArchitecture=mathematical-kernel");
  const panel=page.getByTestId("architecture-explorer-panel");
  await panel.getByPlaceholder("Search capabilities or IDs").fill("native.surface.laplace-beltrami");
  await panel.getByTestId("architecture-capability-native.surface.laplace-beltrami").click();
  await panel.getByRole("button",{name:"Theory & Atlas",exact:true}).click();
  await panel.getByRole("button",{name:"Run sphere Laplace–Beltrami",exact:true}).click();
  await expect(panel).toContainText("pass · actual:");
  await page.setViewportSize({width:390,height:844});
  await expect(panel.getByRole("button",{name:"Create intrinsic evidence Workbook",exact:true})).toBeVisible();
  expect(await panel.evaluate(el=>el.scrollWidth<=el.clientWidth+2)).toBe(true);
  await page.keyboard.press("Escape");
  await expect(panel).toHaveCount(0);
});

test("MK-ARCH-13 offline portable AST inspection, exact literals, source spans and invalidation", async ({ page, context }) => {
  await page.goto("/?m3dArchitecture=mathematical-kernel");
  const panel = page.getByTestId("architecture-explorer-panel");
  await panel.getByRole("button", { name: "AST explorer", exact: true }).click();
  const ast = panel.getByTestId("architecture-ast-explorer");
  const location = page.url();
  const stored = await page.evaluate(() => localStorage.getItem("math3d.workbooks.v1"));
  await context.setOffline(true);
  try {
    await ast.getByLabel("Expression", { exact: true }).fill("9007199254740993 + sin(x)^2");
    await ast.getByRole("button", { name: "Parse expression", exact: true }).click();
    await expect(ast.getByRole("status")).toContainText("AST v1 · 6 node occurrences");
    const exact = ast.getByTestId("architecture-ast-node-root/0");
    await exact.focus();
    await page.keyboard.press("Enter");
    await expect(exact).toHaveAttribute("aria-pressed", "true");
    await expect(ast.getByTestId("architecture-ast-highlight")).toHaveText("9007199254740993");
    await expect(ast.getByTestId("architecture-ast-node-json")).toContainText('"value": "9007199254740993"');
    const hash = await ast.getByTestId("architecture-ast-hash").innerText();
    expect(hash).toMatch(/^sha256:[0-9a-f]{64}$/);
    await ast.getByRole("button", { name: "Expand root/1", exact: true }).click();
    await ast.getByRole("button", { name: "Expand root/1/0", exact: true }).click();
    await ast.getByTestId("architecture-ast-node-root/1/0/0").click();
    await expect(ast.getByTestId("architecture-ast-highlight")).toHaveText("x");
    await expect(ast.getByTestId("architecture-ast-node-json")).toContainText('"id": "s_x"');
    await ast.getByRole("button", { name: "Collapse root/1", exact: true }).click();
    await expect(ast.getByTestId("architecture-ast-node-root/1")).toHaveAttribute("aria-pressed", "true");
    await expect(ast.getByTestId("architecture-ast-highlight")).toHaveText("sin(x)^2");
    await ast.getByText("Canonical AST JSON", { exact: true }).click();
    const portable = JSON.parse((await ast.getByTestId("architecture-ast-json").textContent())!);
    expect(portable.root.args[0]).toEqual({ kind: "integer", value: "9007199254740993" });
    await page.setViewportSize({ width: 390, height: 844 });
    expect(await panel.evaluate(el => el.scrollWidth <= el.clientWidth + 2)).toBe(true);
    await ast.getByLabel("Expression", { exact: true }).fill("sin(y)");
    await expect(ast.getByTestId("architecture-ast-hash")).toHaveCount(0);
    await ast.getByRole("button", { name: "Parse expression", exact: true }).click();
    await expect(ast.getByTestId("architecture-ast-diagnostic")).toContainText("Unknown symbol");
    await expect(ast.getByTestId("architecture-ast-selected")).toHaveCount(0);
    await ast.getByRole("button", { name: "Load example", exact: true }).click();
    await ast.getByRole("button", { name: "Parse expression", exact: true }).click();
    await expect(ast.getByTestId("architecture-ast-highlight")).toHaveText("x^2 + sin(x)");
    await panel.getByRole("button", { name: "Architecture", exact: true }).click();
    await panel.getByRole("button", { name: "AST explorer", exact: true }).click();
    await expect(ast.getByTestId("architecture-ast-highlight")).toHaveText("x^2 + sin(x)");
    expect(page.url()).toBe(location);
    expect(await page.evaluate(() => localStorage.getItem("math3d.workbooks.v1"))).toBe(stored);
  } finally { await context.setOffline(false); }
});
