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

test("Process inspection links Choi rank, Bloch probes and channel order",async({page},info)=>{
  await page.goto("/?lab=density");
  const channel=page.getByRole("article",{name:"Quantum channel explorer"});
  await channel.getByRole("combobox",{name:"Channel",exact:true}).selectOption("relaxation");
  await channel.getByRole("slider",{name:"Channel strength"}).press("End");
  const study=channel.getByRole("region",{name:"Channel properties"});
  await study.getByRole("button",{name:"Inspect channel"}).click();
  await expect(study).toContainText("Unitality error0.5");
  await study.getByRole("button",{name:"−Y",exact:true}).click();
  await expect(study).toContainText("Output for −Y · (0, 0, 1)");
  await study.getByRole("button",{name:"X–Y",exact:true}).click();
  await expect(study.getByRole("img",{name:"Bloch projection on XY"})).toBeVisible();
  await study.getByRole("combobox",{name:"Second channel"}).selectOption("depolarization");
  await study.getByRole("slider",{name:"Second strength"}).press("End");
  await expect(study).toContainText("Largest trace distance after reversing the two steps · 0.5");
  await expect(study).toContainText("Output for −Y · (0, 0, 0)");
  await study.getByRole("button",{name:"Save process study"}).click();
  await expect(study.getByRole("status")).toContainText("Saved to history");
  await study.getByRole("slider",{name:"Second strength"}).press("Home");
  await expect(study.getByRole("status")).toHaveCount(0);
  await channel.getByRole("slider",{name:"Channel strength"}).press("Home");
  await expect(study).toContainText("Average fidelity to identity1");
  await study.screenshot({path:info.outputPath("process-study.png")});
});

test("Tomography reconstructs counts, reports projection and keeps edited measurements",async({page},info)=>{
  await page.goto("/?lab=density");
  const panel=page.getByRole("region",{name:"Qubit tomography",exact:true});
  const toggle=panel.getByRole("button",{name:"Qubit tomography",exact:true});
  await toggle.click();
  const counts=panel.getByRole("table",{name:"Pauli outcome counts"});
  const seed=panel.getByRole("spinbutton",{name:"Seed"});
  const original=await counts.innerText();
  await panel.getByRole("button",{name:"Next sample"}).click();
  await expect(seed).toHaveValue("43");
  expect(await counts.innerText()).not.toBe(original);
  await seed.fill("42");
  await expect.poll(()=>counts.innerText()).toBe(original);
  await expect(panel).toContainText("Squared fidelity");
  await panel.getByRole("button",{name:"Enter counts"}).click();
  for(const axis of ["X","Y","Z"]){
    await panel.getByRole("spinbutton",{name:axis+" plus"}).fill("100");
    await panel.getByRole("spinbutton",{name:axis+" minus"}).fill("0");
  }
  await expect(panel).toContainText("Outside the Bloch sphere");
  await expect(panel).not.toContainText("Squared fidelity");
  const save=panel.getByRole("button",{name:"Save tomography"});
  await save.click();
  await expect(panel.getByRole("status")).toContainText("Saved to history");
  await panel.getByRole("combobox",{name:"Confidence level"}).selectOption("0.99");
  await expect(panel.getByRole("status")).toHaveCount(0);
  const plus=panel.getByRole("spinbutton",{name:"Y plus"});
  await plus.fill("");
  await expect(panel.getByRole("alert")).toContainText("Y counts");
  await expect(save).toHaveCount(0);
  await plus.fill("70");
  await panel.getByRole("spinbutton",{name:"Y minus"}).fill("30");
  await toggle.click();
  await toggle.click();
  await expect(plus).toHaveValue("70");
  await expect(panel.getByRole("table",{name:"Simultaneous Pauli intervals"})).toBeVisible();
  await panel.screenshot({path:info.outputPath("tomography.png")});
  await page.setViewportSize({width:412,height:850});
  expect(await panel.evaluate(node=>node.scrollWidth-node.clientWidth)).toBeLessThanOrEqual(1);
});

test("Pair tomography recovers joint correlations and separates sampling uncertainty from fitted negativity",async({page},info)=>{
  await page.setViewportSize({width:1440,height:1200});
  await page.goto("/?lab=density");
  const pair=page.getByRole("region",{name:"Two-qubit tomography",exact:true});
  await pair.getByRole("button",{name:"Two-qubit tomography",exact:true}).click();
  await expect(pair).toContainText("Entanglement supported at 95%");
  const shots=pair.getByRole("spinbutton",{name:"Shots per setting"});
  await shots.fill("16");
  await expect(pair).toContainText("Inconclusive");
  await shots.fill("4096");
  const xy=pair.getByRole("button",{name:"Inspect XY",exact:true});
  await xy.click();
  await expect(xy).toHaveAttribute("aria-pressed","true");
  // A selected heatmap cell keeps its pale tint, so it needs the regular
  // table foreground instead of the white text used on solid buttons.
  await expect(xy).toHaveCSS("color",await xy.evaluate(node=>getComputedStyle(node.parentElement!).color));
  await expect(pair).toContainText("XY · 4096 shots");
  await pair.getByRole("button",{name:"Raw inversion"}).click();
  await expect(pair.getByRole("button",{name:"Raw inversion"})).toHaveAttribute("aria-pressed","true");
  const physical=pair.getByRole("button",{name:"Physical fit",exact:true});
  await physical.click();
  await expect(physical).toHaveAttribute("aria-pressed","true");
  await pair.evaluate(node=>node.scrollIntoView({block:"center"}));
  await pair.screenshot({path:info.outputPath("pair-tomography.png")});
  await pair.getByRole("button",{name:"Enter joint counts"}).click();
  await expect(pair).not.toContainText("Simulation error");
  const entry=pair.getByRole("spinbutton",{name:"XY ++",exact:true});
  await entry.fill("");
  await expect(pair.getByRole("alert")).toContainText("XY needs");
  const save=pair.getByRole("button",{name:"Save pair study"});
  await expect(save).toHaveCount(0);
  await entry.fill("5");
  await save.click();
  await expect(pair.getByRole("status")).toContainText("Saved to history");
  await pair.getByRole("combobox",{name:"Pair confidence"}).selectOption("0.99");
  await expect(pair.getByRole("status")).toHaveCount(0);
  await page.setViewportSize({width:412,height:850});
  expect(await pair.evaluate(node=>node.scrollWidth-node.clientWidth)).toBeLessThanOrEqual(1);
  await pair.getByRole("button",{name:"Simulate pairs"}).click();
  await pair.getByRole("combobox",{name:"Ordered pair"}).selectOption("1");
  await expect(pair).toContainText("Simulation error");
  await page.getByRole("button",{name:"Qubit × qutrit",exact:true}).click();
  await expect(pair).toHaveCount(0);
});

test("Bell explorer links axes, white noise, native command results and fitted pairs",async({page},info)=>{
  await page.setViewportSize({width:1440,height:1200});
  await page.goto("/?lab=density");
  const bell=page.getByRole("region",{name:"Bell inequality explorer",exact:true});
  await bell.getByRole("button",{name:"Bell inequality explorer"}).click();
  await expect(bell).toContainText("Predicted CHSH violation");
  await expect(bell.getByRole("img",{name:/Bloch sphere/})).toHaveCount(2);
  const run=bell.getByRole("button",{name:"Run native command"});
  await run.click();
  const result=bell.locator("output");
  await expect(result).toContainText("2.828427");
  await bell.getByRole("button",{name:"Parallel Z and X"}).click();
  await expect(result).toHaveCount(0);
  await expect(bell).toContainText("Try optimal settings");
  await bell.getByRole("slider",{name:"A polar",exact:true}).press("End");
  await expect(bell).toContainText("polar 180°");
  await bell.getByRole("button",{name:"Optimal settings"}).click();
  await bell.getByRole("button",{name:"50% noise"}).click();
  await expect(bell).toContainText("Entangled without CHSH violation");
  await bell.getByRole("textbox",{name:"Bell command"}).fill("M3DConcurrence[rho]");
  await run.click();
  expect(Number(await result.textContent())).toBeCloseTo(.25,10);
  await bell.screenshot({path:info.outputPath("bell-explorer.png")});
  await bell.getByRole("button",{name:"Save Bell study"}).click();
  await expect(bell).toContainText("Saved to history");
  await bell.getByRole("button",{name:"Fully mixed"}).click();
  await expect(bell).not.toContainText("Saved to history");
  await expect(bell).toContainText("Consistent with separability");
  await page.setViewportSize({width:412,height:850});
  expect(await bell.evaluate(node=>node.scrollWidth-node.clientWidth)).toBeLessThanOrEqual(1);
  await page.getByRole("button",{name:"Two-qubit tomography",exact:true}).click();
  await page.getByRole("button",{name:"Bell predictions from physical fit"}).click();
  await expect(page.getByText(/Physical fit from joint counts/)).toBeVisible();
});
