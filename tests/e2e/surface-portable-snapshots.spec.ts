import { createHash } from "node:crypto";
import { mkdir, readFile } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";
import { closeSurfaceApp, launchSurfaceApp, openParametricSurface, selectSurfaceFamily, type LaunchedSurfaceApp } from "./helpers/surfaceAppHarness";
import { readSurfaceSnapshotFixtures, SURFACE_WORKSPACE_KEY } from "./helpers/surfaceSnapshots";

const digest = (text: string) => `sha256:${createHash("sha256").update(text, "utf8").digest("hex")}`;
const references = (page: Page) => page.evaluate(key => JSON.parse(localStorage.getItem(key)!).savedResults as Array<{
  id: string; kind: string; label: string; snapshot?: string; snapshotArtifact?: { id: string; byteLength: number } }>, SURFACE_WORKSPACE_KEY);
async function exportsOn(page: Page) {
  await page.evaluate(() => {
    const blobs = new Map<string, Blob>(), create = URL.createObjectURL.bind(URL), click = HTMLAnchorElement.prototype.click;
    URL.createObjectURL = (blob: Blob | MediaSource) => { const url = create(blob); if (blob instanceof Blob) blobs.set(url, blob); return url; };
    HTMLAnchorElement.prototype.click = function (this: HTMLAnchorElement) {
      if (this.download.startsWith("surface-snapshot-")) void blobs.get(this.href)!.text().then(text => { (window as any).snapshotExport = { text, name: this.download }; });
      else click.call(this);
    };
  });
}
async function exported(page: Page, portable: boolean) {
  await page.evaluate(() => { (window as any).snapshotExport = null; });
  await page.getByTestId("surface-saved-snapshot").getByRole("button", { name: portable ? "Export portable snapshot" : "Export exact snapshot JSON", exact: true }).click();
  await expect.poll(() => page.evaluate(() => (window as any).snapshotExport?.text?.length ?? 0)).toBeGreaterThan(0);
  return page.evaluate(() => (window as any).snapshotExport.text as string);
}
async function importFile(page: Page, text: string, name = "snapshot.json") {
  await page.getByLabel("Import Surface snapshot", { exact: true }).setInputFiles({ name, mimeType: "application/json", buffer: Buffer.from(text, "utf8") });
  await expect(page.getByTestId("surface-snapshot-storage-busy")).toHaveCount(0);
}
async function implicitAnalysis(page: Page) {
  await selectSurfaceFamily(page, "implicit");
  await page.getByRole("button", { name: /^Edit custom f\(x,y,z\)$/i }).first().click();
  const tabs = page.getByRole("button", { name: /^Show Scene\/Object tabs$/i }).first();
  if (await tabs.isVisible()) await tabs.click();
  await page.getByTestId("surfaces-left-tab-analysis").click();
  await page.getByTestId("surface-saved-results").locator("summary").click();
}

async function damageArtifacts(page: Page, ids: string[]) {
  await page.evaluate(async ids => {
    const request = indexedDB.open("math3d.surface-snapshot-artifacts.v1");
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    try {
      await new Promise<void>((resolve, reject) => {
        const transaction = db.transaction("snapshots", "readwrite");
        const artifacts = transaction.objectStore("snapshots");
        for (const id of ids) {
          const artifact = artifacts.get(id);
          artifact.onsuccess = () => {
            const record = artifact.result;
            record.bytes[0] ^= 1; // Keep the same byte length so inspection must check SHA-256.
            artifacts.put(record);
          };
        }
        transaction.oncomplete = () => resolve();
        transaction.onabort = () => reject(transaction.error);
      });
    } finally { db.close(); }
  }, ids);
}

async function repairState(page: Page, referenceId: string) {
  const disk = await page.evaluate(async id => {
    const request = indexedDB.open("math3d.surface-snapshot-artifacts.v1");
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    try {
      return await new Promise<{ checkpoint: unknown; artifacts: Array<{ id: string; bytes: number[] }> }>((resolve, reject) => {
        const transaction = db.transaction(["snapshots", "references"], "readonly");
        const artifacts = transaction.objectStore("snapshots").getAll();
        const checkpoint = transaction.objectStore("references").get(id);
        transaction.oncomplete = () => resolve({
          checkpoint: checkpoint.result,
          artifacts: artifacts.result.map(record => ({ id: record.id, bytes: Array.from(record.bytes) })),
        });
        transaction.onabort = () => reject(transaction.error);
      });
    } finally { db.close(); }
  }, referenceId);
  return {
    checkpoint: disk.checkpoint,
    hashes: Object.fromEntries(disk.artifacts.map(({ id, bytes }) =>
      [id, `sha256:${createHash("sha256").update(Buffer.from(bytes)).digest("hex")}`])),
  };
}

async function observeVersionInspection(page: Page) {
  await page.evaluate(key => {
    const calls = { workers: 0, writes: 0 };
    Reflect.set(window, "surfaceVersionInspectionCalls", calls);
    window.Worker = new Proxy(Worker, { construct(target, args, newTarget) {
      calls.workers++;
      return Reflect.construct(target, args, newTarget);
    } });
    const transaction = IDBDatabase.prototype.transaction;
    IDBDatabase.prototype.transaction = function (...args: Parameters<typeof transaction>) {
      if (this.name === "math3d.surface-snapshot-artifacts.v1" && args[1] === "readwrite") calls.writes++;
      return transaction.apply(this, args);
    };
    const setItem = Storage.prototype.setItem;
    Storage.prototype.setItem = function (name, value) {
      if (this === localStorage && name === key) calls.writes++;
      return setItem.call(this, name, value);
    };
  }, SURFACE_WORKSPACE_KEY);
  return () => page.evaluate(() => Reflect.get(window, "surfaceVersionInspectionCalls") as { workers: number; writes: number });
}

test("Surface opens exact retained versions read-only and rejects a replaced slot during verification", async () => {
  test.setTimeout(180_000);
  let ctx: LaunchedSurfaceApp | null = null;
  try {
    ctx = await launchSurfaceApp();
    await openParametricSurface(ctx.page);
    await ctx.page.getByTestId("surfaces-left-tab-analysis").click();
    await ctx.page.getByTestId("surface-analysis-preset-local-frame").click();
    const save = async (angle: string) => {
      await ctx!.page.getByTestId("surface-probe-angle").fill(angle);
      await ctx!.page.getByTestId("surface-local-probe-result").getByRole("button", { name: "Pin probe", exact: true }).click();
      await expect(ctx!.page.getByTestId("surface-saved-result-message")).toContainText("Exact Surface snapshot saved");
      return (await readSurfaceSnapshotFixtures(ctx!.page))[0];
    };
    const replacement = await save("91");
    const replacementCheckpoint = (await repairState(ctx.page, replacement.id)).checkpoint as { current: unknown };
    const previous = await save("31");
    const latest = await save("63");
    expect(new Set([replacement.id, previous.id, latest.id]).size).toBe(1);

    const profile = ctx.profileDir;
    const reopen = async () => {
      await ctx!.app.close();
      ctx = await launchSurfaceApp({}, profile);
      await implicitAnalysis(ctx.page);
      await ctx.page.getByRole("button", { name: "Back up versions", exact: true }).click();
      await expect(ctx.page.getByTestId("surface-snapshot-backup-previous")).toBeVisible();
      return ctx.page;
    };

    let page = await reopen();
    const versionRow = (slot: "latest" | "previous") => page.getByTestId(`surface-snapshot-backup-${slot}`);
    const inspect = (slot: "latest" | "previous") => versionRow(slot).getByRole("button", { name: "Inspect this version", exact: true }).click();
    const expectVersion = async (slot: "latest" | "previous", expected: typeof latest, angle: string) => {
      await inspect(slot);
      const snapshot = page.getByTestId("surface-saved-snapshot");
      await expect(snapshot.getByTestId("surface-saved-probe-values")).toContainText(`Angle: ${angle}°`);
      const version = snapshot.getByTestId("surface-saved-snapshot-version");
      await expect(version).toContainText(slot === "latest" ? "Latest saved version" : "Previous saved version");
      await expect(version.locator("code")).toHaveText(expected.snapshotArtifact!.id.slice(7, 19));
      const updatedAt = JSON.parse(JSON.parse(expected.snapshot).body).result.updatedAt;
      await expect(version.locator("time")).toHaveAttribute("datetime", new Date(updatedAt).toISOString());
      await expect(version).toBeFocused();
    };
    const before = await repairState(page, latest.id);
    const beforeReferences = await references(page);
    const identity = await page.getByTestId("surface-analysis-contract-identity").innerText();
    const calls = await observeVersionInspection(page);
    await expectVersion("previous", previous, "31");
    await expectVersion("latest", latest, "63");
    expect(await calls()).toEqual({ workers: 0, writes: 0 });
    expect(await references(page)).toEqual(beforeReferences);
    expect(await repairState(page, latest.id)).toEqual(before);
    await expect(page.getByTestId("surface-analysis-contract-identity")).toHaveText(identity);

    await page.evaluate(expectedId => {
      const digest = crypto.subtle.digest.bind(crypto.subtle);
      crypto.subtle.digest = async (algorithm, bytes) => {
        const result = await digest(algorithm, bytes);
        const hex = Array.from(new Uint8Array(result), value => value.toString(16).padStart(2, "0")).join("");
        if (`sha256:${hex}` === expectedId) {
          crypto.subtle.digest = digest;
          await new Promise<void>(resolve => { Reflect.set(window, "resumeSurfaceVersionDigest", resolve); });
        }
        return result;
      };
    }, previous.snapshotArtifact!.id);
    await inspect("previous");
    await expect.poll(() => page.evaluate(() => typeof Reflect.get(window, "resumeSurfaceVersionDigest"))).toBe("function");
    // Simulate another window advancing the checkpoint while the old artifact's digest is pending.
    await page.evaluate(async ({ id, replacement }) => {
      const db = await new Promise<IDBDatabase>((resolve, reject) => {
        const request = indexedDB.open("math3d.surface-snapshot-artifacts.v1");
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
      try {
        await new Promise<void>((resolve, reject) => {
          const transaction = db.transaction("references", "readwrite");
          const store = transaction.objectStore("references");
          const request = store.get(id);
          request.onsuccess = () => store.put({ id, current: replacement, previous: request.result.current });
          transaction.oncomplete = () => resolve();
          transaction.onabort = () => reject(transaction.error);
        });
      } finally { db.close(); }
    }, { id: latest.id, replacement: replacementCheckpoint.current });
    const advanced = await repairState(page, latest.id);
    await page.evaluate(() => Reflect.get(window, "resumeSurfaceVersionDigest")());
    await expect(versionRow("previous").getByRole("alert")).toContainText("The saved versions changed");
    await expect(page.getByTestId("surface-saved-snapshot")).toHaveCount(0);
    expect(await calls()).toEqual({ workers: 0, writes: 1 }); // Only the simulated save wrote.
    expect(await repairState(page, latest.id)).toEqual(advanced);
    expect(await references(page)).toEqual(beforeReferences);

    page = await reopen();
    await damageArtifacts(page, [replacement.snapshotArtifact!.id]);
    const damaged = await repairState(page, latest.id);
    const damagedReferences = await references(page);
    const damagedIdentity = await page.getByTestId("surface-analysis-contract-identity").innerText();
    const damagedCalls = await observeVersionInspection(page);
    await inspect("latest");
    await expect(versionRow("latest").getByRole("alert")).toContainText("missing or corrupted");
    await expect(page.getByTestId("surface-saved-snapshot")).toHaveCount(0);
    await expectVersion("previous", latest, "63");
    expect(await damagedCalls()).toEqual({ workers: 0, writes: 0 });
    expect(await references(page)).toEqual(damagedReferences);
    expect(await repairState(page, latest.id)).toEqual(damaged);
    await expect(page.getByTestId("surface-analysis-contract-identity")).toHaveText(damagedIdentity);
  } finally { await closeSurfaceApp(ctx); }
});

test("Back up versions exports each verified Surface save and preserves both references", async () => {
  test.setTimeout(180_000);
  let ctx: LaunchedSurfaceApp | null = null;
  try {
    ctx = await launchSurfaceApp();
    await openParametricSurface(ctx.page);
    await ctx.page.getByTestId("surfaces-left-tab-analysis").click();
    await ctx.page.getByTestId("surface-analysis-preset-local-frame").click();
    const probe = ctx.page.getByTestId("surface-local-probe-result");
    const save = async (angle: string) => {
      await ctx!.page.getByTestId("surface-probe-angle").fill(angle);
      await probe.getByRole("button", { name: "Pin probe", exact: true }).click();
      await expect(ctx!.page.getByTestId("surface-saved-result-message")).toContainText("Exact Surface snapshot saved");
      return (await readSurfaceSnapshotFixtures(ctx!.page))[0];
    };
    const previous = await save("31");
    const latest = await save("63");
    expect(previous.id).toBe(latest.id);
    const before = await repairState(ctx.page, latest.id);
    const beforeReferences = await references(ctx.page);
    const identity = await ctx.page.getByTestId("surface-analysis-contract-identity").innerText();

    await ctx.page.getByTestId("surface-saved-results").locator("summary").click();
    const row = ctx.page.getByTestId("surface-saved-result");
    await row.getByRole("button", { name: "Back up versions", exact: true }).click();
    await mkdir(test.info().outputDir, { recursive: true });
    await ctx.app.evaluate(({ session }, dir) => {
      const downloads: { name: string; state: string }[] = [];
      Object.assign(globalThis, { surfaceVersionDownloads: downloads });
      session.defaultSession.on("will-download", (_event, item) => {
        const download = { name: item.getFilename(), state: "progressing" };
        item.setSavePath(`${dir}/backup-${downloads.length}.json`);
        downloads.push(download);
        item.once("done", (_event, state) => { download.state = state; });
      });
    }, test.info().outputDir);
    const nativeDownloads = () => ctx!.app.evaluate(() => (
      globalThis as typeof globalThis & { surfaceVersionDownloads: { name: string; state: string }[] }
    ).surfaceVersionDownloads);
    const backups = row.getByTestId("surface-snapshot-backups");
    const download = async (slot: "latest" | "previous", expected: typeof latest) => {
      const version = backups.getByTestId(`surface-snapshot-backup-${slot}`);
      const id = expected.snapshotArtifact!.id;
      const recordedAt = JSON.parse(JSON.parse(expected.snapshot).body).result.updatedAt;
      await expect(version).toContainText(id.slice(7, 19));
      await expect(version.locator("time")).toHaveAttribute("datetime", new Date(recordedAt).toISOString());
      const index = (await nativeDownloads()).length;
      await version.getByRole("button", { name: "Verify and download", exact: true }).click();
      await expect(version.getByRole("status")).toHaveText("Backup verified. Download started.");
      await expect.poll(async () => (await nativeDownloads())[index]?.state).toBe("completed");
      const file = { name: (await nativeDownloads())[index].name, text: await readFile(test.info().outputPath(`backup-${index}.json`), "utf8") };
      expect(file.name).toContain(id.slice(7, 19));
      expect(digest(JSON.parse(file.text).snapshot)).toBe(id);
      return file;
    };
    const latestBackup = await download("latest", latest);
    const previousBackup = await download("previous", previous);
    expect(await repairState(ctx.page, latest.id)).toEqual(before);
    expect(await references(ctx.page)).toEqual(beforeReferences);
    await expect(ctx.page.getByTestId("surface-saved-snapshot")).toHaveCount(0);

    await damageArtifacts(ctx.page, [latest.snapshotArtifact!.id]);
    const damaged = await repairState(ctx.page, latest.id);
    const latestRow = backups.getByTestId("surface-snapshot-backup-latest");
    const downloadCount = (await nativeDownloads()).length;
    await latestRow.getByRole("button", { name: "Verify and download", exact: true }).click();
    await expect(latestRow.getByRole("alert")).toContainText("missing or corrupted");
    expect(await nativeDownloads()).toHaveLength(downloadCount);
    expect(await download("previous", previous)).toEqual(previousBackup);
    expect(await repairState(ctx.page, latest.id)).toEqual(damaged);
    expect(await references(ctx.page)).toEqual(beforeReferences);
    await expect(ctx.page.getByTestId("surface-analysis-contract-identity")).toHaveText(identity);
    await backups.screenshot({ path: test.info().outputPath("back-up-versions-with-damage.png") });
    await closeSurfaceApp(ctx); ctx = null;

    ctx = await launchSurfaceApp();
    await implicitAnalysis(ctx.page);
    const freshIdentity = await ctx.page.getByTestId("surface-analysis-contract-identity").innerText();
    expect(await references(ctx.page)).toHaveLength(0);
    await importFile(ctx.page, previousBackup.text, previousBackup.name);
    await expect(ctx.page.getByTestId("surface-saved-probe-values")).toContainText("Angle: 31°");
    await importFile(ctx.page, latestBackup.text, latestBackup.name);
    await expect(ctx.page.getByTestId("surface-saved-probe-values")).toContainText("Angle: 63°");
    const restored = await readSurfaceSnapshotFixtures(ctx.page);
    expect(restored.map(item => digest(item.snapshot)).sort())
      .toEqual([previous.snapshotArtifact!.id, latest.snapshotArtifact!.id].sort());
    expect(new Set(restored.map(item => item.id)).size).toBe(2);
    await expect(ctx.page.getByTestId("surface-analysis-contract-identity")).toHaveText(freshIdentity);
    const importedRow = ctx.page.getByTestId("surface-saved-result").first();
    await importedRow.getByRole("button", { name: "Back up versions", exact: true }).click();
    await expect(importedRow.getByTestId("surface-snapshot-backups")).toContainText("No previous version is retained.");
  } finally { await closeSurfaceApp(ctx); }
});

test("cold recovery names both damaged Surface versions and repairs only the chosen backup", async () => {
  test.setTimeout(180_000);
  let ctx: LaunchedSurfaceApp | null = null;
  try {
    ctx = await launchSurfaceApp();
    await openParametricSurface(ctx.page);
    await ctx.page.getByTestId("surfaces-left-tab-analysis").click();
    await ctx.page.getByTestId("surface-analysis-preset-local-frame").click();
    const probe = ctx.page.getByTestId("surface-local-probe-result");
    const save = async (angle: string) => {
      await ctx!.page.getByTestId("surface-probe-angle").fill(angle);
      await probe.getByRole("button", { name: "Pin probe", exact: true }).click();
      await expect(ctx!.page.getByTestId("surface-saved-result-message")).toContainText("Exact Surface snapshot saved");
      return (await readSurfaceSnapshotFixtures(ctx!.page))[0];
    };
    const previous = await save("31"), latest = await save("63");
    expect(previous.id).toBe(latest.id);
    const previousDigest = previous.snapshotArtifact!.id, latestDigest = latest.snapshotArtifact!.id;
    expect(previousDigest).not.toBe(latestDigest);
    await ctx.page.getByTestId("surface-saved-results").locator("summary").click();
    await ctx.page.getByTestId("surface-saved-result").getByRole("button", { name: "Inspect saved result", exact: true }).click();
    await expect(ctx.page.getByTestId("surface-saved-probe-values")).toContainText("Angle: 63°");
    await exportsOn(ctx.page);
    const latestBackup = await exported(ctx.page, true);
    expect(JSON.parse(latestBackup).snapshot).toBe(latest.snapshot);
    expect(await ctx.page.evaluate(() => (window as any).snapshotExport.name)).toContain(latestDigest.slice(7, 19));
    await damageArtifacts(ctx.page, [previousDigest, latestDigest]);
    const damaged = await repairState(ctx.page, latest.id);
    expect(damaged.hashes[latestDigest]).not.toBe(latestDigest);
    expect(damaged.hashes[previousDigest]).not.toBe(previousDigest);
    const profile = ctx.profileDir;
    await ctx.app.close();
    ctx = await launchSurfaceApp({}, profile);
    await implicitAnalysis(ctx.page);
    const row = ctx.page.getByTestId("surface-saved-result");
    await row.getByRole("button", { name: "Inspect saved result", exact: true }).click();
    const recovery = row.getByTestId("surface-snapshot-repair");
    const message = ctx.page.getByTestId("surface-saved-result-message");
    await expect(message).toContainText("both missing or damaged");
    await expect(recovery).toBeVisible();
    await expect(recovery.getByTestId("surface-snapshot-repair-latest")).toContainText(latestDigest.slice(7, 19));
    await expect(recovery.getByTestId("surface-snapshot-repair-previous")).toContainText(previousDigest.slice(7, 19));
    await expect(ctx.page.getByTestId("surface-saved-snapshot")).toHaveCount(0);
    await recovery.screenshot({ path: test.info().outputPath("both-versions-damaged.png") });

    const repair = async (slot: "latest" | "previous", contents: string, expectedMessage: RegExp) => {
      await recovery.getByLabel(`Repair ${slot} version from backup`, { exact: true }).setInputFiles({
        name: "backup.json", mimeType: "application/json", buffer: Buffer.from(contents),
      });
      await expect(message).toHaveText(expectedMessage);
      await expect(ctx!.page.getByTestId("surface-snapshot-storage-busy")).toHaveCount(0);
    };
    await repair("latest", "{", /^Surface snapshot repair failed:/);
    expect(await repairState(ctx.page, latest.id)).toEqual(damaged);
    await repair("latest", previous.snapshot, /does not match the latest version/);
    expect(await repairState(ctx.page, latest.id)).toEqual(damaged);

    await repair("previous", previous.snapshot, /Restored and opened the previous/);
    await expect(ctx.page.getByTestId("surface-saved-probe-values")).toContainText("Angle: 31°");
    const previousRestored = {
      checkpoint: damaged.checkpoint,
      hashes: { ...damaged.hashes, [previousDigest]: previousDigest },
    };
    expect(await repairState(ctx.page, latest.id)).toEqual(previousRestored);

    await ctx.page.evaluate(() => {
      const put = IDBObjectStore.prototype.put;
      (window as any).restoreRepairPut = () => { IDBObjectStore.prototype.put = put; };
      IDBObjectStore.prototype.put = function (value, key) {
        const request = key === undefined ? put.call(this, value) : put.call(this, value, key);
        if (this.name === "snapshots" && this.transaction.objectStoreNames.contains("references")) {
          request.addEventListener("success", () => { request.transaction!.abort(); }, { once: true });
        }
        return request;
      };
    });
    await repair("latest", latestBackup, /repair failed:.*aborted/i);
    expect(await repairState(ctx.page, latest.id)).toEqual(previousRestored);
    await expect(ctx.page.getByTestId("surface-saved-probe-values")).toContainText("Angle: 31°");
    await ctx.page.evaluate(() => (window as any).restoreRepairPut());
    await ctx.app.close();
    ctx = await launchSurfaceApp({}, profile);
    await implicitAnalysis(ctx.page);
    const restartedRow = ctx.page.getByTestId("surface-saved-result");
    await restartedRow.getByRole("button", { name: "Inspect saved result", exact: true }).click();
    await expect(ctx.page.getByTestId("surface-saved-probe-values")).toContainText("Angle: 31°");
    await expect(restartedRow.getByTestId("surface-snapshot-repair-previous")).toHaveCount(0);
    await restartedRow.getByLabel("Repair latest version from backup", { exact: true }).setInputFiles({
      name: "correct-latest.json", mimeType: "application/json", buffer: Buffer.from(latestBackup),
    });
    await expect(ctx.page.getByTestId("surface-saved-result-message")).toHaveText(/Restored the latest Surface snapshot/);
    await expect(ctx.page.getByTestId("surface-saved-probe-values")).toContainText("Angle: 63°");
    await expect(restartedRow.getByTestId("surface-snapshot-repair")).toHaveCount(0);
    expect(await repairState(ctx.page, latest.id)).toEqual({
      checkpoint: damaged.checkpoint,
      hashes: { ...damaged.hashes, [previousDigest]: previousDigest, [latestDigest]: latestDigest },
    });
    expect((await references(ctx.page)).map(reference => reference.id)).toEqual([latest.id]);
    await expect(ctx.page.getByTestId("error-banner")).toHaveCount(0);
  } finally { await closeSurfaceApp(ctx); }
});

test("Surface recovers an acknowledged snapshot after the workspace metadata is lost", async () => {
  let ctx: LaunchedSurfaceApp | null = null;
  try {
    ctx = await launchSurfaceApp();
    await openParametricSurface(ctx.page);
    await ctx.page.getByTestId("surfaces-left-tab-analysis").click();
    await ctx.page.getByTestId("surface-analysis-preset-local-frame").click();
    await ctx.page.getByTestId("surface-probe-angle").fill("31");
    await ctx.page.getByRole("button", { name: "Pin probe", exact: true }).click();
    await expect(ctx.page.getByTestId("surface-saved-result-message")).toContainText("Exact Surface snapshot saved");
    await expect.poll(async () => (await references(ctx!.page))[0]?.snapshotArtifact?.id).toBeTruthy();
    const [saved] = await readSurfaceSnapshotFixtures(ctx.page);
    // Simulate the workspace index rolling back independently of the durable artifact database.
    await ctx.page.evaluate(key => {
      const current = JSON.parse(localStorage.getItem(key)!);
      localStorage.setItem(key, JSON.stringify({ ...current, savedResults: [] }));
    }, SURFACE_WORKSPACE_KEY);
    const profile = ctx.profileDir;
    await ctx.app.close();
    ctx = await launchSurfaceApp({}, profile);
    await implicitAnalysis(ctx.page);
    const row = ctx.page.getByTestId("surface-saved-result");
    await expect(row).toHaveAttribute("data-reference-id", saved.id);
    await row.getByRole("button", { name: "Inspect saved result", exact: true }).click();
    await expect(ctx.page.getByTestId("surface-saved-probe-values")).toContainText("Angle: 31°");
  } finally { await closeSurfaceApp(ctx); }
});

test("Surface opens the last verified save after corruption and accepts a portable repair", async () => {
  let ctx: LaunchedSurfaceApp | null = null;
  try {
    ctx = await launchSurfaceApp();
    await openParametricSurface(ctx.page);
    await ctx.page.getByTestId("surfaces-left-tab-analysis").click();
    await ctx.page.getByTestId("surface-analysis-preset-local-frame").click();
    const probe = ctx.page.getByTestId("surface-local-probe-result");
    const save = async (angle: string) => {
      await ctx!.page.getByTestId("surface-probe-angle").fill(angle);
      await probe.getByRole("button", { name: "Pin probe", exact: true }).click();
      await expect(ctx!.page.getByTestId("surface-saved-result-message")).toContainText("Exact Surface snapshot saved");
    };
    await save("31");
    const [previous] = await readSurfaceSnapshotFixtures(ctx.page);
    await save("63");
    const [latest] = await readSurfaceSnapshotFixtures(ctx.page);
    expect(latest.id).toBe(previous.id);
    expect(latest.snapshotArtifact!.id).not.toBe(previous.snapshotArtifact!.id);
    const cachedBeforeForget = await ctx.page.evaluate(key => localStorage.getItem(key)!, SURFACE_WORKSPACE_KEY);
    await damageArtifacts(ctx.page, [latest.snapshotArtifact!.id]);
    const profile = ctx.profileDir;
    await ctx.app.close();
    ctx = await launchSurfaceApp({}, profile);
    await implicitAnalysis(ctx.page);
    const row = ctx.page.getByTestId("surface-saved-result");
    await row.getByRole("button", { name: "Inspect saved result", exact: true }).click();
    await expect(ctx.page.getByTestId("surface-saved-result-message")).toContainText("Opened the previous verified save");
    await expect(ctx.page.getByTestId("surface-saved-probe-values")).toContainText("Angle: 31°");
    await exportsOn(ctx.page);
    expect(digest(await exported(ctx.page, false))).toBe(digest(previous.snapshot));
    // Keep the latest identity so importing its exact bytes repairs that same save.
    expect((await references(ctx.page))[0].snapshotArtifact!.id).toBe(latest.snapshotArtifact!.id);
    await importFile(ctx.page, latest.snapshot);
    await expect(ctx.page.getByTestId("surface-saved-probe-values")).toContainText("Angle: 63°");
    await expect(row).toHaveCount(1);
    await row.getByRole("button", { name: "Forget reference", exact: true }).click();
    await expect(row).toHaveCount(0);
    await ctx.page.evaluate(({ key, value }) => localStorage.setItem(key, value),
      { key: SURFACE_WORKSPACE_KEY, value: cachedBeforeForget });
    await ctx.app.close();
    ctx = await launchSurfaceApp({}, profile);
    await implicitAnalysis(ctx.page);
    await expect(ctx.page.getByTestId("surface-saved-results").locator("summary")).toHaveText("Saved results (0)");
    expect(await references(ctx.page)).toHaveLength(0);
  } finally { await closeSurfaceApp(ctx); }
});

function exactEnvelope(body: unknown): string {
  const text = JSON.stringify(body);
  let checksum = 2166136261;
  for (let i = 0; i < text.length; i++) checksum = Math.imul(checksum ^ text.charCodeAt(i), 16777619);
  return JSON.stringify({ version: 1, checksum: (checksum >>> 0).toString(16).padStart(8, "0"), body: text });
}
function largeFeaturePackage(portable: string, count = 80_000): string {
  const packet = JSON.parse(portable), body = JSON.parse(JSON.parse(packet.snapshot).body);
  const identity = body.definition.identity, domain = body.definition.domain;
  const confidence = new Float32Array(count).fill(0.5);
  const points = Array.from({ length: count }, (_, i) => {
    const u = domain.u.min + (domain.u.max - domain.u.min) * (i % 400) / 399;
    const v = domain.v.min + (domain.v.max - domain.v.min) * Math.floor(i / 400) / (Math.ceil(count / 400) - 1);
    return [(1.4 + 0.5 * Math.cos(v)) * Math.cos(u), (1.4 + 0.5 * Math.cos(v)) * Math.sin(u), 0.5 * Math.sin(v)];
  });
  const layerId = `${identity.key}:feature:large-storage-fixture`;
  const layer = { layerId, identity, label: "Large portable feature fixture", layerKind: "critical-point", state: "ready", visible: true, selected: false,
    method: "surface-sampling", parameters: { fixture: "large artifact roundtrip" }, selectionSource: { kind: "automatic", references: [] },
    policy: { confidenceMinimum: 0, stopping: "Recorded fixture", branchPolicy: "Recorded fixture", periodicDomain: true, boundaryBehavior: "Recorded fixture", singularBehavior: "Recorded fixture" },
    points, polylines: [], confidence: { $surfaceArray: "Float32Array", bytes: Buffer.from(confidence.buffer).toString("base64"), endian: "LE" },
    statistics: { pointCount: count, curveCount: 0, curvePointCount: 0, meanConfidence: 0.5 },
    warnings: ["Synthetic storage fixture; no feature classification is independently verified."] };
  body.targetId = layerId;
  body.result = { ...body.result, kind: "surface-features", resultVersion: 1, updatedAt: body.result.updatedAt + 1000,
    backend: "Synthetic storage fixture", parameters: { fixture: "large artifact roundtrip" }, parameterHash: '{"fixture":"large artifact roundtrip"}',
    payload: { ...body.result.payload, method: "surface-sampling", data: { kind: "feature-layers", layers: [layer] } } };
  packet.snapshot = exactEnvelope(body);
  packet.reference = { ...packet.reference, kind: "surface-features", resultKey: `${identity.key}:surface-features:default`, label: layer.label,
    targetId: layerId, resultReceipt: { resultVersion: body.result.resultVersion, updatedAt: body.result.updatedAt, parameterHash: body.result.parameterHash } };
  return JSON.stringify(packet);
}

function largeArrayReportPackage(snapshot: string): string {
  const body = JSON.parse(JSON.parse(snapshot).body), identity = body.definition.identity;
  const weights = new Float64Array(1024 * 1024).fill(0.125);
  const reason = "Synthetic storage fixture; no integral is mathematically verified.";
  const unavailable = { value: null, coveredArea: 0, status: "unavailable", reason };
  delete body.targetId;
  body.result = { ...body.result, kind: "surface-report", backend: "Large typed-array storage fixture",
    payload: { ...body.result.payload, method: "composite", warnings: [reason],
      data: { kind: "report", schema: "math3d.surface-report/v1", sections: [], recordedSections: 0, omittedSections: 9 } } };
  body.report = { definition: body.definition, sourceStatus: "current", sourceReason: reason, sections: [],
    curvature: null, differential: null, probe: null, chart: null, convergence: null, preset: null,
    curveLayers: [], featureLayers: [], derivedMeshes: [], validCount: 0, uncertainCount: 0, directionCount: 0,
    integrals: { kind: "integrals", sampleCount: weights.length, cellCount: 0, coveredCellCount: 0,
      areaWeights: { $surfaceArray: "Float64Array", bytes: Buffer.from(weights.buffer).toString("base64"), endian: "LE" },
      area: unavailable, gaussian: unavailable, mean: unavailable, selected: null,
      gaussBonnet: { status: "unavailable", eulerCharacteristic: null, expected: null, residual: null, reason }, qualification: reason } };
  body.reportView = { field: "H", palette: "grayscale", rangeMode: "percentile", range: null, viewerImage: null };
  return JSON.stringify({ format: "math3d.surface-snapshot-package", version: 1, snapshot: exactEnvelope(body), reference: {
    id: "large-array-fixture", resultKey: `${identity.key}:surface-report:default`, kind: "surface-report", variant: "default", identity,
    label: "Large typed-array storage fixture", visible: true, resultReceipt: { resultVersion: body.result.resultVersion,
      updatedAt: body.result.updatedAt, parameterHash: body.result.parameterHash } } });
}

test("an eight-MiB typed array imports, exports and cold reloads without overflowing the native decoder", async () => {
  test.setTimeout(300_000);
  let ctx: LaunchedSurfaceApp | null = null;
  try {
    ctx = await launchSurfaceApp(); await openParametricSurface(ctx.page);
    await ctx.page.getByTestId("surfaces-left-tab-analysis").click();
    await ctx.page.getByTestId("surface-analysis-preset-local-frame").click();
    const probe = ctx.page.getByTestId("surface-local-probe-result");
    await expect(probe).toBeVisible();
    await probe.getByRole("button", { name: "Pin probe", exact: true }).click();
    await expect.poll(async () => (await references(ctx!.page))[0]?.snapshotArtifact?.id).toBeTruthy();
    const [original] = await readSurfaceSnapshotFixtures(ctx.page);
    const packet = largeArrayReportPackage(original.snapshot), expected = JSON.parse(packet).snapshot as string;
    await ctx.page.getByTestId("surface-saved-results").locator("summary").click();
    await importFile(ctx.page, packet, "eight-mib-typed-array.json");
    await expect(ctx.page.getByTestId("surface-saved-snapshot")).toContainText("Large typed-array storage fixture");
    const stored = (await references(ctx.page)).find(reference => reference.kind === "surface-report")!;
    expect(stored.snapshotArtifact!.id).toBe(digest(expected));
    const profile = ctx.profileDir;
    await ctx.app.close(); ctx = await launchSurfaceApp({}, profile);
    await implicitAnalysis(ctx.page);
    await ctx.page.getByTestId("surface-saved-result").filter({ hasText: "surface-report" })
      .getByRole("button", { name: "Inspect saved result", exact: true }).click();
    const recovered = ctx.page.getByTestId("surface-saved-snapshot");
    await expect(recovered).toContainText("Large typed-array storage fixture");
    await expect(recovered.getByRole("alert")).toHaveCount(0);
    await expect(recovered.getByLabel("Saved report field", { exact: true })).toHaveValue("H");
    await exportsOn(ctx.page);
    expect(digest(await exported(ctx.page, false))).toBe(digest(expected));
    expect(digest((await readSurfaceSnapshotFixtures(ctx.page)).find(reference => reference.id === stored.id)!.snapshot)).toBe(digest(expected));
    await expect(ctx.page.getByTestId("error-banner")).toHaveCount(0);
  } finally { await closeSurfaceApp(ctx); }
});

test("portable Surface imports keep distinct snapshots, repair missing artifacts, and recover large data in a fresh profile", async () => {
  test.setTimeout(300_000);
  let ctx: LaunchedSurfaceApp | null = null;
  try {
    ctx = await launchSurfaceApp();
    await openParametricSurface(ctx.page);
    await ctx.page.getByTestId("surfaces-left-tab-analysis").click();
    await ctx.page.getByTestId("surface-analysis-preset-local-frame").click();
    const probe = ctx.page.getByTestId("surface-local-probe-result");
    await expect(probe).toBeVisible();
    await ctx.page.getByTestId("surface-probe-angle").fill("31");
    await probe.getByRole("button", { name: "Pin probe", exact: true }).click();
    await expect.poll(async () => (await references(ctx!.page))[0]?.snapshotArtifact?.id).toBeTruthy();
    await ctx.page.getByTestId("surface-saved-results").locator("summary").click();
    await exportsOn(ctx.page);
    await ctx.page.getByTestId("surface-saved-result").getByRole("button", { name: "Inspect saved result", exact: true }).click();
    await expect(ctx.page.getByTestId("surface-saved-probe-values")).toContainText("Angle: 31°");
    const first = await exported(ctx.page, true), firstPacket = JSON.parse(first);
    const firstArtifact = (await references(ctx.page))[0].snapshotArtifact!.id;
    expect(firstArtifact).toBe(digest(firstPacket.snapshot));
    await ctx.page.getByTestId("surface-probe-angle").fill("63");
    await probe.getByRole("button", { name: "Pin probe", exact: true }).click();
    await expect.poll(async () => (await references(ctx!.page))[0]?.snapshotArtifact?.id).not.toBe(firstArtifact);
    await ctx.page.getByTestId("surface-saved-result").getByRole("button", { name: "Inspect saved result", exact: true }).click();
    await expect(ctx.page.getByTestId("surface-saved-probe-values")).toContainText("Angle: 63°");
    const secondPacket = JSON.parse(await exported(ctx.page, true));
    secondPacket.reference.id = firstPacket.reference.id; // Portable files may reuse another workspace's IDs.
    const second = JSON.stringify(secondPacket);
    await closeSurfaceApp(ctx); ctx = null;

    ctx = await launchSurfaceApp();
    await ctx.app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.setSize(1700, 1050));
    await implicitAnalysis(ctx.page);
    const identity = await ctx.page.getByTestId("surface-analysis-contract-identity").textContent();
    expect(await references(ctx.page)).toHaveLength(0);
    await exportsOn(ctx.page);
    await importFile(ctx.page, first);
    await expect(ctx.page.getByTestId("surface-saved-probe-values")).toContainText("Angle: 31°");
    expect((await references(ctx.page))[0].label).toBe(firstPacket.reference.label);
    await importFile(ctx.page, firstPacket.snapshot, "old-exact-export.json");
    await expect(ctx.page.getByTestId("surface-saved-result-message")).toContainText("already present");
    expect(await references(ctx.page)).toHaveLength(1);
    await importFile(ctx.page, second);
    await expect(ctx.page.getByTestId("surface-saved-probe-values")).toContainText("Angle: 63°");
    const kept = await references(ctx.page);
    expect(kept).toHaveLength(2);
    expect(new Set(kept.map(reference => reference.id)).size).toBe(2);
    const firstReference = kept.find(reference => reference.snapshotArtifact?.id === firstArtifact)!;
    const bad = JSON.stringify({ ...firstPacket, reference: { ...firstPacket.reference, label: {} } });
    await importFile(ctx.page, bad);
    await expect(ctx.page.getByTestId("surface-saved-result-message")).toContainText("could not be imported");
    expect(await references(ctx.page)).toEqual(kept);
    await ctx.page.evaluate(async id => {
      const request = indexedDB.open("math3d.surface-snapshot-artifacts.v1");
      const db = await new Promise<IDBDatabase>((resolve, reject) => { request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error); });
      try { await new Promise<void>((resolve, reject) => { const transaction = db.transaction("snapshots", "readwrite"); transaction.objectStore("snapshots").delete(id); transaction.oncomplete = () => resolve(); transaction.onabort = () => reject(transaction.error); }); }
      finally { db.close(); }
    }, firstArtifact);
    const row = (id: string) => ctx!.page.locator(`[data-testid="surface-saved-result"][data-reference-id=${JSON.stringify(id)}]`);
    await row(firstReference.id).getByRole("button", { name: "Inspect saved result", exact: true }).click();
    await expect(ctx.page.getByTestId("surface-saved-result-message")).toContainText("missing or corrupted");
    await expect(ctx.page.getByTestId("surface-saved-snapshot")).toHaveCount(0);
    await importFile(ctx.page, first);
    await expect(ctx.page.getByTestId("surface-saved-probe-values")).toContainText("Angle: 31°");
    expect(await references(ctx.page)).toHaveLength(2);

    const large = largeFeaturePackage(first), largeSnapshot = JSON.parse(large).snapshot as string;
    expect(Buffer.byteLength(largeSnapshot, "utf8")).toBeGreaterThan(4 * 1024 * 1024);
    await importFile(ctx.page, large, "large-feature.json");
    await expect(ctx.page.getByTestId("surface-saved-layer-values")).toContainText("80000 points");
    const stored = await references(ctx.page), largeReference = stored.find(reference => reference.kind === "surface-features")!;
    expect(stored).toHaveLength(3);
    expect(largeReference.snapshotArtifact!.id).toBe(digest(largeSnapshot));
    expect(largeReference.snapshotArtifact!.byteLength).toBe(Buffer.byteLength(largeSnapshot, "utf8"));
    expect(stored.every(reference => reference.snapshot === undefined)).toBe(true);
    expect(await ctx.page.evaluate(key => localStorage.getItem(key)!.length, SURFACE_WORKSPACE_KEY)).toBeLessThan(250_000);
    expect(digest(await exported(ctx.page, false))).toBe(digest(largeSnapshot));
    await expect(ctx.page.getByTestId("surface-analysis-contract-identity")).toHaveText(identity!);
    await ctx.page.getByTestId("surface-saved-snapshot").screenshot({ path: test.info().outputPath("large-imported-snapshot.png") });
    const profile = ctx.profileDir;
    await ctx.app.close(); ctx = await launchSurfaceApp({}, profile);
    await implicitAnalysis(ctx.page);
    expect(await references(ctx.page)).toEqual(stored);
    await row(largeReference.id).getByRole("button", { name: "Inspect saved result", exact: true }).click();
    await expect(ctx.page.getByTestId("surface-saved-layer-values")).toContainText("80000 points");
    const durable = await readSurfaceSnapshotFixtures(ctx.page);
    expect(digest(durable.find(reference => reference.id === largeReference.id)!.snapshot)).toBe(digest(largeSnapshot));
    // Close during a delayed integrity read: completion must not reopen an old selection.
    await ctx.page.evaluate(() => {
      const original = crypto.subtle.digest.bind(crypto.subtle);
      (crypto.subtle as any).digest = async (...args: any[]) => {
        (window as any).snapshotDigestWaiting = true;
        await new Promise<void>(resolve => { (window as any).releaseSnapshotDigest = resolve; });
        return (original as any)(...args);
      };
      (window as any).restoreSnapshotDigest = () => { crypto.subtle.digest = original; };
    });
    await row(largeReference.id).getByRole("button", { name: "Inspect saved result", exact: true }).click();
    await expect.poll(() => ctx!.page.evaluate(() => !!(window as any).snapshotDigestWaiting)).toBe(true);
    await ctx.page.getByRole("button", { name: "Close saved snapshot", exact: true }).click();
    await ctx.page.evaluate(() => { (window as any).restoreSnapshotDigest(); (window as any).releaseSnapshotDigest(); });
    await expect(ctx.page.getByTestId("surface-snapshot-storage-busy")).toHaveCount(0);
    await expect(ctx.page.getByTestId("surface-saved-snapshot")).toHaveCount(0);
    await expect(ctx.page.getByTestId("error-banner")).toHaveCount(0);
  } finally { await closeSurfaceApp(ctx); }
});

test("an IndexedDB abort after request success does not acknowledge or replace a saved Surface snapshot", async () => {
  let ctx: LaunchedSurfaceApp | null = null;
  try {
    ctx = await launchSurfaceApp(); await openParametricSurface(ctx.page);
    await ctx.page.getByTestId("surfaces-left-tab-analysis").click();
    await ctx.page.getByTestId("surface-analysis-preset-local-frame").click();
    const probe = ctx.page.getByTestId("surface-local-probe-result");
    await expect(probe).toBeVisible();
    await ctx.page.getByTestId("surface-probe-angle").fill("15");
    await probe.getByRole("button", { name: "Pin probe", exact: true }).click();
    await expect.poll(async () => (await references(ctx!.page))[0]?.snapshotArtifact).toBeTruthy();
    const before = await references(ctx.page);
    await ctx.page.getByTestId("surface-probe-angle").fill("73");
    await ctx.page.evaluate(() => {
      const digest = crypto.subtle.digest.bind(crypto.subtle);
      (window as any).restoreSnapshotDigest = () => { crypto.subtle.digest = digest; };
      (crypto.subtle as any).digest = async (...args: any[]) => {
        (window as any).snapshotDigestWaiting = true;
        await new Promise<void>(resolve => { (window as any).releaseSnapshotDigest = resolve; });
        return (digest as any)(...args);
      };
      const put = IDBObjectStore.prototype.put;
      (window as any).restoreSnapshotPut = () => { IDBObjectStore.prototype.put = put; };
      IDBObjectStore.prototype.put = function (value, key) {
        const request = key === undefined ? put.call(this, value) : put.call(this, value, key);
        if (this.name === "snapshots") request.addEventListener("success", () => { (window as any).snapshotWriteReachedSuccess = true; request.transaction!.abort(); }, { once: true });
        return request;
      };
    });
    await probe.getByRole("button", { name: "Pin probe", exact: true }).click();
    await expect.poll(() => ctx!.page.evaluate(() => !!(window as any).snapshotDigestWaiting)).toBe(true);
    // Saving must remain visible while the Saved results disclosure is collapsed.
    await expect(ctx.page.getByTestId("surface-snapshot-storage-busy")).toBeVisible();
    await expect(ctx.page.getByTestId("surface-saved-result-message")).toHaveCount(0);
    await ctx.page.evaluate(() => { (window as any).restoreSnapshotDigest(); (window as any).releaseSnapshotDigest(); });
    await expect(ctx.page.getByTestId("surface-saved-result-message")).toHaveText(/not saved:.*abort/i);
    expect(await ctx.page.evaluate(() => (window as any).snapshotWriteReachedSuccess)).toBe(true);
    expect(await references(ctx.page)).toEqual(before);
    await ctx.page.evaluate(() => (window as any).restoreSnapshotPut());
    await ctx.page.getByTestId("surface-saved-results").locator("summary").click();
    await ctx.page.getByTestId("surface-saved-result").getByRole("button", { name: "Inspect saved result", exact: true }).click();
    await expect(ctx.page.getByTestId("surface-saved-probe-values")).toContainText("Angle: 15°");
    await expect(ctx.page.getByTestId("error-banner")).toHaveCount(0);
  } finally { await closeSurfaceApp(ctx); }
});
