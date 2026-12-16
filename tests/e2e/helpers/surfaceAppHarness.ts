import { expect, type Locator, type Page } from "@playwright/test";
import type { ElectronApplication } from "playwright";
import { mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { launchRepoElectron } from "./electronLauncher";

const repoRoot = path.resolve(__dirname, "..", "..", "..");
const COMPUTE_ENGINE_FIRST_LAUNCH_KEY = "math3d.computeEngines.firstLaunchSeen";

export type LaunchedSurfaceApp = {
  app: ElectronApplication;
  page: Page;
  profileDir: string;
};

export async function launchSurfaceApp(
  extraEnv: Record<string, string | undefined> = {},
  reuseProfileDir?: string,
  startupTimeout?: number,
): Promise<LaunchedSurfaceApp> {
  if (reuseProfileDir && (path.resolve(path.dirname(reuseProfileDir)) !== path.resolve(os.tmpdir()) || !path.basename(reuseProfileDir).startsWith("math3d-e2e-surface-")))
    throw new Error("Only a surface test's temporary profile can be reused.");
  const profileDir = reuseProfileDir ?? mkdtempSync(path.join(os.tmpdir(), "math3d-e2e-surface-"));
  const launchEnv: Record<string, string | undefined> = {
    ...process.env,
    ...extraEnv,
    APPDATA: profileDir,
    LOCALAPPDATA: profileDir,
    ELECTRON_ENABLE_LOGGING: "1",
  };
  delete launchEnv.ELECTRON_RUN_AS_NODE;
  const packagedExecutable = process.env.MATH3D_PACKAGED_APP_EXE;

  const app = await launchRepoElectron({
    args: packagedExecutable ? [] : ["."],
    cwd: repoRoot,
    env: launchEnv,
    ...(packagedExecutable ? { executablePath: packagedExecutable } : {}),
  });

  const page = await app.firstWindow();
  if (startupTimeout) page.setDefaultNavigationTimeout(startupTimeout);
  await page.waitForLoadState("domcontentloaded");
  await expect(page.getByRole("heading", { name: /^math3d$/i, level: 1 })).toBeVisible();

  return { app, page, profileDir };
}

export async function closeSurfaceApp(ctx: LaunchedSurfaceApp | null): Promise<void> {
  if (!ctx) return;
  await ctx.app.close();
  rmSync(ctx.profileDir, { recursive: true, force: true, maxRetries: 8, retryDelay: 100 });
}

export async function resetSurfaceAppState(page: Page): Promise<void> {
  await page.evaluate((firstLaunchKey) => {
    (window as Window & { projectDurability?: { clearForTest?: () => void } }).projectDurability?.clearForTest?.();
    localStorage.clear();
    localStorage.setItem(firstLaunchKey, "1");
  }, COMPUTE_ENGINE_FIRST_LAUNCH_KEY);
  await page.reload();
  await page.waitForLoadState("domcontentloaded");
  await expect(page.getByRole("heading", { name: /^math3d$/i, level: 1 })).toBeVisible();
}

/** Saved Projects are opened explicitly; autosave alone owns startup recovery. */
export async function openLastSavedProject(page: Page): Promise<void> {
  const id = await page.evaluate(() => JSON.parse(localStorage.getItem("math3d.project.v1")!).identity.id as string);
  await page.getByTestId("projects-toggle").click();
  await page.getByTestId(`project-open-saved-${id}`).click();
}

/** Resize the native Electron content area so pointer coordinates and CSS viewport agree. */
export async function resizeSurfaceAppWindow(ctx: LaunchedSurfaceApp, width: number, height: number): Promise<void> {
  await ctx.app.evaluate(({ BrowserWindow }, size) => BrowserWindow.getAllWindows()[0]?.setContentSize(size.width, size.height), { width, height });
  // Windows display scaling can round native content bounds by one CSS pixel.
  await ctx.page.setViewportSize({ width, height });
  await expect.poll(() => ctx.page.evaluate(() => ({ width: innerWidth, height: innerHeight }))).toEqual({ width, height });
}

export async function readWorkerStatusText(page: Page): Promise<string> {
  return page.evaluate(() => {
    const normalize = (text: string) => text.replace(/\s+/g, " ").trim();
    const blocks = Array.from(document.querySelectorAll("[data-testid='worker-status']"))
      .map((el) => normalize((el as HTMLElement).innerText || el.textContent || ""))
      .filter(Boolean);
    if (blocks.length > 0) return blocks.join("\n");
    const statusBar = document.querySelector("[data-testid='app-status-bar']") as HTMLElement | null;
    if (statusBar) return normalize(statusBar.innerText || statusBar.textContent || "");
    return "";
  });
}

async function clickFirstVisibleButton(page: Page, name: string): Promise<void> {
  const buttons = page.getByRole("button", { name, exact: true });
  const count = await buttons.count();
  for (let i = 0; i < count; i++) {
    const button = buttons.nth(i);
    if (!(await button.isVisible())) continue;
    await button.click();
    return;
  }
  throw new Error(`Visible button not found: ${name}`);
}

async function clickTopmostVisibleButton(page: Page, name: string): Promise<void> {
  const buttons = page.getByRole("button", { name, exact: true });
  const count = await buttons.count();
  let bestIndex = -1;
  let bestY = Number.POSITIVE_INFINITY;
  for (let i = 0; i < count; i++) {
    const button = buttons.nth(i);
    if (!(await button.isVisible())) continue;
    const box = await button.boundingBox();
    if (!box) continue;
    if (box.y < bestY) {
      bestY = box.y;
      bestIndex = i;
    }
  }
  if (bestIndex >= 0) {
    await buttons.nth(bestIndex).click();
    return;
  }
  throw new Error(`Topmost visible button not found: ${name}`);
}

async function ensureSurfaceEditorOpen(page: Page): Promise<void> {
  const visibleTextarea = page.locator("textarea:visible").first();
  if ((await visibleTextarea.count()) > 0 && (await visibleTextarea.isVisible())) return;
  const showPanels = page.getByRole("button", { name: /^Show panels$/i }).first();
  if ((await showPanels.count()) > 0 && (await showPanels.isVisible())) {
    await showPanels.click();
  }
  const openState = page.getByRole("button", { name: /^Surface editor: on$/i }).first();
  if ((await openState.count()) > 0 && (await openState.isVisible())) return;
  await clickFirstVisibleButtonByNamePattern(page, /^Surface editor$/i);
}

async function clickFirstVisibleButtonByNamePattern(scope: Page | Locator, name: RegExp): Promise<void> {
  const buttons = scope.getByRole("button", { name });
  const count = await buttons.count();
  for (let i = 0; i < count; i++) {
    const button = buttons.nth(i);
    if (!(await button.isVisible())) continue;
    await button.click();
    return;
  }
  throw new Error(`Visible button not found for pattern: ${name.toString()}`);
}

async function clickFirstVisibleByTestId(scope: Page | Locator, testId: string): Promise<void> {
  const items = scope.getByTestId(testId);
  const count = await items.count();
  for (let i = 0; i < count; i++) {
    const item = items.nth(i);
    if (!(await item.isVisible())) continue;
    await item.click();
    return;
  }
  throw new Error(`Visible test-id target not found: ${testId}`);
}

async function resolveSurfaceInput(page: Page, timeoutMs = 20_000): Promise<Locator> {
  const byTestId = page.getByTestId("surface-input").first();
  const byPlaceholder = page.getByPlaceholder("e.g. x*x + y*y + z*z - 1").first();
  const byEditorTextarea = page.locator("textarea:visible").first();
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if ((await byTestId.count()) > 0 && (await byTestId.isVisible())) return byTestId;
    if ((await byPlaceholder.count()) > 0 && (await byPlaceholder.isVisible())) return byPlaceholder;
    if ((await byEditorTextarea.count()) > 0 && (await byEditorTextarea.isVisible())) return byEditorTextarea;
    await page.waitForTimeout(120);
  }
  throw new Error("Implicit surface input not visible.");
}

export async function selectSurfaceFamily(page: Page, family: "implicit" | "parametric" | "spline" | "weierstrass"): Promise<void> {
  // The workspace navigation toggles this submenu; blindly clicking Surfaces can close it.
  // Scope family controls to the visible submenu, not hidden copies in the preset gallery.
  const submenu = page.getByTestId("surface-type-submenu");
  if (!(await submenu.isVisible())) await page.getByTestId("workspace-nav-surfaces").click();
  await expect(submenu).toBeVisible();
  const target = submenu.getByTestId(`surface-family-${family}`);
  if (family === "weierstrass" && !(await target.isVisible())) {
    await submenu.getByTestId("surface-family-more").click();
  }
  await expect(target).toBeVisible();
  await target.click();
}

export async function openSurfaceGenerator(page: Page): Promise<void> {
  await resetSurfaceAppState(page);
  await selectSurfaceFamily(page, "implicit");
  await clickFirstVisibleButtonByNamePattern(page, /^Edit custom f\(x,y,z\)$/i);
  const showTabs = page.getByRole("button", { name: /^Show Scene\/Object tabs$/i }).first();
  if ((await showTabs.count()) > 0 && (await showTabs.isVisible())) await showTabs.click();
  await ensureSurfaceEditorOpen(page);
  await resolveSurfaceInput(page);
  await expect(page.getByRole("button", { name: /^Preview$/i }).first()).toBeVisible();
}

export async function openParametricSurface(page: Page): Promise<void> {
  await resetSurfaceAppState(page);
  await selectSurfaceFamily(page, "parametric");
  await clickFirstVisibleButton(page, "Torus");
  const showTabs = page.getByRole("button", { name: /^Show Scene\/Object tabs$/i }).first();
  if ((await showTabs.count()) > 0 && (await showTabs.isVisible())) await showTabs.click();
  await expect(page.getByTestId("surfaces-left-tab-analysis")).toBeVisible();
}

export async function waitForWorkerReady(page: Page): Promise<void> {
  await expect.poll(
    async () => (await readWorkerStatusText(page)).toLowerCase(),
    { timeout: 20_000 }
  ).toMatch(/worker:\s*ready|analysis ready/);
}

export async function setSurfaceExpression(page: Page, expression: string): Promise<void> {
  await ensureSurfaceEditorOpen(page);
  const input = await resolveSurfaceInput(page);
  await input.fill(expression);
  await input.focus();
  await input.press("Control+Enter");
  const applyButtons = page.getByRole("button", { name: /^Apply$/i });
  if ((await applyButtons.count()) > 0 && (await applyButtons.first().isVisible())) {
    await applyButtons.first().click({ force: true });
  }
}

export async function expectSurfaceExpressionValue(page: Page, expected: string): Promise<void> {
  const input = await resolveSurfaceInput(page);
  await expect(input).toHaveValue(expected);
}

export async function setSimpleSurfaceExpression(page: Page): Promise<void> {
  await setSurfaceExpression(page, "x*x + y*y + z*z - 1");
}

export async function clickGenerate(page: Page): Promise<void> {
  await clickFirstVisibleButtonByNamePattern(page, /^Preview$/i);
}

export async function assertGenerateButtonReset(page: Page): Promise<void> {
  const generate = page.getByRole("button", { name: /^Preview$/i }).first();
  await expect(generate).toBeEnabled({ timeout: 15_000 });
  await expect(generate).toHaveText(/preview/i);
}
