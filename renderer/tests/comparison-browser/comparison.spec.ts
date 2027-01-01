import {test,expect} from "@playwright/test";
import {writeFile} from "node:fs/promises";
for(const count of [50_000,250_000,1_000_000]){
  test("native pair at "+count+" triangles per pane",async({page},info)=>{
    const start=Date.now();
    await page.goto("/tests/comparison-browser/index.html?triangles="+count);
    const canvases=page.getByTestId("surface-viewer-canvas-host").locator("canvas");
    await expect(canvases).toHaveCount(2);
    const canvas=canvases.first();
    await expect(canvas).toBeVisible();
    await expect(page.getByTestId("surface-viewer-canvas-host").last()).toHaveAttribute("data-rendered-mesh-count","1");
    const startupMs=Date.now()-start;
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
    const figures=await measurement as object;
    const path=info.outputPath("comparison-large.json");
    await writeFile(path, JSON.stringify({trianglesPerPane:count,startupMs,...figures},null,2));
    await info.attach("comparison measurement",{path,contentType:"application/json"});
    await page.getByRole("button",{name:"Release viewers"}).click();
    await expect(page.getByTestId("surface-viewer-canvas-host")).toHaveCount(0,{timeout:15_000});
  });
}
