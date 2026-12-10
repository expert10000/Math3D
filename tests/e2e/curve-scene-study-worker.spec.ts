import { expect, test } from "@playwright/test";
import { closeSurfaceApp, launchSurfaceApp, resetSurfaceAppState, type LaunchedSurfaceApp } from "./helpers/surfaceAppHarness";

test("scene studies cancel, reject changed settings, and retain complete results atomically", async () => {
  let ctx: LaunchedSurfaceApp | null = null;
  try {
    ctx=await launchSurfaceApp();const page=ctx.page;await resetSurfaceAppState(page);
    await page.getByRole("button",{name:"Curves",exact:true}).first().click();await page.getByTestId("curve-panel-scene").click();
    const scene=page.getByTestId("curve-scene-panel");
    await scene.getByRole("button",{name:"New 2D Curve",exact:true}).click();await scene.getByRole("button",{name:"New 2D Curve",exact:true}).click();
    await scene.getByRole("button",{name:"Select all curves",exact:true}).click();
    await page.evaluate(()=>{
      const state={hold:true,terminated:0,heartbeats:0,submitted:0},pending=new Map<Worker,unknown>();
      const post=Worker.prototype.postMessage,terminate=Worker.prototype.terminate;
      Object.assign(window,{__sceneStudyState:state,__releaseSceneStudy:()=>{state.hold=false;for(const [worker,message] of pending){pending.delete(worker);Reflect.apply(post,worker,[message]);}}});
      Worker.prototype.postMessage=function(message:unknown,options?:StructuredSerializeOptions|Transferable[]){
        if((message as {requestId?:string})?.requestId?.startsWith("curve-report:")){
          state.submitted++;if(state.hold)pending.set(this,message);else Reflect.apply(post,this,[message,options??[]]);
        }else Reflect.apply(post,this,[message,options??[]]);
      };
      Worker.prototype.terminate=function(){if(pending.delete(this))state.terminated++;Reflect.apply(terminate,this,[]);};
      setInterval(()=>{state.heartbeats++;},20);
    });
    await scene.getByRole("button",{name:"Scene reports",exact:true}).click();
    const report=page.getByTestId("curve-scene-reports"),state=report.getByTestId("curve-scene-study-state");
    expect(await page.evaluate(()=>(window as unknown as {__sceneStudyState:{submitted:number}}).__sceneStudyState.submitted)).toBe(0);
    const counts=()=>page.evaluate(()=>{const w=JSON.parse(localStorage.getItem("math3d.curveAnalysis.workspace.v1")!);return{reports:w.reportSnapshots.length,studies:w.sceneStudies.length};});
    await report.getByRole("button",{name:"Generate scene study",exact:true}).click();
    await expect(state).toHaveAttribute("data-state","running");await report.getByTestId("curve-scene-study-cancel").click();
    await expect(state).toHaveAttribute("data-state","cancelled");expect(await counts()).toEqual({reports:0,studies:0});
    await report.getByRole("button",{name:"Generate scene study",exact:true}).click();await report.getByLabel("Curve scene study name").fill("Changed pending settings");
    await expect(state).toHaveAttribute("data-state","stale");expect(await counts()).toEqual({reports:0,studies:0});
    await report.getByRole("button",{name:"Generate scene study",exact:true}).click();
    await page.evaluate(()=>(window as unknown as {__releaseSceneStudy:()=>void}).__releaseSceneStudy());
    await expect(state).toHaveAttribute("data-state","ready");await expect(report.getByRole("status")).toContainText("Retained 2 complete reports");
    expect(await counts()).toEqual({reports:2,studies:1});
    await page.evaluate(()=>{(window as unknown as {__sceneStudyState:{hold:boolean}}).__sceneStudyState.hold=true;});
    await report.getByRole("button",{name:"Generate scene study",exact:true}).click();
    await report.getByRole("button",{name:"Remove study reference",exact:true}).click();
    await page.evaluate(()=>(window as unknown as {__releaseSceneStudy:()=>void}).__releaseSceneStudy());
    await expect(state).toHaveAttribute("data-state","ready");expect(await counts()).toEqual({reports:4,studies:1});
    await page.evaluate(()=>{(window as unknown as {__sceneStudyState:{hold:boolean}}).__sceneStudyState.hold=true;});
    await report.getByRole("button",{name:"Generate scene study",exact:true}).click();await page.getByRole("button",{name:"Close Curves Reports",exact:true}).click();
    expect(await counts()).toEqual({reports:4,studies:1});
    const trace=await page.evaluate(()=>(window as unknown as {__sceneStudyState:{terminated:number;heartbeats:number}}).__sceneStudyState);
    expect(trace.terminated).toBeGreaterThanOrEqual(3);expect(trace.heartbeats).toBeGreaterThan(3);
  }finally{await closeSurfaceApp(ctx);}
});
