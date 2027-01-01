import {test,expect} from "@playwright/test";
import {writeFile} from "node:fs/promises";
const targets = {50_000:20,250_000:33,1_000_000:50} as const;
for(const count of [50_000,250_000,1_000_000] as const){
  test("native pair at "+count+" triangles per pane",async({page,browser},info)=>{
    const start=Date.now();
    const variant=process.env.MATH3D_COMPARISON_VARIANT ?? "";
    await page.goto("/tests/comparison-browser/index.html?triangles="+count+variant);
    const canvases=page.getByTestId("surface-viewer-canvas-host").locator("canvas");
    await expect(canvases).toHaveCount(variant.includes("onePane")?1:2);
    const canvas=canvases.first();
    await expect(canvas).toBeVisible();
    await expect(page.getByTestId("surface-viewer-canvas-host").last()).toHaveAttribute("data-rendered-mesh-count","1");
    if(variant.includes("adaptive")){
      await expect(page.getByTestId("surface-viewer-canvas-host").last()).toHaveAttribute("data-comparison-ready","true",{timeout:60_000});
      await expect(page.getByTestId("surface-viewer-canvas-host").last()).toHaveAttribute("data-comparison-tier","full",{timeout:60_000});
    }
    const startupMs=Date.now()-start;
    const webgl=await canvas.evaluate(node=>{
      const gl=(node as HTMLCanvasElement).getContext("webgl2");
      if(!gl)return null;
      const info=gl.getExtension("WEBGL_debug_renderer_info");
      return {renderer:info?gl.getParameter(info.UNMASKED_RENDERER_WEBGL):gl.getParameter(gl.RENDERER),
        vendor:info?gl.getParameter(info.UNMASKED_VENDOR_WEBGL):gl.getParameter(gl.VENDOR),
        version:gl.getParameter(gl.VERSION),timerQuery:!!gl.getExtension("EXT_disjoint_timer_query_webgl2"),
        drawingBuffer:[gl.drawingBufferWidth,gl.drawingBufferHeight]};
    });
    const session=await browser.newBrowserCDPSession();
    const gpu=await session.send("SystemInfo.getInfo");
    await session.detach();
    const metrics=await page.context().newCDPSession(page);
    await metrics.send("Performance.enable");
    const before=(await metrics.send("Performance.getMetrics")).metrics;
    const box=(await canvas.boundingBox())!;
    const measurement=page.evaluate(()=>new Promise(resolve=>{
      const intervals:number[]=[];
      let previous=0,peak=0;
      const memory=(performance as Performance & {memory?:{usedJSHeapSize:number}}).memory;
      function frame(t:number){
        if(previous)intervals.push(t-previous);
        previous=t;
        peak=Math.max(peak,memory?.usedJSHeapSize??0);
        if(intervals.length<90)requestAnimationFrame(frame);
        else {
          const sorted=[...intervals].sort((a,b)=>a-b);
          resolve({intervals,p50:sorted[44],p95:sorted[85],max:sorted[89],peakJsHeapBytes:memory?peak:null});
        }
      }
      requestAnimationFrame(frame);
    }));
    const x=box.x+box.width*.45,y=box.y+box.height*.45;
    await page.mouse.move(x,y);await page.mouse.down();
    await page.mouse.move(x+90,y+90,{steps:20});await page.mouse.up();
    const figures=await measurement as {intervals:number[];p50:number;p95:number;max:number;peakJsHeapBytes:number|null};
    const after=(await metrics.send("Performance.getMetrics")).metrics;
    await metrics.detach();
    const viewport=await page.evaluate(()=>({samples:Reflect.get(window,"comparisonPerf"),
      cpuSourceMs:performance.getEntriesByName("fixture-source").at(-1)?.duration}));
    if(variant.includes("adaptive")){
      await expect(page.getByTestId("surface-viewer-canvas-host").last()).toHaveAttribute("data-comparison-tier","full",{timeout:60_000});
      await expect(page.getByTestId("surface-viewer-canvas-host").last()).toHaveAttribute("data-comparison-triangles",String(count));
    }
    await page.getByRole("button",{name:"Release viewers"}).click();
    await expect(page.getByTestId("surface-viewer-canvas-host")).toHaveCount(0,{timeout:15_000});
    const retired=await page.locator("[data-viewer-renderer-pool] canvas").evaluateAll(nodes=>nodes.map(node=>{
      const {viewerPoolGeometries,viewerPoolTextures,viewerPoolPrograms}=(node as HTMLCanvasElement).dataset;
      return {geometries:Number(viewerPoolGeometries),textures:Number(viewerPoolTextures),programs:Number(viewerPoolPrograms)};
    }));
    const path=info.outputPath("comparison-large.json");
    await writeFile(path, JSON.stringify({trianglesPerPane:count,startupMs,variant,webgl,
      gpu:{devices:gpu.gpu.devices,featureStatus:gpu.gpu.featureStatus},
      cpuMetrics:after.map(value=>({name:value.name,after:value.value,
        delta:value.value-(before.find(item=>item.name===value.name)?.value??0)})),viewport,retired,...figures},null,2));
    await info.attach("comparison measurement",{path,contentType:"application/json"});
    if(variant.includes("adaptive") && process.env.MATH3D_COMPARISON_ASSERT_TARGETS==="1"){
      expect(figures.p95).toBeLessThanOrEqual(targets[count]);
    }
  });
}
