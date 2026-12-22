import { test, expect, type Page } from "@playwright/test";
async function openStudy(page: Page) {
  await page.addInitScript(() =>
    localStorage.setItem("math3d.computeEngines.firstLaunchSeen", "1"),
  );
  await page.goto("/");
  await page.getByTestId("workspace-nav-graphs").click();
  const g = page.getByTestId("graphs-workspace");
  await g.getByLabel("Graph toolstrip").selectOption("Panel");
  await g.getByRole("button", { name: "Study · Sections" }).click();
  const dialog = page.getByRole("dialog", { name: "Linked sections" });
  await dialog.getByText("Arbitrary plane sections", { exact: true }).click();
  return dialog.getByRole("region", { name: "Plane study" });
}
test("MK-I126–129 inspect an adaptive torus profile and jump across a change", async ({
  page,
}) => {
  const p = await openStudy(page);
  await p.getByText("Vertical cut", { exact: true }).click();
  await p.getByText("Volume from parallel sections", { exact: true }).click();
  await p.getByLabel("Slab count").selectOption("16");
  await p.getByLabel("Adaptive refinement").check();
  await p.getByLabel("Evaluation budget").selectOption("48");
  await p.getByRole("button", { name: "Estimate volume" }).click();
  const r = p.getByRole("region", { name: "Volume comparison" });
  await expect(r).toContainText("48 of 48 evaluations");
  await expect(r).toContainText("Seed (16 slabs)");
  const details = r.getByRole("region", { name: "Refinement details" });
  await details.getByText(/Remaining intervals \(/).click();
  const row = details
    .getByRole("listitem")
    .filter({ hasText: "Topology change" })
    .first();
  const buttons = row.getByRole("button");
  await buttons.first().click();
  const before = await p.getByLabel("Plane distance").inputValue();
  await buttons.last().click();
  await expect(p.getByLabel("Plane distance")).not.toHaveValue(before);
  await p.getByLabel("Normal y").fill("0.5");
  await expect(r).toHaveCount(0);
});
import { readFile } from "node:fs/promises";
test("GUX-55–60 compare seed and refined Graph profiles then replay transitions offline", async ({
  page,
  browser,
}) => {
  const p = await openStudy(page);
  await p.getByText("Vertical cut", { exact: true }).click();
  await p.getByText("Volume from parallel sections", { exact: true }).click();
  await p.getByLabel("Slab count").selectOption("16");
  await p.getByLabel("Adaptive refinement").check();
  await p.getByLabel("Evaluation budget").selectOption("48");
  await p.getByLabel("Area threshold").selectOption("0.25");
  await p.getByRole("button", { name: "Estimate volume" }).click();
  const r = p.getByRole("region", { name: "Volume comparison" });
  await expect(r.getByTestId("seed-sample")).toHaveCount(16);
  await expect(r.getByTestId("topology-bracket").first()).toBeVisible();
  await r.getByLabel(/Show seed samples/).uncheck();
  await expect(r.getByTestId("seed-sample")).toHaveCount(0);
  await r.getByRole("button", { name: "Next transition" }).click();
  await expect(r).toContainText("Seed contribution");
  await r.getByText(/Remaining intervals \(/).click();
  await r.getByLabel("Transitions only").check();
  const list = r.getByRole("list", { name: "Remaining intervals" });
  await expect(list).toContainText("Topology change");
  await expect(list).not.toContainText("Area change");
  await r.getByRole("button", { name: "Plot seed in Graph" }).click();
  await expect(r).toContainText("Seed profile added");
  await r.getByRole("button", { name: "Plot profile in Graph" }).click();
  await expect(r).toContainText("Area (u²) added to Graph");
  await r.getByLabel("Profile quantity").selectOption("cumulative");
  const download = page.waitForEvent("download");
  await r.getByRole("button", { name: "Save volume profile" }).click();
  const raw = await readFile(await (await download).path(), "utf8");
  const save = JSON.parse(raw);
  expect(save.report.initial.slabs).toBe(16);
  const next = await browser.newPage({
    baseURL: new URL(page.url()).origin,
    viewport: { width: 412, height: 846 },
  });
  try {
    const q = await openStudy(next);
    await q.getByText("Volume from parallel sections", { exact: true }).click();
    await next.context().setOffline(true);
    const send = (source: string) =>
      q
        .getByLabel("Reopen volume profile")
        .setInputFiles({
          name: "adaptive.json",
          mimeType: "application/json",
          buffer: Buffer.from(source),
        });
    await send(raw);
    await expect(q.getByLabel("Adaptive refinement")).toBeChecked();
    await expect(q.getByLabel("Slab count")).toHaveValue("16");
    await expect(q.getByLabel("Area threshold")).toHaveValue("0.25");
    await expect(q.getByLabel("Evaluation budget")).toHaveValue("48");
    await expect(q.getByLabel("Selected slab", { exact: true })).toHaveValue(
      String(save.index + 1),
    );
    await expect(q.getByLabel("Profile quantity")).toHaveValue("cumulative");
    save.report.splits[0].distance += 0.1;
    await send(JSON.stringify(save));
    await expect(q).toContainText("Saved measurements differ");
    await expect(q.getByLabel("Selected slab", { exact: true })).toHaveValue(
      String(save.index + 1),
    );
  } finally {
    await next.close();
  }
});
