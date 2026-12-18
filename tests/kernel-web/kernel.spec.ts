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
