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
import { readFile } from "node:fs/promises";
test("GUX-49–54 plot and replay a verified volume profile offline", async ({
  page,
  browser,
}) => {
  const p = await openStudy(page);
  await p.getByText("Equator", { exact: true }).click();
  await p.getByText("Volume from parallel sections", { exact: true }).click();
  await p.getByLabel("Slab count").selectOption("16");
  await p.getByRole("button", { name: "Estimate volume" }).click();
  const r = p.getByRole("region", { name: "Volume comparison" });
  await expect(r).toContainText("59.21763");
  const slider = r.getByLabel("Selected slab", { exact: true });
  await slider.press("End");
  await expect(p.getByLabel("Plane distance")).toHaveValue("0.9375");
  await slider.press("Home");
  await expect(slider).toHaveValue("1");
  await r.getByRole("button", { name: "Largest sampled area" }).click();
  await expect(slider).toHaveValue(/^(8|9)$/);
  await r.getByLabel("Profile quantity").selectOption("cumulative");
  await slider.fill("5");
  const save = async (name: string) => {
    const download = page.waitForEvent("download");
    await r.getByRole("button", { name }).click();
    return readFile(await (await download).path(), "utf8");
  };
  const csv = await save("Export profile CSV");
  expect(csv.trim().split("\n")).toHaveLength(17);
  const raw = await save("Save volume profile");
  const saved = JSON.parse(raw);
  expect(Number(csv.trim().split(",").at(-1))).toEqual(saved.report.volume);
  await r.getByRole("button", { name: "Plot profile in Graph" }).click();
  await expect(r).toContainText("added to Graph as a snapshot");
  const next = await browser.newPage({
    baseURL: new URL(page.url()).origin,
    viewport: { width: 412, height: 846 },
  });
  try {
    const q = await openStudy(next);
    await q.getByText("Volume from parallel sections", { exact: true }).click();
    await next.context().setOffline(true);
    const input = q.getByLabel("Reopen volume profile");
    const send = (content: string) =>
      input.setInputFiles({
        name: "volume.json",
        mimeType: "application/json",
        buffer: Buffer.from(content),
      });
    await send(raw);
    await expect(q.getByLabel("Profile quantity")).toHaveValue("cumulative");
    await expect(q.getByLabel("Selected slab", { exact: true })).toHaveValue(
      "5",
    );
    await expect(q.getByLabel("Plane distance")).toHaveValue("-0.4375");
    saved.report.volume = 0;
    await send(JSON.stringify(saved));
    await expect(q).toContainText("Saved measurements differ");
    await expect(q.getByLabel("Selected slab", { exact: true })).toHaveValue(
      "5",
    );
    await q.getByLabel("Selected slab", { exact: true }).press("ArrowRight");
    await expect(q.getByLabel("Plane distance")).toHaveValue("-0.3125");
  } finally {
    await next.close();
  }
});
