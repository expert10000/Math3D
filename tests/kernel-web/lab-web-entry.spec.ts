import {expect,test} from "@playwright/test";

test("WebGL-free startup and direct links retain working Density and Architecture views",async({page},info)=>{
  await page.addInitScript(()=>{
    const original=HTMLCanvasElement.prototype.getContext;
    Object.defineProperty(HTMLCanvasElement.prototype,"getContext",{value:function(kind:string,...options:unknown[]){
      return kind.includes("webgl")?null:Reflect.apply(original,this,[kind,...options]);
    }});
  });
  await page.goto("/");
  await expect(page.getByText(/^WebGL 2 is unavailable/)).toBeVisible();
  await page.getByRole("button",{name:"Density",exact:true}).click();
  await expect(page.getByRole("article",{name:"Entanglement witness"})).toContainText("Entangled");
  await page.goto("/?lab=density");
  await expect(page.getByRole("button",{name:"Density",exact:true})).toHaveAttribute("aria-pressed","true");
  await page.screenshot({path:info.outputPath("density.png")});
  await page.getByRole("button",{name:"Explore architecture"}).click();
  await page.getByRole("button",{name:"Quantum checks"}).click();
  await expect(page.getByText(/224 real values/)).toBeVisible();
  await page.screenshot({path:info.outputPath("quantum-checks.png")});
  await page.getByRole("button",{name:"Open Spectral example"}).click();
  await expect(page.getByRole("region",{name:"Spectral laboratory"})).toBeVisible();
  await page.setViewportSize({width:412,height:850});
  await page.goto("/?lab=density");
  const lab=page.getByRole("region",{name:"Density laboratory"});
  await expect(lab).toBeVisible();
  expect(await lab.evaluate(node=>node.scrollWidth-node.clientWidth)).toBeLessThanOrEqual(1);
  await page.screenshot({path:info.outputPath("density-mobile.png")});
});
