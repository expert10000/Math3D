import {expect,test} from "@playwright/test";
import {closeSurfaceApp,launchSurfaceApp,resetSurfaceAppState,resizeSurfaceAppWindow,type LaunchedSurfaceApp} from "./helpers/surfaceAppHarness";

test("MK-ARCH-12 source-built Electron native execution and cold reopen evidence Workbook",async()=>{
  let ctx:LaunchedSurfaceApp|null=null;
  try{
    ctx=await launchSurfaceApp();
    await resetSurfaceAppState(ctx.page);
    await resizeSurfaceAppWindow(ctx,1440,900);
    const page=ctx.page;
    await page.getByTestId("kernel-workspace-toggle").click();
    await page.getByTestId("kernel-open-architecture").click();
    const panel=page.getByTestId("architecture-explorer-panel");
    await panel.getByPlaceholder("Search capabilities or IDs").fill("graph2d.roots");
    await panel.getByTestId("architecture-capability-graph2d.roots").click();
    await panel.getByRole("button",{name:"Examples",exact:true}).click();
    await panel.getByRole("button",{name:"Run example",exact:true}).click();
    await expect(panel).toContainText("pass · max absolute error 0");
    await panel.getByRole("button",{name:"Save result and evidence",exact:true}).click();
    await panel.getByRole("button",{name:"Create evidence Workbook",exact:true}).click();
    const saved=()=>page.evaluate(()=>{
      const books=JSON.parse(localStorage.getItem("math3d.workbooks.v1")??"[]");
      const book=books.find((b:{title:string})=>b.title.includes("Roots of x²"));
      return book?.stages.flatMap((s:{blocks:unknown[]})=>s.blocks).find((b:{title:string})=>b.title==="Math3D architecture evidence v1")?.text??null;
    });
    await expect.poll(saved).not.toBeNull();
    const snapshot=await saved();
    expect(JSON.parse(snapshot).receipt.payload.comparison.outcome).toBe("pass");
    const profile=ctx.profileDir;
    await ctx.app.close();ctx=await launchSurfaceApp({},profile);
    await expect.poll(()=>ctx!.page.evaluate(()=>{
      const books=JSON.parse(localStorage.getItem("math3d.workbooks.v1")??"[]");
      const book=books.find((b:{title:string})=>b.title.includes("Roots of x²"));
      return book?.stages.flatMap((s:{blocks:unknown[]})=>s.blocks).find((b:{title:string})=>b.title==="Math3D architecture evidence v1")?.text??null;
    })).toBe(snapshot);
  }finally{if(ctx)await closeSurfaceApp(ctx);}
});

test("MK-ARCH-13 source-built Electron inspects structure without changing Workbook state", async () => {
  let ctx: LaunchedSurfaceApp | null = null;
  try {
    ctx = await launchSurfaceApp();
    await resetSurfaceAppState(ctx.page);
    await resizeSurfaceAppWindow(ctx, 1440, 900);
    const page = ctx.page;
    await page.getByTestId("kernel-workspace-toggle").click();
    await page.getByTestId("kernel-open-architecture").click();
    const panel = page.getByTestId("architecture-explorer-panel");
    await panel.getByRole("button", { name: "AST explorer", exact: true }).click();
    const ast = panel.getByTestId("architecture-ast-explorer");
    const stored = await page.evaluate(() => localStorage.getItem("math3d.workbooks.v1"));
    await ast.getByLabel("Expression", { exact: true }).fill("rational(1,3) + x^2");
    await ast.getByRole("button", { name: "Parse expression", exact: true }).click();
    await ast.getByTestId("architecture-ast-node-root/0").click();
    await expect(ast.getByTestId("architecture-ast-highlight")).toHaveText("rational(1,3)");
    await expect(ast.getByTestId("architecture-ast-node-json")).toContainText('"denominator": "3"');
    await ast.getByLabel("Declared symbols (id:name or name, comma-separated)", { exact: true }).fill("x,x");
    await expect(ast.getByTestId("architecture-ast-hash")).toHaveCount(0);
    await expect(ast.getByTestId("architecture-ast-selected")).toHaveCount(0);
    await ast.getByRole("button", { name: "Parse expression", exact: true }).click();
    await expect(ast.getByTestId("architecture-ast-diagnostic")).toContainText("Invalid symbol declarations");
    await expect(ast.getByTestId("architecture-ast-selected")).toHaveCount(0);
    expect(await page.evaluate(() => localStorage.getItem("math3d.workbooks.v1"))).toBe(stored);
    await page.keyboard.press("Escape");
    await expect(panel).toHaveCount(0);
  } finally { if (ctx) await closeSurfaceApp(ctx); }
});

test("MK-ARCH-14 source-built Electron reports scoped domains and guarded cancellation without storage mutation", async () => {
  let ctx: LaunchedSurfaceApp | null = null;
  try {
    ctx = await launchSurfaceApp();
    await resetSurfaceAppState(ctx.page);
    await resizeSurfaceAppWindow(ctx, 1440, 900);
    const page = ctx.page;
    await page.getByTestId("kernel-workspace-toggle").click();
    await page.getByTestId("kernel-open-architecture").click();
    const panel = page.getByTestId("architecture-explorer-panel");
    await panel.getByRole("button", { name: "Assumptions & domain", exact: true }).click();
    const inspector = panel.getByTestId("architecture-assumptions-inspector");
    const result = inspector.getByTestId("architecture-assumptions-result");
    const submit = inspector.getByRole("button", { name: "Inspect assumptions", exact: true });
    const status = inspector.getByTestId("architecture-assumptions-status");
    const conditions = inspector.getByTestId("architecture-assumptions-conditions");
    const candidate = inspector.getByTestId("architecture-assumptions-candidate");
    const stored = await page.evaluate(() => localStorage.getItem("math3d.workbooks.v1"));
    await inspector.getByLabel("Declared symbols (id:name or name, comma-separated)", { exact: true }).fill("s_x:x,s_y:y");
    await inspector.getByLabel("Expression", { exact: true }).fill("(x^2-1)/(x-1)");
    await inspector.getByLabel("Assumption 1 domain", { exact: true }).selectOption("integer");
    await submit.click();
    await expect(status).toHaveText("Conditional candidate");
    const domains = inspector.getByTestId("architecture-assumptions-domains");
    await expect(domains.getByRole("row").filter({ hasText: "s_x" }).locator("td")).toHaveText(["true", "true", "true", "true"]);
    await expect(domains.getByRole("row").filter({ hasText: "s_y" }).locator("td")).toHaveText(["unknown", "unknown", "unknown", "unknown"]);
    await expect(conditions.locator("li").filter({ hasText: "Source-domain" })).toContainText("s_x ≠ 1 · unknown");
    await inspector.getByLabel("Assumption 1 kind", { exact: true }).selectOption("comparison");
    await inspector.getByLabel("Assumption 1 relation", { exact: true }).selectOption("gt");
    await inspector.getByLabel("Assumption 1 exact bound", { exact: true }).fill("1");
    await submit.click();
    await expect(status).toHaveText("Value in stated context");
    await expect(conditions.locator("li").filter({ hasText: "Source-domain" })).toContainText("s_x ≠ 1 · true");
    await inspector.getByLabel("Assumption 1 relation", { exact: true }).selectOption("eq");
    await expect(result).toHaveCount(0);
    await submit.click();
    await expect(status).toHaveText("Undefined in stated context");
    await expect(candidate).toHaveCount(0);
    await expect(conditions.locator("li").filter({ hasText: "Source-domain" })).toContainText("s_x ≠ 1 · false");
    await inspector.getByRole("button", { name: "Add assumption", exact: true }).click();
    await inspector.getByLabel("Assumption 2 kind", { exact: true }).selectOption("comparison");
    await inspector.getByLabel("Assumption 2 relation", { exact: true }).selectOption("neq");
    await inspector.getByLabel("Assumption 2 exact bound", { exact: true }).fill("1");
    await submit.click();
    await expect(inspector.getByTestId("architecture-assumptions-diagnostic")).toContainText("Contradictory assumptions");
    await expect(result).toHaveCount(0);
    expect(await page.evaluate(() => localStorage.getItem("math3d.workbooks.v1"))).toBe(stored);
    await page.keyboard.press("Escape");
    await expect(panel).toHaveCount(0);
  } finally { if (ctx) await closeSurfaceApp(ctx); }
});
