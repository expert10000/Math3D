import {expect, type Page, type TestInfo} from "@playwright/test";
import {writeFile} from "node:fs/promises";

export const counts = [50_000,250_000,1_000_000] as const;
const targets = {50_000:20,250_000:33,1_000_000:50} as const;

export async function measureNativePair({
  page, baseURL, count, variant, host, readGpu, info,
}: {
  page: Page;
  baseURL: string;
  count: (typeof counts)[number];
  variant: string;
  host: "chromium" | "electron";
  readGpu: () => Promise<object>;
  info: TestInfo;
}) {
  const start=Date.now();
  await page.goto(new URL("/tests/comparison-browser/index.html?triangles="+count+variant,baseURL).href,
    {waitUntil:"domcontentloaded",timeout:60_000});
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
  if(process.env.MATH3D_COMPARISON_NVIDIA==="1"){
    expect(webgl?.renderer,"The active WebGL context must use the NVIDIA adapter").toMatch(/NVIDIA/);
  }
  const gpu=await readGpu();
  const webAssembly=await page.evaluate(()=>typeof WebAssembly==="object");
  const metrics=await page.context().newCDPSession(page);
  await metrics.send("Performance.enable");
  const before=(await metrics.send("Performance.getMetrics")).metrics;
  const box=(await canvas.boundingBox())!;
  const measurement=page.evaluate(()=>new Promise(resolve=>{
    const intervals:number[]=[];
    const hosts=Array.from(document.querySelectorAll<HTMLElement>('[data-testid="surface-viewer-canvas-host"]'));
    const displayed=hosts.map(()=>new Set<number>());
    let pointerDownOnCanvas=false;
    const recordStart=(event:PointerEvent)=>{ pointerDownOnCanvas=event.target instanceof HTMLCanvasElement; };
    document.addEventListener("pointerdown",recordStart,{once:true,capture:true});
    let previous=0,peak=0;
    const memory=(performance as Performance & {memory?:{usedJSHeapSize:number}}).memory;
    function frame(t:number){
      if(previous)intervals.push(t-previous);
      previous=t;
      peak=Math.max(peak,memory?.usedJSHeapSize??0);
      hosts.forEach((host,i)=>{
        const count=Number(host.dataset.comparisonTriangles);
        if(count>0)displayed[i].add(count);
      });
      if(intervals.length<90)requestAnimationFrame(frame);
      else {
        const sorted=[...intervals].sort((a,b)=>a-b);
        document.removeEventListener("pointerdown",recordStart,true);
        resolve({intervals,p50:sorted[44],p95:sorted[85],max:sorted[89],peakJsHeapBytes:memory?peak:null,
          displayed:displayed.map(values=>[...values]),pointerDownOnCanvas});
      }
    }
    requestAnimationFrame(frame);
  }));
  const x=box.x+box.width*.45,y=box.y+box.height*.45;
  await page.mouse.move(x,y);await page.mouse.down();
  await page.mouse.move(x+90,y+90,{steps:20});await page.mouse.up();
  const figures=await measurement as {intervals:number[];p50:number;p95:number;max:number;peakJsHeapBytes:number|null;
    displayed:number[][];pointerDownOnCanvas:boolean};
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
  await writeFile(path, JSON.stringify({trianglesPerPane:count,startupMs,variant,host,webgl,gpu,webAssembly,
    viewportSize:await page.evaluate(()=>({width:innerWidth,height:innerHeight,pixelRatio:devicePixelRatio})),
    cpuMetrics:after.map(value=>({name:value.name,after:value.value,
      delta:value.value-(before.find(item=>item.name===value.name)?.value??0)})),viewport,retired,...figures},null,2));
  await info.attach("comparison measurement",{path,contentType:"application/json"});
  expect(figures.pointerDownOnCanvas,"The orbit must start on a viewer canvas").toBe(true);
  if(variant.includes("adaptive")){
    expect(figures.displayed.every(values=>values.some(value=>value<count)),
      "Both panes must render a reduced tier during the adaptive orbit").toBe(true);
  }
  if(variant.includes("adaptive") && process.env.MATH3D_COMPARISON_ASSERT_TARGETS==="1"){
    expect(figures.p95).toBeLessThanOrEqual(targets[count]);
  }
}
