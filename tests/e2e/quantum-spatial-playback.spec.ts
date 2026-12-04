import { expect, test } from "@playwright/test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { launchRepoElectron } from "./helpers/electronLauncher";

const fixture = process.env.MATH3D_SPATIAL_PLAYBACK_FIXTURE;

test("verified Chapter 51 scene scrubs its recorded density curves", async () => {
  test.skip(!fixture, "Set MATH3D_SPATIAL_PLAYBACK_FIXTURE to a verified Theory Lab playback bundle");
  test.setTimeout(180_000);
  const profile = await mkdtemp(join(tmpdir(), "m3d-spatial-playback-"));
  const app = await launchRepoElectron({ args: [".", "--quantum-scene", fixture!],
    cwd: resolve(__dirname, "..", ".."), env: { ...process.env, MATH3D_E2E_PROFILE_ROOT: profile } });
  try {
    const page = await app.firstWindow();
    await expect(page.getByTestId("quantum-scene-preview")).toBeVisible({ timeout: 60_000 });
    const slider = page.getByRole("slider", { name: "Recorded scene sample" });
    await expect(slider).toBeVisible();
    await expect(page.getByTestId("quantum-frame-object-count")).toContainText("1/49");
    await expect(page.getByTestId("quantum-time-tracks")).toContainText("time-0");
    await slider.focus();
    await slider.press("End");
    await expect(page.getByTestId("quantum-frame-object-count")).toContainText("49/49");
    await expect(page.getByTestId("quantum-time-tracks")).toContainText("time-48");
    await expect(page.getByTestId("quantum-inspector-summary")).toContainText("2 visible objects at this frame");
    if (process.env.MATH3D_PLAYBACK_SCREENSHOT)
      await page.screenshot({ path: process.env.MATH3D_PLAYBACK_SCREENSHOT, fullPage: true });
    await slider.press("Home");
    await expect(page.getByTestId("quantum-time-tracks")).toContainText("time-0");
  } finally { await app.close(); await rm(profile, { recursive: true, force: true }); }
});

const barrierFixture = process.env.MATH3D_SPATIAL_BARRIER_FIXTURE;

test("verified Chapter 51 barrier scene scrubs both eigenstate densities", async () => {
  test.skip(!barrierFixture, "Set MATH3D_SPATIAL_BARRIER_FIXTURE to a verified Theory Lab barrier playback bundle");
  test.setTimeout(180_000);
  const profile = await mkdtemp(join(tmpdir(), "m3d-barrier-playback-"));
  const app = await launchRepoElectron({ args: [".", "--quantum-scene", barrierFixture!],
    cwd: resolve(__dirname, "..", ".."), env: { ...process.env, MATH3D_E2E_PROFILE_ROOT: profile } });
  try {
    const page = await app.firstWindow();
    await expect(page.getByTestId("quantum-scene-preview")).toBeVisible({ timeout: 60_000 });
    const slider = page.getByRole("slider", { name: "Recorded scene sample" });
    await expect(page.getByTestId("quantum-frame-object-count")).toContainText("1/9 · 3 changing curves");
    await expect(page.getByTestId("quantum-inspector-summary")).toContainText("3 visible objects at this frame");
    await slider.focus(); await slider.press("End");
    await expect(page.getByTestId("quantum-frame-object-count")).toContainText("9/9");
    await expect(page.getByTestId("quantum-time-tracks")).toContainText("detuning-8");
    if (process.env.MATH3D_BARRIER_SCREENSHOT)
      await page.screenshot({ path: process.env.MATH3D_BARRIER_SCREENSHOT, fullPage: true });
  } finally { await app.close(); await rm(profile, { recursive: true, force: true }); }
});
