import {expect,test} from "@playwright/test";
test("web Native API and saved torus replay",async({page})=>{
  await page.addInitScript(()=>localStorage.setItem("math3d.computeEngines.firstLaunchSeen","1"));
  await page.goto("/");
  async function lab(){
    await page.getByTestId("kernel-workspace-toggle").click();
    await page.getByTestId("kernel-open-lab").click();
  }
  await lab();
  await page.getByRole("button",{name:"API & CLI",exact:true}).click();
  const api=page.getByRole("region",{name:"API and CLI explorer"});
  await api.getByRole("button",{name:"Run API request"}).click();
  await expect(api.getByRole("status")).toContainText("proven");
  await page.getByRole("button",{name:"Journey builder",exact:true}).click();
  const journey=page.getByRole("region",{name:"Scientific journey",exact:true});
  await journey.getByRole("button",{name:"Torus example"}).click();
  await journey.getByRole("button",{name:"Run journey"}).click();
  await expect(journey).toContainText("numerical-agreement");
  await expect(journey.getByRole("img",{name:"Torus parameter map"})).toBeVisible();
  await journey.getByRole("button",{name:"Save journey"}).click();
  await expect(journey).toContainText("Journey saved locally");
  await page.reload();
  // Reload restores the explorer from its URL above the workspace toggle.
  const explorer=page.getByTestId("architecture-explorer-panel");
  await expect(explorer).toBeVisible();
  await explorer.getByRole("button",{name:"Close architecture",exact:true}).click();
  await expect(explorer).toHaveCount(0);
  await lab();
  await page.getByRole("button",{name:"Reproducibility",exact:true}).click();
  const dashboard=page.getByRole("region",{name:"Reproducibility dashboard"});
  await dashboard.getByRole("button",{name:"Replay receipt"}).click();
  await expect(dashboard).toContainText("Replay matched");
});

test("notebook updates a dependent proof and replays its project",async({page})=>{
  await page.addInitScript(()=>localStorage.setItem("math3d.computeEngines.firstLaunchSeen","1"));
  await page.goto("/");
  await page.getByTestId("kernel-workspace-toggle").click();
  await page.getByTestId("kernel-open-lab").click();
  await page.getByRole("button",{name:"Notebook",exact:true}).click();
  const book=page.getByRole("region",{name:"Symbolic notebook"});
  const derivative=book.getByRole("article",{name:"Cell 2"});
  await expect(derivative.locator("output")).toHaveText("3*x^2-3");
  await book.getByLabel("Parameter a",{exact:true}).press("ArrowRight");
  await expect(derivative.locator("output")).toHaveText("3*x^2-4");
  await expect(book.getByRole("img",{name:"Profile extrusion"})).toBeVisible();
  await derivative.getByText("Explore proof and derivation").click();
  await derivative.getByLabel("Proposed result",{exact:true}).fill("3*x^2-4");
  await derivative.getByRole("button",{name:"Check identity"}).click();
  await expect(derivative).toContainText("Identity proven");
  await book.getByRole("button",{name:"Save notebook"}).click();
  await expect(book).toContainText("Notebook saved locally");
  await book.getByLabel("Formula 1",{exact:true}).fill("d");
  await expect(book).toContainText("Cycle");
  await expect(derivative.locator("output")).toHaveCount(0);
  await book.getByRole("button",{name:"Reopen notebook"}).click();
  await expect(book).toContainText("Replay matched");
  await expect(derivative.locator("output")).toHaveText("3*x^2-4");

  // Round-trip a separate file so local storage cannot satisfy this check.
  await book.getByLabel("Plot cell").selectOption("1");
  const download=page.waitForEvent("download");
  await book.getByRole("button",{name:"Export Math3D project"}).click();
  const project=await download;
  expect(project.suggestedFilename()).toBe("notebook.resources.math3d.project.json");
  const file=await project.path();
  if(!file) throw Error("Notebook project download failed");
  const first=book.getByRole("article",{name:"Cell 1",exact:true});
  const input=first.getByRole("textbox",{name:"Formula 1",exact:true});
  await input.selectText();
  await first.getByRole("button",{name:"b",exact:true}).click();
  await expect(input).toHaveValue("b");
  await expect(derivative.locator("output")).toHaveText("0");
  await book.getByLabel("Plot cell").selectOption("0");
  await book.getByLabel("Open notebook project").setInputFiles(file);
  await expect(book).toContainText("Replay matched");
  await expect(book.getByLabel("Plot cell")).toHaveValue("1");
  await expect(derivative.locator("output")).toHaveText("3*x^2-4");
});
