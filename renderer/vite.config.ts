import { configDefaults, defineConfig } from "vitest/config";
import type { ProxyOptions } from "vite";
import react from "@vitejs/plugin-react";
import appCallbackScopes from "./appCallbackScopes.mjs";
import fs from "node:fs";
import { execFileSync } from "node:child_process";
import type { ServerResponse } from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { threeTextureCleanup } from "./threeTextureCleanup";

const rootDir = fileURLToPath(new URL(".", import.meta.url));
const mobileDependency = (name: string) => {
  const rootPackage = path.resolve(rootDir, "../node_modules", name);
  return fs.existsSync(rootPackage) ? rootPackage : path.resolve(rootDir, "../apps/mobile/node_modules", name);
};
const galleryImagesDir = path.resolve(rootDir, "../gallery-images");
const proxyTarget = process.env.MATH3D_WEB_WORKER_PROXY_TARGET || "http://127.0.0.1:8787";
const proxyEnabledRaw = String(process.env.MATH3D_WEB_WORKER_PROXY_ENABLED ?? "1").toLowerCase();
const proxyEnabled = !["0", "false", "no", "off"].includes(proxyEnabledRaw);
const publicHosts = String(process.env.MATH3D_PUBLIC_HOSTS ?? "")
  .split(",")
  .map((host) => host.trim())
  .filter(Boolean);

const sendJson = (res: ServerResponse, statusCode: number, payload: Record<string, unknown>) => {
  if (res.headersSent || res.writableEnded) return;
  res.statusCode = statusCode;
  res.setHeader("Content-Type", "application/json");
  res.end(JSON.stringify(payload));
};

const workerDiagnosticsUnavailableSnapshot = (message: string) => ({
  startupChecked: true,
  available: false,
  statusMessage: message,
  logPath: "",
  lastCheckAt: Date.now(),
  lastError: {
    category: "unknown",
    code: "WEB_WORKER_PROXY_UNAVAILABLE",
    message,
    detail: message,
    context: "renderer-dev-proxy",
    fatal: false,
    at: Date.now(),
  },
});

const workerProxy: Record<string, ProxyOptions> | undefined = proxyEnabled
  ? {
      "/api/worker": {
        target: proxyTarget,
        changeOrigin: true,
        configure(proxy) {
          proxy.on("error", (_error, req, res) => {
            const pathname = req.url?.split("?")[0] ?? "";
            if (pathname === "/api/worker/diagnostics" && res && "setHeader" in res) {
              sendJson(
                res as ServerResponse,
                200,
                workerDiagnosticsUnavailableSnapshot("Worker proxy diagnostics unavailable; desktop IPC remains available.")
              );
            }
          });
        },
      },
      "/api/sage": {
        target: proxyTarget,
        changeOrigin: true,
      },
    }
  : undefined;

const contentTypeForGalleryAsset = (filePath: string): string => {
  const ext = path.extname(filePath).toLowerCase();
  if (ext === ".png") return "image/png";
  if (ext === ".jpg" || ext === ".jpeg") return "image/jpeg";
  if (ext === ".svg") return "image/svg+xml";
  if (ext === ".webp") return "image/webp";
  return "application/octet-stream";
};

const galleryImagesDevServer = () => ({
  name: "math3d-gallery-images-dev-server",
  configureServer(server) {
    server.middlewares.use((req, res, next) => {
      const rawUrl = req.url?.split("?")[0] ?? "";
      let pathname = "";
      try {
        pathname = decodeURIComponent(rawUrl);
      } catch {
        next();
        return;
      }

      if (!pathname.startsWith("/gallery-images/")) {
        next();
        return;
      }

      const relativePath = pathname.slice("/gallery-images/".length);
      const filePath = path.resolve(galleryImagesDir, relativePath);
      const insideGallery =
        filePath === galleryImagesDir || filePath.startsWith(`${galleryImagesDir}${path.sep}`);
      if (!insideGallery) {
        res.statusCode = 403;
        res.end("Forbidden");
        return;
      }

      fs.stat(filePath, (statError, stat) => {
        if (statError || !stat.isFile()) {
          next();
          return;
        }

        res.setHeader("Content-Type", contentTypeForGalleryAsset(filePath));
        res.setHeader("Cache-Control", "no-cache");
        fs.createReadStream(filePath).pipe(res);
      });
    });
  },
});

// Record the actual checked-out source only for clean builds; unknown is safer than a false revision.
const checkedOutRevision = (): string => {
  try {
    const git = (...args: string[]) => execFileSync("git", args, { cwd: rootDir, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
    if (git("status", "--porcelain", "--untracked-files=normal", "--", "../src", "src", "../packages", "vite.config.ts", "package.json", "package-lock.json", "../package.json", "../package-lock.json")) return "";
    const revision = git("rev-parse", "HEAD");
    return /^[a-f0-9]{40}$/.test(revision) ? revision : "";
  } catch { return ""; }
};

// Each worker has its own Rollup module graph. Limit simultaneous Pages
// bundles as well as file operations within each one to bound peak memory.
let activePagesWorkers = 0;
const pendingPagesWorkers: Array<() => void> = [];
function pagesWorkerSlot(): import("vite").Plugin {
  let acquired = false;
  return {
    name: "math3d-pages-worker-slot",
    async configResolved(config) {
      // Vite 7 tracks nested workers in bundleChain. A child must be able to
      // finish while its parent holds a slot, so only queue top-level entries.
      if (!("bundleChain" in config) || !Array.isArray(config.bundleChain) || config.bundleChain.length !== 1) return;
      if (activePagesWorkers < 2) activePagesWorkers++;
      else await new Promise<void>((resume) => pendingPagesWorkers.push(resume));
      acquired = true;
    },
    closeBundle() {
      if (!acquired) return;
      acquired = false;
      const resume = pendingPagesWorkers.shift();
      if (resume) resume();
      else activePagesWorkers--;
    },
  };
}

// https://vitejs.dev/config/
export default defineConfig({
  define: { "import.meta.env.VITE_MATH3D_BUILD_REVISION": JSON.stringify(checkedOutRevision()) },
  base: "./",        // 👈 IMPORTANT for Electron / file://
  plugins: [
    threeTextureCleanup(),
    react({ babel: id => /[\\/]src[\\/]App\.tsx$/.test(id) ? { plugins: [appCallbackScopes] } : {} }),
    galleryImagesDevServer(),
  ],
  optimizeDeps: { exclude: ["three"] },
  // Atlas browser specifications are owned by playwright.atlas.config.ts.
  // Keep the normal Vitest defaults and all renderer unit tests intact.
  test: { exclude: [...configDefaults.exclude, "**/tests/atlas-browser/**"] },
  // Many worker bundles concurrently traverse Core. Bound each Rollup queue so
  // Windows can open the renderer and worker modules without exhausting file handles.
  worker: {
    plugins: () => process.env.npm_lifecycle_event === "build:web:pages" ? [pagesWorkerSlot()] : [],
    rollupOptions: { maxParallelFileOps: 16 },
  },
  build: {
    chunkSizeWarningLimit: 2400,
    rollupOptions: {
      maxParallelFileOps: 64,
      output: {
        manualChunks(id) {
          const mod = id.replace(/\\/g, "/");

          // Surface controls load when their docks are used, outside the application entry.
          if (mod.endsWith("/src/surfacePanels.tsx")) return "surface-panels";
          if (mod.endsWith("/src/surfacePanelShared.tsx")) return "surface-panel-shared";

          // Both Mesh and Services register providers at startup. The registry
          // must be initialized before either feature executes its module body.
          if (mod.endsWith("/src/features/computeCenter/scientificJobTelemetry.ts")) return "shared-telemetry";
          if (mod.endsWith("/src/mesh/StudyMeshContext.ts")) return "study-mesh-context";

          // Shared document definitions must initialize before feature singletons.
          // Resource transfer makes Graph and Mesh depend on the same core types;
          // allowing Rollup to absorb them into a UI feature creates an init cycle.
          if (mod.includes("/packages/core/src/")) return "shared-core";
          if (mod.includes("/packages/kernel/src/")) return "shared-kernel";
          // Document and block editors share Workbook constants. Keep these
          // definitions outside UI chunks so their catalogs initialize first.
          if (mod.includes("/packages/workbook/src/")) return "shared-workbook";

          // Keep the CommonJS base-64 helper out of feature-services. React's
          // CJS bridge also uses that helper; assigning it to a feature chunk
          // creates a cycle that runs feature UI before React is initialized.
          if (mod.includes("/node_modules/base-64/")) return "vendor-compat";
          if (mod.includes("/node_modules/three/examples/")) return "vendor-three-examples";
          if (mod.includes("/node_modules/three/src/renderers/")) return "vendor-three-renderers";
          if (mod.includes("/node_modules/three/")) return "vendor-three-core";
          if (mod.includes("/node_modules/react/") || mod.includes("/node_modules/react-dom/")) {
            return "vendor-react";
          }
          if (mod.includes("/node_modules/d3/")) return "vendor-d3";

          if (mod.includes("/src/components/VolumeViewer.tsx") || mod.includes("/src/scene/volume/")) {
            return "feature-volume";
          }
          if (mod.includes("/src/components/WorkbookPanel.tsx") || mod.includes("/src/workbook/")) {
            return "feature-workbook";
          }
          if (
            mod.includes("/src/components/GeometryViewer.tsx") ||
            mod.includes("/src/components/ConstructionLabPanel.tsx") ||
            mod.includes("/src/components/StereometryAnalyzerPanel.tsx") ||
            mod.includes("/src/geometry/")
          ) {
            return "feature-geometry";
          }
          if (
            mod.includes("/src/components/SurfaceViewer.tsx") ||
            mod.includes("/src/components/ParamSurfaceViewer.tsx") ||
            mod.includes("/src/math/")
          ) {
            return "feature-surfaces";
          }
          if (
            mod.includes("/src/components/") &&
            !mod.includes("/src/components/SurfaceViewer.tsx") &&
            !mod.includes("/src/components/ParamSurfaceViewer.tsx") &&
            !mod.includes("/src/components/VolumeViewer.tsx") &&
            !mod.includes("/src/components/WorkbookPanel.tsx") &&
            !mod.includes("/src/components/GeometryViewer.tsx") &&
            !mod.includes("/src/components/ConstructionLabPanel.tsx") &&
            !mod.includes("/src/components/StereometryAnalyzerPanel.tsx")
          ) {
            return "feature-ui";
          }
          if (mod.includes("/src/services/")) return "feature-services";
          if (mod.includes("/src/mesh/")) return "feature-mesh";
          if (
            mod.includes("/src/d3/") ||
            mod.includes("/src/screens/MobiusScreen.tsx") ||
            mod.includes("/src/screens/ChebyshevScreen.tsx")
          ) {
            return "feature-complex";
          }
          return undefined;
        },
      },
    },
  },
  server: {
    allowedHosts: publicHosts,
    proxy: workerProxy,
  },
  preview: {
    proxy: workerProxy,
  },
  resolve: {
    alias: {
      "@math3d/core": path.resolve(rootDir, "../packages/core/src"),
      "@math3d/kernel": path.resolve(rootDir, "../packages/kernel/src"),
      "@math3d/renderer-web": path.resolve(rootDir, "../packages/renderer-web/src"),
      "@math3d/ui": path.resolve(rootDir, "../packages/ui/src"),
      "@math3d/workbook": path.resolve(rootDir, "../packages/workbook/src"),
      "@math3d/api-client": path.resolve(rootDir, "../packages/api-client/src"),
      // Mobile model tests mock Expo from the workspace root. Resolve imports
      // below apps/mobile to the same package instance so the mock applies.
      "expo-file-system": mobileDependency("expo-file-system"),
      "expo-sharing": mobileDependency("expo-sharing"),
      three: path.resolve(rootDir, "node_modules/three"),
    },
  },
});
