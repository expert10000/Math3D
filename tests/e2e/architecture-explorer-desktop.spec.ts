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
