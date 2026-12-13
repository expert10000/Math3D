import { _electron as electron, type ElectronApplication, type Page } from "playwright";
import { mkdtempSync } from "node:fs";
import os from "node:os";
import path from "node:path";

type ElectronLaunchOptions = Omit<NonNullable<Parameters<typeof electron.launch>[0]>, "env"> & {
  env?: Record<string, string | undefined>;
};

export function definedEnvironment(env: Record<string, string | undefined>): Record<string, string> {
  return Object.fromEntries(Object.entries(env).filter((entry): entry is [string, string] => typeof entry[1] === "string"));
}

type EnsureElectronModule = {
  ensureElectronExecutablePath: () => Promise<string>;
};

let executablePathPromise: Promise<string> | null = null;

async function resolveExecutablePathOnce(): Promise<string> {
  if (!executablePathPromise) {
    executablePathPromise = (async () => {
      const ensureModule = (await import("../../../scripts/ensure-electron-install.mjs")) as EnsureElectronModule;
      return ensureModule.ensureElectronExecutablePath();
    })();
  }
  return executablePathPromise;
}

function withIsolatedProfileArgs(args: string[], userDataDir: string, cacheDir: string, packaged: boolean): string[] {
  const profileArgs = [
    `--user-data-dir=${userDataDir}`,
    `--disk-cache-dir=${cacheDir}`,
    `--media-cache-dir=${path.join(cacheDir, "media")}`,
  ];
  if (packaged) return [...profileArgs, ...args];
  const appPathIndex = args.findIndex((arg) => arg && !arg.startsWith("-"));
  if (appPathIndex < 0) return [...profileArgs, ...args];
  return [...args.slice(0, appPathIndex), ...profileArgs, ...args.slice(appPathIndex)];
}

export async function launchRepoElectron(options: ElectronLaunchOptions): Promise<ElectronApplication> {
  const providedEnv = options.env as Record<string, string | undefined> | undefined;
  const packagedExecutable = providedEnv?.MATH3D_PACKAGED_APP_EXE ?? process.env.MATH3D_PACKAGED_APP_EXE;
  const executablePath = options.executablePath ?? packagedExecutable ?? await resolveExecutablePathOnce();
  const profileRoot = providedEnv?.MATH3D_E2E_PROFILE_ROOT
    ? path.resolve(providedEnv.MATH3D_E2E_PROFILE_ROOT)
    : providedEnv?.LOCALAPPDATA || providedEnv?.APPDATA
    ? path.join(path.resolve(String(providedEnv.LOCALAPPDATA || providedEnv.APPDATA)), "electron-profile")
    : mkdtempSync(path.join(os.tmpdir(), "math3d-electron-e2e-"));
  const userDataDir = path.join(profileRoot, "user-data");
  const cacheDir = path.join(profileRoot, "cache");
  const env: Record<string, string | undefined> = {
    ...(providedEnv ?? process.env),
    // Release memory runs explicitly use the production runtime path. Other
    // E2E launches retain the historical default.
    MATH3D_E2E: providedEnv?.MATH3D_E2E === "0" ? "0" : "1",
    MATH3D_E2E_USER_DATA_DIR: userDataDir,
  };
  delete env.ELECTRON_RUN_AS_NODE;
  const requestedArgs = options.args ?? ["."];
  const args = packagedExecutable && requestedArgs[0] === "." ? requestedArgs.slice(1) : requestedArgs;
  const app = await electron.launch({
    ...options,
    args: withIsolatedProfileArgs(args, userDataDir, cacheDir, !!packagedExecutable),
    env: definedEnvironment(env),
    executablePath,
  });
  const reportRendererErrors = (page: Page) => {
    page.on("pageerror", (error) => console.error("Renderer error:", error.stack ?? error.message));
  };
  app.on("window", reportRendererErrors);
  for (const page of app.windows()) reportRendererErrors(page);
  const expectedVersion = providedEnv?.MATH3D_RELEASE20_EXPECTED_VERSION;
  if (expectedVersion) {
    if (!packagedExecutable) {
      await app.close();
      throw new Error("Installed candidate acceptance requires MATH3D_PACKAGED_APP_EXE.");
    }
    const actualVersion = await app.evaluate(({ app }) => app.getVersion());
    if (actualVersion !== expectedVersion) {
      await app.close();
      throw new Error(`Installed candidate version ${actualVersion} differs from ${expectedVersion}.`);
    }
  }
  return app;
}
