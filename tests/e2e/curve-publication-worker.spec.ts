import {expect,test,type Page,type Locator,type TestInfo} from "@playwright/test";
import {readFile} from "node:fs/promises";
import {launchSurfaceApp,closeSurfaceApp,resetSurfaceAppState,type LaunchedSurfaceApp} from "./helpers/surfaceAppHarness";

async function gate(ctx:LaunchedSurfaceApp){
  await ctx.page.evaluate(()=>{
    const state={hold:true,started:0,terminated:0,ticks:0},pending=new Map<Worker,{message:unknown;options?:StructuredSerializeOptions|Transferable[]}>();
    const post=Worker.prototype.postMessage,terminate=Worker.prototype.terminate;
    Object.assign(window,{__publicationGate:state,__releasePublication:()=>{state.hold=false;for(const [worker,value] of pending){pending.delete(worker);state.started++;Reflect.apply(post,worker,[value.message,value.options??[]]);}}});
    Worker.prototype.postMessage=function(message:unknown,options?:StructuredSerializeOptions|Transferable[]){
      const request=message as {requestId?:string;format?:string};
      if(request?.requestId?.startsWith("curve-publication:")&&request.format!=="preview"){
        if(state.hold)pending.set(this,{message,options});else{state.started++;Reflect.apply(post,this,[message,options??[]]);}
      }else Reflect.apply(post,this,[message,options??[]]);
    };
    Worker.prototype.terminate=function(){if(pending.delete(this))state.terminated++;Reflect.apply(terminate,this,[]);};
    setInterval(()=>{state.ticks++;},20);
  });
  await ctx.app.evaluate(({ipcMain,session})=>{
    const state={html:[] as string[],downloads:0};Object.assign(globalThis,{__curvePublicationPdf:state});
    session.defaultSession.on("will-download",()=>{state.downloads++;});
    ipcMain.removeHandler("curveReport:pdf");ipcMain.handle("curveReport:pdf",(_event,html:string)=>{state.html.push(html);return{bytes:new Uint8Array(),saved:false,cancelled:true};});
  });
}
const hold=(page:Page)=>page.evaluate(()=>{(window as unknown as {__publicationGate:{hold:boolean}}).__publicationGate.hold=true;});
const release=(page:Page)=>page.evaluate(()=>(window as unknown as {__releasePublication:()=>void}).__releasePublication());
const pdfs=(ctx:LaunchedSurfaceApp)=>ctx.app.evaluate(()=>(globalThis as unknown as {__curvePublicationPdf:{html:string[]}}).__curvePublicationPdf.html);
const downloads=(ctx:LaunchedSurfaceApp)=>ctx.app.evaluate(()=>(globalThis as unknown as {__curvePublicationPdf:{downloads:number}}).__curvePublicationPdf.downloads);
async function downloaded(ctx:LaunchedSurfaceApp,button:Locator,info:TestInfo,name:string,unlock=false){
  const path=info.outputPath(name);
  await ctx.app.evaluate(({session},target)=>session.defaultSession.once("will-download",(_event,item)=>item.setSavePath(target)),path);
  await button.click();if(unlock)await release(ctx.page);
  try{await expect.poll(()=>readFile(path,"utf8").catch(()=>""),{timeout:15_000}).not.toBe("");}
  catch(error){await info.attach("publication-state.json",{body:JSON.stringify(await ctx.page.locator('[data-testid$="publication-status"]').evaluateAll(nodes=>nodes.map(node=>({state:node.getAttribute("data-state"),text:node.textContent})))),contentType:"application/json"});throw error;}
  return readFile(path,"utf8");
}

test("single Curve publications cancel, reject old options and export current worker-formatted content",async({},info)=>{
  let ctx:LaunchedSurfaceApp|null=null;
  try{
    ctx=await launchSurfaceApp();const page=ctx.page;await resetSurfaceAppState(page);
    await page.getByRole("button",{name:"Curves",exact:true}).first().click();await page.getByTestId("curve-panel-reports").click();
    const report=page.getByTestId("curve-reports"),studio=report.getByTestId("curve-report-studio");
    await expect(studio.getByTestId("curve-report-job-state")).toHaveAttribute("data-state","ready");
    await gate(ctx);
    await report.getByRole("button",{name:"Publication",exact:true}).click();await studio.getByLabel("Curve report title").fill("Earlier title");
    expect(await page.evaluate(()=>(window as unknown as {__publicationGate:{started:number}}).__publicationGate.started)).toBe(0);
    const state=studio.getByTestId("curve-report-publication-status");
    await studio.getByRole("button",{name:"Export publication HTML",exact:true}).click();await expect(state).toHaveAttribute("data-state","running");
    await state.getByTestId("curve-publication-cancel").click();await expect(state).toHaveAttribute("data-state","cancelled");expect(await downloads(ctx)).toBe(0);
    await studio.getByRole("button",{name:"Export PDF",exact:true}).click();await expect(state).toHaveAttribute("data-state","running");
    await studio.getByLabel("Curve report title").fill("Latest <title>");await expect(state).toHaveAttribute("data-state","stale");expect(await pdfs(ctx)).toHaveLength(0);
    const html=await downloaded(ctx,studio.getByRole("button",{name:"Export publication HTML",exact:true}),info,"report.html",true);
    expect(html).toContain("Latest &lt;title&gt;");expect(html).not.toContain("Earlier title");
    const json=JSON.parse(await downloaded(ctx,studio.getByRole("button",{name:"Export combined JSON",exact:true}),info,"report.json"));
    expect(json.publication.title).toBe("Latest <title>");expect(json.checksum).toEqual(expect.any(String));expect(json.analysis.samples.length).toBeGreaterThan(200);
    const csv=await downloaded(ctx,studio.getByRole("button",{name:"Export combined CSV",exact:true}),info,"report.csv");expect(csv).toContain('"summary","length"');
    await studio.getByRole("button",{name:"Export PDF",exact:true}).click();await expect(studio.getByRole("status")).toContainText("PDF save cancelled");
    expect((await pdfs(ctx))[0]).toContain("Latest &lt;title&gt;");
    await hold(page);await studio.getByRole("button",{name:"Export publication HTML",exact:true}).click();await expect(state).toHaveAttribute("data-state","running");
    await report.getByRole("button",{name:"Close Curves Reports",exact:true}).click();await release(page);await page.waitForTimeout(100);
    expect(await downloads(ctx)).toBe(3);const trace=await page.evaluate(()=>(window as unknown as {__publicationGate:{terminated:number;ticks:number}}).__publicationGate);
    expect(trace.terminated).toBeGreaterThanOrEqual(3);expect(trace.ticks).toBeGreaterThan(3);
  }finally{await closeSurfaceApp(ctx);}
});

test("scene and workflow publications use workers and cancel obsolete PDF handoffs",async({},info)=>{
  let ctx:LaunchedSurfaceApp|null=null;
  try{
    ctx=await launchSurfaceApp();const page=ctx.page;await resetSurfaceAppState(page);
    await page.getByRole("button",{name:"Curves",exact:true}).first().click();await page.getByTestId("curve-panel-scene").click();
    const scene=page.getByTestId("curve-scene-panel");await scene.getByRole("button",{name:"New 2D Curve",exact:true}).click();await scene.getByRole("button",{name:"New 2D Curve",exact:true}).click();
    await scene.getByRole("button",{name:"Select all curves",exact:true}).click();await scene.getByRole("button",{name:"Scene reports",exact:true}).click();
    const report=page.getByTestId("curve-scene-reports");await report.getByRole("button",{name:"Generate scene study",exact:true}).click();
    await expect(report.getByTestId("curve-scene-study-state")).toHaveAttribute("data-state","ready");await gate(ctx);
    const state=report.getByTestId("curve-scene-publication-status");
    await report.getByRole("button",{name:"Export scene HTML",exact:true}).click();await expect(state).toHaveAttribute("data-state","running");
    await state.getByTestId("curve-publication-cancel").click();await expect(state).toHaveAttribute("data-state","cancelled");
    const html=await downloaded(ctx,report.getByRole("button",{name:"Export scene HTML",exact:true}),info,"scene.html",true);
    expect(html).toContain("Scene inventory and provenance");expect(html).toContain("Curve 1");expect(html).toContain("Curve 2");
    await hold(page);await report.getByRole("button",{name:"Export scene PDF",exact:true}).click();await expect(state).toHaveAttribute("data-state","running");
    await report.getByRole("button",{name:"Remove study reference",exact:true}).click();await expect(state).toHaveAttribute("data-state","stale");expect(await pdfs(ctx)).toHaveLength(0);
    const workflow=report.getByTestId("curve-scene-workflow-evidence"),workflowState=workflow.getByTestId("curve-workflow-publication-status");
    await expect(workflow.getByTestId("curve-workflow-preview-state")).toHaveAttribute("data-state","ready");
    await workflow.getByRole("button",{name:"Export workflow CSV",exact:true}).click();await expect(workflowState).toHaveAttribute("data-state","running");
    await workflowState.getByTestId("curve-publication-cancel").click();await expect(workflowState).toHaveAttribute("data-state","cancelled");
    const workflowHtml=await downloaded(ctx,workflow.getByRole("button",{name:"Export workflow HTML",exact:true}),info,"workflow.html",true);expect(workflowHtml).toContain("Math3D Curve workflow evidence");
    const workflowCsv=await downloaded(ctx,workflow.getByRole("button",{name:"Export workflow CSV",exact:true}),info,"workflow.csv");expect(workflowCsv).toContain("Before revision");
    await hold(page);await workflow.getByRole("button",{name:"Export workflow PDF",exact:true}).click();await expect(workflowState).toHaveAttribute("data-state","running");
    await workflow.getByRole("button",{name:"Remove workflow journal entry",exact:true}).click();await expect(workflowState).toHaveAttribute("data-state","stale");expect(await pdfs(ctx)).toHaveLength(0);
    const workflowJson=JSON.parse(await downloaded(ctx,workflow.getByRole("button",{name:"Export workflow JSON",exact:true}),info,"workflow.json",true));expect(workflowJson.version).toBe(1);
  }finally{await closeSurfaceApp(ctx);}
});
