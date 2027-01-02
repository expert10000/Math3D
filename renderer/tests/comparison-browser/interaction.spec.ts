import {expect,test} from "@playwright/test";
test("adaptive native comparison links cameras and preserves exact picking through layout and zoom",async({page})=>{
  await page.goto("/tests/comparison-browser/index.html?triangles=250000&adaptive&exercise");
  const host=page.getByTestId("surface-viewer-canvas-host");
  const left=page.getByTestId("comparison-pane-0"),right=page.getByTestId("comparison-pane-1");
  const canvas=host.first().locator("canvas");
  await expect(host.last()).toHaveAttribute("data-comparison-ready","true",{timeout:60_000});
  await expect(host.first()).toHaveAttribute("data-comparison-tier","full",{timeout:60_000});
  const handle=await canvas.elementHandle();
  await page.getByLabel("Link fixture cameras").check();
  const original=await right.getAttribute("data-camera");
  const box=(await canvas.boundingBox())!;
  const x=box.x+box.width*.5,y=box.y+box.height*.52;
  await page.mouse.move(x,y);
  await page.mouse.down();
  await page.mouse.move(x+42,y+12,{steps:10});
  await expect(host.first()).toHaveAttribute("data-comparison-tier","preview");
  await expect.poll(()=>right.getAttribute("data-camera")).not.toEqual(original);
  await page.mouse.up();
  await page.mouse.move(x,y);
  await page.mouse.wheel(0,-95);
  await expect(host.first()).toHaveAttribute("data-comparison-tier","preview");
  await expect(host.first()).toHaveAttribute("data-comparison-triangles","8000");
  await canvas.click({position:{x:box.width*.5,y:box.height*.5}});
  const pick=page.getByLabel("Exact source face");
  await expect(pick).toHaveText(/^\d+$/);
  expect(Number(await pick.innerText())).toBeLessThan(250000);
  await expect(host.first()).toHaveAttribute("data-comparison-tier","full",{timeout:60_000});
  await expect.poll(()=>page.evaluate(()=>Reflect.get(window,"comparisonPerf")[0]
    .some((sample:{lodLevel:string;overlayObjects:number;drawCalls:number})=>
      sample.lodLevel==="Full" && sample.overlayObjects>0 && sample.drawCalls>1)))
    .toBe(true);
  await page.getByLabel("Link fixture cameras").uncheck();
  let stopped=await right.getAttribute("data-camera");
  let stable=0;
  await expect.poll(async()=>{
    const now=await right.getAttribute("data-camera");
    stable=now===stopped?stable+1:0;stopped=now;return stable;
  },{intervals:[150,250]}).toBeGreaterThanOrEqual(3);
  const oldLeft=await left.getAttribute("data-camera");
  await page.mouse.move(x,y);await page.mouse.down();
  await page.mouse.move(x+45,y+22,{steps:10});await page.mouse.up();
  await expect.poll(()=>left.getAttribute("data-camera")).not.toEqual(oldLeft);
  expect(await right.getAttribute("data-camera")).toEqual(stopped);
  await page.getByLabel("Single pane").check();
  await expect(host).toHaveCount(1);
  await page.getByLabel("Single pane").uncheck();
  await expect(host).toHaveCount(2);
  expect(await handle!.evaluate(node=>node.isConnected)).toBe(true);
  await expect(pick).toHaveText(/^\d+$/);
});

test("HC-157 repeated same-size resize notifications leave both full buffers undrawn", async ({ page }, info) => {
  await page.addInitScript(() => {
    let draws = 0;
    const original = WebGL2RenderingContext.prototype.drawElements;
    WebGL2RenderingContext.prototype.drawElements = function (...args) {
      draws++;
      original.apply(this, args);
    };
    Reflect.set(window, "readComparisonDraws", () => draws);
  });
  await page.goto("/tests/comparison-browser/index.html?triangles=250000&adaptive");
  const hosts = page.getByTestId("surface-viewer-canvas-host");
  for (const host of [hosts.first(), hosts.last()]) {
    await expect(host).toHaveAttribute("data-comparison-ready", "true");
    await expect(host).toHaveAttribute("data-comparison-triangles", "250000");
  }
  const counts = await page.evaluate(async () => {
    const read: () => number = Reflect.get(window, "readComparisonDraws");
    await new Promise(resolve => setTimeout(resolve, 200));
    const before = read();
    for (let i = 0; i < 6; i++) {
      window.dispatchEvent(new Event("resize"));
      await new Promise(requestAnimationFrame);
    }
    await new Promise(resolve => setTimeout(resolve, 180));
    return { before, after: read() };
  });
  await info.attach("WebGL indexed draw counts", { body: JSON.stringify(counts), contentType: "application/json" });
  expect(counts.before).toBeGreaterThan(0);
  expect(counts.after - counts.before).toBe(0);
});
