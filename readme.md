# Math3D

**[Math3D Roadmap →](docs/ROADMAP.md)** · [Next batch](docs/ROADMAP.md#next-batch) · [Acceptance tests](docs/ROADMAP.md#acceptance-tests) · [PR ledger](docs/ROADMAP.md#pr-ledger)

[![CI](https://github.com/expert10000/Math3D/actions/workflows/ci-build-and-worker-smoke.yml/badge.svg)](https://github.com/expert10000/Math3D/actions/workflows/ci-build-and-worker-smoke.yml) [![Docs](https://github.com/expert10000/Math3D/actions/workflows/docs-pages.yml/badge.svg)](https://github.com/expert10000/Math3D/actions/workflows/docs-pages.yml) [![Latest release](https://img.shields.io/github/v/release/expert10000/Math3D?display_name=tag)](https://github.com/expert10000/Math3D/releases/latest) [![Downloads](https://img.shields.io/github/downloads/expert10000/Math3D/total)](https://github.com/expert10000/Math3D/releases) [![License](https://img.shields.io/github/license/expert10000/Math3D)](https://github.com/expert10000/Math3D/blob/main/LICENSE)
[![Ask DeepWiki](https://deepwiki.com/badge.svg)](https://deepwiki.com/expert10000/Math3D)

<p align="right">
  <a href="https://app.math3dlab.com/"><img src="docs/assets/readme/open-web-app.png" width="151" height="34" alt="Open Web App" /></a>
  <a href="https://math3dlab.com/"><img src="docs/assets/readme/math3d-website.png" width="156" height="34" alt="Math3D Website" /></a>
  <a href="https://github.com/expert10000/Math3D/releases"><img src="docs/assets/readme/downloads.png" width="124" height="34" alt="Downloads" /></a>
  <a href="https://expert10000.github.io/Math3D/"><img src="docs/assets/readme/documentation.png" width="80" height="34" alt="Docs" /></a>
  <a href="https://expert10000.github.io/Math3D/surface-handbook/surfaces/catalogue/"><img src="docs/assets/readme/surface-handbook.png" width="177" height="34" alt="Surface Handbook" /></a>
  <a href="https://expert10000.github.io/math3d-surface-atlas/"><img src="docs/assets/readme/open-surface-atlas.png" width="175" height="34" alt="Open Surface Atlas" /></a>
</p>

Math3D is an interactive geometry app (Electron + React) with browser mode support.

[Math3D website](https://math3dlab.com/) · [Web app](https://app.math3dlab.com/)

<p align="center">
  <img src="docs/assets/screenshots/desktop/math3d-desktop-surface-grid.png" width="86%" alt="Math3D surface with three coordinate grids" />
</p>

## Highlights

- Explicit, implicit, parametric, spline, and Weierstrass surface workflows
- Interactive three.js viewport with geometry/object gallery
- Live procedural construction objects with dependency-graph recompute
- Python worker pipeline for CGAL/VTK-backed operations
- Desktop (Electron) and browser deployment modes

## Preview

<p align="center">
  <img src="docs/assets/screenshots/desktop/math3d-desktop-explicit-monkey-preview.png" width="31%" alt="Explicit surface preview (monkey saddle)" />
  <img src="docs/assets/screenshots/desktop/math3d-desktop-implicit-gyroid-preview.png" width="31%" alt="Implicit surface preview (gyroid)" />
  <img src="docs/assets/screenshots/desktop/math3d-desktop-parametric-klein-bottle-preview.png" width="31%" alt="Parametric surface preview (Klein bottle)" />
</p>
<p align="center">
  <img src="docs/assets/screenshots/desktop/math3d-desktop-constructed-rotational-hyperboloid-preview.png" width="31%" alt="Constructed rotational surface preview (hyperboloid)" />
  <img src="docs/assets/screenshots/desktop/math3d-desktop-weierstrass-helicoid-preview.png" width="31%" alt="Weierstrass surface preview (helicoid)" />
  <img src="docs/assets/screenshots/dev/math3d-dev-surface-wave-preview.png" width="31%" alt="Explicit wave surface preview" />
</p>

Full gallery catalog: [GALLERY.md](GALLERY.md)  
Regenerate thumbnails with Playwright: `npm run test:app:e2e:thumbnails`

Requirements:
- Node.js 24 or newer
- npm 10 or newer

Documentation:
- GitHub Wiki: https://github.com/expert10000/Math3D/wiki
- Developer notes and change log: [dev.md](dev.md)
- Repository folder guide: [docs/repository-layout.md](docs/repository-layout.md)

## Verified quantum scenes from Theory Lab

Math3D desktop can open a verified `quantum-scene/v1` or `quantum-scene/v2` `.qscene` folder with
**File → Open Theory Lab quantum scene (.qscene)**. Theory Lab's **Scenes** page can export bounded
square, honeycomb, and simple-cubic geometry examples; saved numerical scenes
also support a direct **Open in Math3D** checkout handoff. The read-only viewer
inspects supplied sites, links, cells, basis identities, translations and units,
and can preview a bounded derived open supercell. It does not infer chemistry,
expand supplied bonds, or create periodic-wrap bonds. Native 1D and periodic
lattice metadata remain outside the frozen v1 contract.

To try the supplied scenes immediately, choose **File → Verified quantum examples**
(or search that name in the command palette). The desktop app bundles nine pinned
Theory Lab exports: QWZ Berry curvature and bands, SSH chain and bands, and
hydrogenic 1s/2s/2p/3p/3d fields. Each example is hash-verified before opening;
the QWZ curvature scene includes supplied reciprocal vectors. Your own Lab
exports still use **Open Theory Lab quantum scene (.qscene)** or **Open in Math3D**.

For producer-neutral `scientific-scene/v1`, use **File → Verified quantum examples → Publish with reference Python script…** with an independently installed Python 3.10+ executable and the offered `sincos-grid.json` sample. Approve the explicit run, inspect the verified 2D surface, and reopen its `.sscene` folder with **File → Open scientific scene (.sscene)**. In **Projects**, the Verified scene links card near the top separates the two folder commands and reopens saved links after source verification. **Contents → Scientific scenes** can attach the open verified source as a compact link; save the Project to retain it. No arrays are copied into Project JSON. See the [Python publication workflow](docs/scientific-scene-python-job-workflow.md).

For 3D fields, open **Graphs → Scientific Field Explorer → Dataset library → Built-in scenes**. The small portable `.sscene` bundles are also in [examples/scientific-scenes](examples/scientific-scenes/README.md); choose one of those folders with **Browse scientific scene** when opening from disk.

For a hands-on test of **both** a Theory Lab `.qscene` and a Python `.sscene` in the installed desktop app, follow the [scene walkthrough](docs/theory-lab-python-scene-walkthrough.md). It includes Project restart, exact-source relink and a reversible missing-source check.

M3D-Q05 adds a separate **Reciprocal space** view for supplied SSH 1D,
square, honeycomb, cubic and QWZ primitive-zone guides. Verified k-point and
path selection reports source IDs and reciprocal units. SSH uses a narrow v2
scene extension; v1 remains strict. Native 1D lattice metadata remains a
separate M3D-Q04 gap.

Follow [the Lab-to-Math3D lattice walkthrough](docs/quantum-lattice-usage.md)
for exact steps, build requirements, saved-run distinctions and verification.

For Rice–Mele convergence studies, select a verified plot point and choose
**Open selected run in Theory Lab**. On first use Math3D accepts either the
installed `Quantum Hamiltonian Lab.exe` or a built Lab checkout. To inspect or
change the target later, open **Settings → Theory Lab installation** and use
**Validate again** or **Choose installed application…**. The selected run ID
and result hash are checked again by Lab. The
[scene walkthrough](docs/theory-lab-python-scene-walkthrough.md#d-ricemele-convergence-lab--verified-export--math3d)
includes an installed-to-installed acceptance path.

## Install

```bash
git clone https://github.com/expert10000/Math3D.git
cd Math3D
npm install
```

These commands only clone the repo and install Node dependencies. They do not start the app.

Quick start after install (pick one):
- Desktop from source: `npm run build:core` once, then `npm start` for fast launches; use `npm run dev` for hot reload.
- Browser local: `npm run dev:web`
- Browser + Docker: `docker compose -f docker-compose.web.yml up --build`

## Run

### Desktop dev mode (recommended for feature work)

Start desktop + renderer hot-reload together:

```bash
npm run dev
```

Dev startup retains the Vite and Electron caches between launches. If a cache becomes stale, run `npm run dev:reset-cache` once before restarting. Set `MATH3D_OPEN_DEVTOOLS=1` to open DevTools automatically; it otherwise stays closed at startup.

What this does:
- starts Vite renderer on `http://127.0.0.1:5174` (strict port)
- starts Electron main process and points it to that dev renderer

If you had old dev sessions open, close them first. If needed, clear stale local listeners on `5173-5176` before relaunching.

Windows note:
- if Electron ever starts in Node mode, clear this env var and relaunch:

```powershell
Remove-Item Env:ELECTRON_RUN_AS_NODE
```

Mesh benchmark location in dev mode:
- open right panel `Inspector`
- select `Object`
- scroll to `Mesh Performance`
- use benchmark buttons: `50k triangles`, `250k triangles`, `1M triangles`, etc.

### Geometry construction system

Procedural geometry mode supports dependent mathematical construction objects:
- midpoint, line, parallel, perpendicular, circle, angle bisector, tangent, and normal
- construction-to-construction chains such as `A/B -> midpoint -> circle -> tangent`
- live recompute through a dependency graph when source objects move
- dependency inspector nodes and edges for tracing construction inputs and outputs

### Run modes (quick guide)

| Mode | Where it runs | Worker/Python setup needed on host? | When to use |
| --- | --- | --- | --- |
| Desktop (installer, Windows) | Installed desktop app | No. Worker is embedded in installer build (`resources/python-worker/worker.exe`) | End-user desktop usage without local Python setup |
| Desktop (local source run) | Electron launched from repo | Yes by default for CGAL/VTK: Python + worker deps. Optional: use local `worker.exe` instead | Desktop development from source |
| Browser (local) | Your local browser + local Node proxy | Yes for CGAL/VTK: provide one backend (`worker.exe` or Python + deps) | Fast local web development and testing |
| Browser + Docker | Browser UI on host, backend in container | No on host. Backend is inside Docker image (Python venv + deps) | Self-contained, reproducible web runtime |

Worker setup details:
- Desktop installer (`npm run dist` output): bundled `worker.exe` is included, so no separate Python/worker install on user machine.
- Desktop local source run (`npm run build` / `npm run dev`):
  - default (`MATH3D_WORKER_MODE=auto`): uses Python script backend in dev, so install Python deps (`numpy scipy sympy pygalmesh vtk`)
  - optional exe path: `npm run build:python-worker` then set `MATH3D_WORKER_MODE=exe`
- Browser local (`npm run dev:web` or `npm run preview:web`): `/api/worker` proxy needs one local backend:
  - exe backend: `npm run build:python-worker` and set `MATH3D_WORKER_MODE=exe`
  - Python backend: install Python deps and use `MATH3D_WORKER_MODE=python` (or `auto`)
- Browser + Docker (`docker compose -f docker-compose.web.yml up --build`): container already provides Python backend; host machine does not need local worker/Python.

How `worker.exe` is created:
- Build command: `npm run build:python-worker` (runs `python python/worker/freeze.py` via PyInstaller).
- Output: `build/python-worker-dist/worker/worker.exe` plus its native runtime files.
- Optional smoke verification: `npm run build:python-worker:smoke`.
- Installer packaging (`npm run dist`) already builds and embeds this artifact into `resources/python-worker/worker.exe`.

Environment variable notes:
- `MATH3D_PYTHON` affects runtime only for the Python-script backend.
- `MATH3D_PYTHON` does not control `npm run build:python-worker`; that build uses `python` from the active shell/PATH.
- Resolution defaults differ by runtime:
  - desktop local `auto` -> Python-script backend
  - browser local proxy `auto` -> prefer local `worker.exe`, fallback to Python-script backend

Python dev environment prep (Windows + Conda):
```powershell
conda create -n math3d-cgal python=3.11 -y
conda activate math3d-cgal
python -m pip install --upgrade pip
python -m pip install numpy scipy sympy vtk pyinstaller
python -m pip install pygalmesh
$env:MATH3D_PYTHON = (Get-Command python).Source
```

Notes:
- `pyinstaller` is needed when building `worker.exe` (`npm run build:python-worker`).
- `pygalmesh` is optional for many flows; if unavailable, `mesh.generate` may be unavailable while preview/VTK workflows still work.

### Desktop app (Electron)

```bash
npm run build:core
npm start
```

Run `npm run build:core` again after source changes. `npm start` launches the compiled app without rebuilding it.

For packaged installers:

```bash
npm run dist
```

Current packaged installer target is Windows (NSIS `.exe`). The [installed-app
signoff steps](docs/theory-lab-python-scene-walkthrough.md#d-ricemele-convergence-lab--verified-export--math3d)
build the full Math3D installer and exercise its handoff to a clean installed Lab.

### Browser app (web)

Development:

```bash
npm run dev:web
```

Production static build:

```bash
npm run build:web
npm run preview:web
```

Static output is written to `apps/web/dist/`.

### Browser app in Docker (self-contained)

```bash
docker compose -f docker-compose.web.yml up --build
```

Open:

- App: `http://localhost:4173`
- Worker diagnostics: `http://localhost:8787/api/worker/diagnostics`

Notes:
- This Docker flow is self-contained (Node + Python deps inside container).
- Linux containers use `python` worker mode; they do not run Windows `worker.exe`.

### Public frontend publish (GitHub Pages)

- CI deploys docs plus public frontends via `.github/workflows/docs-pages.yml`:
  - browser app: `https://expert10000.github.io/Math3D/app/`
  - landing page: `https://expert10000.github.io/Math3D/landing/`
- Manual local build for that Pages frontend layout:

```bash
npm run build:web:pages
```

Note:
- GitHub Pages serves static files only. Worker-backed API routes (`/api/worker`) are not included there unless you host a separate backend proxy/service.

### Public marketing site (independent app)

- Promo site source: `apps/public-site/src/`
- Promo site build output: `apps/public-site/dist/`
- Local dev: `npm run dev:public-site`
- Build: `npm run build:public-site`
- Preview build: `npm run preview:public-site`

## Python worker modes

Math3D browser mode uses a local proxy (`/api/worker`) for CGAL/VTK-backed operations.

### Self-contained worker (recommended)

Build bundled worker executable:

```bash
npm run build:python-worker
```

Run web mode with bundled executable backend:

```powershell
$env:MATH3D_WORKER_MODE = "exe"
npm run preview:web
```

### Python-script backend (optional)

Install worker dependencies:

```bash
python -m pip install numpy scipy sympy pygalmesh vtk
```

Optional Python path override:

```powershell
$env:MATH3D_PYTHON = (Get-Command python).Source
```

## Tests

```bash
npm --prefix renderer run test
npm run test:app:startup:smoke
npm run test:app:geometry:smoke
npm run test:release:smoke
```

Release confidence checks and clean-profile installer launch verification are documented in
[`docs/release-smoke-tests.md`](docs/release-smoke-tests.md).

## Docs

[Scientific platform roadmap, 2.0 foundation to 2.3+](docs/scientific-platform-roadmap-2.0-2.3.md)
reconciles the platform proposal with current capability, workflow, Project,
API, worker, and release evidence.

[Graph2D architecture, schemas, algorithms and platform parity](docs/graph2d-architecture-schema-algorithms-parity.md)
includes current handoff, mathematical limits and release evidence. Sequencing is maintained in the
[Graph2D roadmap](docs/math3d-graph2d-desktop-mobile-roadmap.md).

```bash
npm run docs:build
```

## License

Math3D and its combined release distributions are licensed under
GPL-3.0-or-later. See [LICENSE](LICENSE), [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md),
and [SOURCE_OFFER.md](SOURCE_OFFER.md). The two-path policy and executable
compliance plan are documented in
[docs/licensing-and-distribution-roadmap.md](docs/licensing-and-distribution-roadmap.md).

Material previously published by the Math3D project under Apache-2.0 retains
that license; its text is preserved in [LICENSES/Apache-2.0.txt](LICENSES/Apache-2.0.txt).
When that material is distributed as part of Math3D together with GPL-covered
CGAL or pygalmesh components, the combined work is distributed under GPLv3 or
later while component notices remain in force.
