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

test("Channel controls update measurement and decision probabilities and save the study",async({page},info)=>{
  await page.goto("/?lab=density");
  const panel=page.getByRole("article",{name:"Quantum channel explorer"});
  await panel.getByRole("combobox",{name:"Channel",exact:true}).selectOption("relaxation");
  await panel.getByLabel("Target qubit").selectOption("1");
  await panel.getByRole("slider",{name:"Channel strength"}).press("End");
  await expect(panel).toContainText("⟨Z⟩ = 1");
  await expect(panel).toContainText("No resolved outcome");
  await panel.getByRole("button",{name:"Measure X"}).click();
  await expect(panel).toContainText("⟨X⟩ = 0");
  await panel.getByRole("slider",{name:"Channel strength"}).press("Home");
  await expect(panel).toContainText("Success probability0.5");
  await panel.getByRole("button",{name:"Save channel study"}).click();
  await expect(panel.getByRole("status")).toContainText("Saved to history");
  await panel.getByRole("slider",{name:"Channel strength"}).press("End");
  await expect(panel.getByRole("status")).toHaveCount(0);
  await panel.screenshot({path:info.outputPath("channel-study.png")});
});

test("Engine diagnostics record validated comparisons and replay the actual engine",async({page},info)=>{
  await page.goto("/?lab=density");
  await page.getByRole("button",{name:"Explore architecture"}).click();
  await page.getByRole("button",{name:"Engine diagnostics"}).click();
  const panel=page.getByRole("region",{name:"Reference routing"});
  const replay=panel.getByRole("button",{name:"Replay pinned"});
  await expect(replay).toBeDisabled();
  for(let n=1;n<=3;n++){
    await page.getByRole("button",{name:"Compare available engines"}).click();
    await expect(panel).toContainText("native "+n+"/3");
  }
  await panel.getByRole("button",{name:"Run new route"}).click();
  await expect(panel.getByRole("status")).toContainText("final engine native");
  const parent=(await panel.getByRole("status").innerText()).match(/job-[a-f0-9-]+/)![0];
  await replay.click();
  await expect(panel.getByRole("status")).toContainText("replay of "+parent);
  await expect(panel.getByRole("list",{name:"Latest attempts"})).not.toContainText(parent);
  await panel.screenshot({path:info.outputPath("reference-route.png")});
  await page.getByRole("combobox",{name:"Demonstration",exact:true}).selectOption("1");
  await expect(replay).toBeDisabled();
});
