import { expect, type Page, type TestInfo } from "@playwright/test";
import { writeFile } from "node:fs/promises";
export async function inspectLiveComparison(page: Page, info: TestInfo) {
  await page.getByTestId("workspace-nav-geometry").click();
  await page.getByTestId("geometry-mesh-flow").click();
  const flow = page.getByTestId("mesh-flow");
  await flow.getByRole("button",{name:"Start Journey"}).click();
  await page.getByTestId("flow-next").click();
  await flow.getByLabel("Source triangle").fill("5");
  await page.getByTestId("flow-next").click();
  await flow.getByRole("button",{name:"Native",exact:true}).click();
  await flow.getByRole("button",{name:"Compare meshes"}).click();
  const compare = page.getByRole("region",{name:"Live Mesh comparison"});
  const canvases = compare.locator("canvas");
  await expect(canvases).toHaveCount(2);
  const webgl = await canvases.evaluateAll(nodes => nodes.map(node => {
    const gl=(node as HTMLCanvasElement).getContext("webgl2");
    const info=gl?.getExtension("WEBGL_debug_renderer_info");
    return gl ? {
      renderer:String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER)),
      timerQuery:!!gl.getExtension("EXT_disjoint_timer_query_webgl2"),
    } : null;
  }));
  const frames = page.evaluate(() => new Promise<{
    samples:number[]; p50:number; p95:number; max:number; heapBytes:number|null;
  }>(resolve => {
    const samples:number[] = [];
    let last:number|undefined;
    function frame(t:number) {
      if(last !== undefined) samples.push(t-last);
      last=t;
      if(samples.length<90) requestAnimationFrame(frame);
      else {
        const sorted=[...samples].sort((a,b)=>a-b);
        resolve({samples,p50:sorted[44],p95:sorted[85],max:sorted[89],heapBytes:
          (performance as Performance & {memory?:{usedJSHeapSize:number}}).memory?.usedJSHeapSize ?? null});
      }
    }
    requestAnimationFrame(frame);
  }));
  await compare.getByLabel("Layout").selectOption("quad");
  await expect(compare.getByLabel("Child face")).toHaveValue("7");
  await compare.getByLabel("Child face").fill("10");
  await compare.getByRole("button",{name:"Save selection"}).click();
  await compare.getByLabel("Child face").fill("0");
  await compare.getByRole("button",{name:"Replay selection"}).click();
  await expect(compare.getByLabel("Child face")).toHaveValue("10");
  await compare.getByLabel("Pane width").press("ArrowRight");
  await expect(compare.getByLabel("Pane width")).toHaveValue("51");
  await compare.getByLabel("Link cameras").uncheck();
  await compare.getByRole("button",{name:"Reset cameras"}).click();
  const path=info.outputPath("comparison-frame-intervals.json");
  await writeFile(path, JSON.stringify({...await frames,webgl}));
  await info.attach("comparison intervals",{path,contentType:"application/json"});
  await compare.getByRole("button",{name:"Return to Journey"}).click();
  await expect(page.getByTestId("surface-primary-viewer")).toHaveAttribute("data-study-face","10");
}
