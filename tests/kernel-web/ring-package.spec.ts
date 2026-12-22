import { readFile } from "node:fs/promises";
import { test, expect, type Page } from "@playwright/test";
async function open(page: Page) {
  await page.addInitScript(() =>
    localStorage.setItem("math3d.computeEngines.firstLaunchSeen", "1"),
  );
  await page.goto("/");
  await page.getByTestId("workspace-nav-graphs").click();
  return dialog(page);
}
async function dialog(page: Page) {
  const g = page.getByTestId("graphs-workspace");
  await g.getByLabel("Graph toolstrip").selectOption("Panel");
  await g.getByRole("button", { name: "Study · Sections" }).click();
  return page.getByRole("dialog", { name: "Linked sections" });
}

const summary = "Ring study with Surface and Mesh";
test("GUX-37–42 transfer two cuts into a clean project library and recheck saved mesh bytes", async ({
  page,
  browser,
}) => {
  const d = await open(page);
  const add = d.getByText("Add to Graph", { exact: true });
  await add.click();
  await d.getByLabel("Section h", { exact: true }).fill("0");
  await add.click();
  await d.getByText(summary, { exact: true }).click();
  await d.getByText("Prepare mesh package").click();
  const review = d.getByLabel("Mesh package review");
  await expect(review).toContainText("6 documents");
  const measurements = await review.getByLabel("Saved mesh areas").innerText();
  expect(measurements).not.toContain("unresolved");
  const file = page.waitForEvent("download");
  await d.getByText("Export mesh package").click();
  const path = await (await file).path();
  const other = await browser.newPage({ baseURL: new URL(page.url()).origin });
  try {
    const requests: string[] = [];
    other.on("request", (r) => {
      if (/\/(sage|wolfram)(\/|$)/i.test(new URL(r.url()).pathname))
        requests.push(r.url());
    });
    const copy = await open(other);
    await copy.getByText(summary, { exact: true }).click();
    const input = copy.getByLabel("Review mesh package");
    await input.setInputFiles({
      name: "broken.json",
      mimeType: "application/json",
      buffer: Buffer.from("{}"),
    });
    await expect(copy).toContainText("Unsupported project package");
    await expect(copy.getByLabel("Mesh package review")).toHaveCount(0);
    await input.setInputFiles(path);
    await expect(copy.getByLabel("Mesh package review")).toContainText(
      "6 documents",
    );
    await copy.getByText("Save package in Projects").click();
    await expect(copy).toContainText("Mesh package saved in Projects Gallery");
    await copy.getByText("Save package in Projects").click();
    await expect(copy).toContainText("This project already exists");
    await other.reload();
    await other.getByTestId("projects-toggle").click();
    const panel = other.getByTestId("project-explorer-panel");
    await panel.getByRole("button", { name: /Open Section mesh/ }).click();
    await expect(panel).toHaveAttribute("aria-label", "Open project");
    await other.getByTestId("workspace-nav-graphs").click();
    const restored = await dialog(other);
    await expect(restored).toContainText("Study dependencies · 2");
    await other.setViewportSize({ width: 412, height: 846 });
    await other.context().setOffline(true);
    await restored.getByText(summary, { exact: true }).click();
    await restored.getByText("Recheck stored mesh").click();
    await expect(restored).toContainText("Rechecked stored mesh buffers");
    expect(await restored.getByLabel("Saved mesh areas").innerText()).toEqual(
      measurements,
    );

    // Drop only this snapshot's archive in the isolated import context.
    // Neither the open Graph nor its last measurement can stand in for bytes.
    const { project } = JSON.parse(await readFile(path, "utf8"));
    await other.evaluate((id: string) => {
      return new Promise<void>((resolve, reject) => {
        const request = indexedDB.open("math3d.project-resources.v1");
        request.onerror = () => reject(request.error);
        request.onsuccess = () => {
          const db = request.result;
          const tx = db.transaction("projects", "readwrite");
          tx.oncomplete = () => resolve();
          tx.onabort = () => reject(tx.error);
          tx.objectStore("projects").delete(id);
          db.close();
        };
      });
    }, project.identity.id);
    await restored.getByText("Recheck stored mesh").click();
    await expect(restored).toContainText(
      "Required source sidecars are missing or unverified",
    );
    await expect(restored.getByLabel("Mesh package review")).toHaveCount(0);
    await expect(restored.getByLabel("Saved mesh areas")).toHaveCount(0);
    expect(requests).toEqual([]);
  } finally {
    await other.close();
  }
});
