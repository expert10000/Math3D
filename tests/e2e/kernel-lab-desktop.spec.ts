import { expect,test,type Page } from "@playwright/test";
import { launchSurfaceApp,resetSurfaceAppState,closeSurfaceApp } from "./helpers/surfaceAppHarness";

async function open(page:Page) {
  await page.getByTestId("kernel-workspace-toggle").click();
  await page.getByTestId("kernel-open-lab").click();
  return page.getByRole("region",{name:"Kernel Lab",exact:true});
}
test("Kernel Lab verifies, plots, reopens and transfers a mathematical snapshot",async()=>{
  let ctx=await launchSurfaceApp();
  try {
    await resetSurfaceAppState(ctx.page);
    const lab=await open(ctx.page);
    await lab.getByLabel("Lab input").fill("x^3 - 3*x + 1");
    await lab.getByLabel("Lab input").press("Enter");
    await expect(lab.locator("output")).toHaveText("3*x^2-3");
    await expect(lab.locator('[data-verdict="proven"]')).toBeVisible();
    await expect(lab.getByRole("img",{name:/Result plot/})).toBeVisible();
    await lab.getByText("Native derivation for this input").click();
    await lab.getByRole("button",{name:"Replay trace"}).click();
    await expect(lab).toContainText("Native replay matches");
    await lab.getByRole("button",{name:"Save run"}).click();
    await expect(lab).toContainText("Run and verification saved locally");
    const profile=ctx.profileDir;
    await ctx.app.close();
    ctx=await launchSurfaceApp({},profile);
    const reopened=await open(ctx.page);
    await reopened.getByText(/Saved runs and timings/).click();
    await reopened.getByRole("button",{name:/differentiate · x/}).click();
    await expect(reopened).toContainText("Historical result");
    await expect(reopened.locator("output")).toHaveText("3*x^2-3");
    await reopened.getByRole("button",{name:"Create Workbook"}).click();
    await expect.poll(()=>ctx.page.evaluate(()=>localStorage.getItem("math3d.workbooks.v1"))).toContain("Kernel Lab execution snapshot");
  } finally {await closeSurfaceApp(ctx);}
});

test("theorem links and saved journeys retain checked results across restart",async()=>{
  let ctx=await launchSurfaceApp();
  try{
    await resetSurfaceAppState(ctx.page);
    await open(ctx.page);
    await ctx.page.getByRole("button",{name:"Theorem graph",exact:true}).click();
    const graph=ctx.page.getByRole("region",{name:"Mathematical theorems"});
    await graph.getByRole("button",{name:"Gauss equation",exact:true}).first().click();
    await expect(graph.getByTestId("architecture-dependency-details")).toContainText("EG − F²");
    await ctx.page.getByRole("button",{name:"Journey builder",exact:true}).click();
    let builder=ctx.page.getByRole("region",{name:"Scientific journey",exact:true});
    await builder.getByRole("button",{name:"Run journey"}).click();
    await expect(builder).toContainText("Journey complete");
    await expect(builder.locator("output").last()).toHaveText("3*x^2-3");
    await expect(builder.getByRole("img",{name:"Plot curve"})).toBeVisible();
    await builder.getByRole("button",{name:"Save journey"}).click();
    await expect(builder).toContainText("Journey saved locally");
    const profile=ctx.profileDir;
    await ctx.app.close();
    ctx=await launchSurfaceApp({},profile);
    await open(ctx.page);
    await ctx.page.getByRole("button",{name:"Journey builder",exact:true}).click();
    builder=ctx.page.getByRole("region",{name:"Scientific journey",exact:true});
    await builder.getByRole("button",{name:"Reopen journey"}).click();
    await builder.getByRole("button",{name:"Replay journey"}).click();
    await expect(builder).toContainText("Replay matched");
    await builder.getByRole("button",{name:"Torus example"}).click();
    await expect(builder.locator("output")).toHaveCount(0);
    await builder.getByRole("button",{name:"Run journey"}).click();
    await expect(builder).toContainText("numerical-agreement");
    await builder.getByRole("button",{name:"Create journey Workbook"}).click();
    await expect.poll(()=>ctx.page.evaluate(()=>localStorage.getItem("math3d.workbooks.v1"))).toContain("Reproducibility manifest");
  }finally{await closeSurfaceApp(ctx);}
});

test("Atlas evidence survives a cold restart and project import",async()=>{
  let ctx=await launchSurfaceApp();
  try{
    await resetSurfaceAppState(ctx.page);
    await open(ctx.page);
    await ctx.page.getByRole("button",{name:"Journey builder",exact:true}).click();
    const builder=ctx.page.getByRole("region",{name:"Scientific journey",exact:true});
    await builder.getByRole("button",{name:"Torus example"}).click();
    await builder.getByRole("button",{name:"Run journey"}).click();
    await expect(builder).toContainText("numerical-agreement",{timeout:45000});
    await builder.getByLabel("Curvature field").selectOption("H");
    await expect(builder.getByRole("link",{name:"Scientific report"})).toHaveAttribute("download","journey.md");
    const download=ctx.page.waitForEvent("download");
    await builder.getByRole("button",{name:"Export Surface and Mesh project"}).click();
    const file=ctx.profileDir+"/study.json";
    await (await download).saveAs(file);
    const profile=ctx.profileDir;
    await ctx.app.close();
    ctx=await launchSurfaceApp({},profile);
    await open(ctx.page);
    await ctx.page.getByRole("button",{name:"Journey builder",exact:true}).click();
    const restored=ctx.page.getByRole("region",{name:"Scientific journey",exact:true});
    await restored.getByLabel("Open torus project").setInputFiles(file);
    await restored.getByRole("button",{name:"Replay journey"}).click();
    await expect(restored).toContainText("Replay matched",{timeout:45000});
    await expect(restored.getByLabel("Curvature field")).toHaveValue("H");
  }finally{await closeSurfaceApp(ctx);}
});

test("symbolic notebook reopens the verified project after cold restart",async()=>{
  let ctx=await launchSurfaceApp();
  try {
    await resetSurfaceAppState(ctx.page);
    await open(ctx.page);
    await ctx.page.getByRole("button",{name:"Notebook",exact:true}).click();
    let book=ctx.page.getByRole("region",{name:"Symbolic notebook"});
    await book.getByLabel("Formula 1",{exact:true}).fill("x^4");
    await expect(book.locator("output").last()).toHaveText("4*x^3");
    await book.getByRole("button",{name:"Save notebook"}).click();
    await expect(book).toContainText("Notebook saved locally");
    const profile=ctx.profileDir;
    await ctx.app.close();
    ctx=await launchSurfaceApp({},profile);
    await open(ctx.page);
    await ctx.page.getByRole("button",{name:"Notebook",exact:true}).click();
    book=ctx.page.getByRole("region",{name:"Symbolic notebook"});
    await book.getByRole("button",{name:"Reopen notebook"}).click();
    await expect(book).toContainText("Replay matched");
    await expect(book.locator("output").last()).toHaveText("4*x^3");
  } finally {await closeSurfaceApp(ctx);}
});
