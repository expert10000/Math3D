# Native Journey contract lab

Self-contained mocks for the [design](../../docs/ASTRA_NATIVE_JOURNEYS_ROADMAP.md). Run from the repository root with Node 22 or newer. The roadmap retains the design pin's line numbers. The anchor test checks that each named owner is still present in its source file.

```sh
node --test prototypes/native-journeys/*.test.mjs
node prototypes/native-journeys/standalone.mjs > /tmp/journey.html
```

Open the generated HTML locally. Select **Guided**, **Open in workspace**, then **Inspect in Mesh**. Pick **Face 23** and **Return to Plot**. Row 2 should be selected. Advance to Axis, switch to Split and move the probe. Simulate a source edit to see historical mode, then Reset. This schematic uses five invented samples, simple SVG diagrams and no native viewer. Steps are unlocked for inspection. Historical mode intentionally keeps the last sample visible with navigation disabled.

| Files | Exercise | Boundary |
|---|---|---|
| `anchors.test.mjs` | Roadmap paths, lines and symbols | Source existence only |
| `workspace.mjs`, `workspace.test.mjs` | Host swap, cancellation, reference restoration, view checks and detours | Single opaque mock host, synchronous install, token acknowledgement |
| `links.mjs` | Selection from all three origins, gaps, stale guards and seams | Receives verified tuples, no computation of mesh ancestry |
| `builder.mjs`, `journal.mjs`, `journal.test.mjs` | All four typed routes, branch history, replay, recovery, paired evidence | Fixture events and bytes. Native validation and integration remain open |
| `index.html`, `demo.mjs`, `standalone.mjs` | Bent tube navigation, modes, stale state, linked picks | Uses compile, navigate and linkIndex. Portal, dock resizing, editing and full persistence are design specifications |

Optional isolated browser check on Linux, with dependencies outside the checkout.

```sh
npm install --prefix /tmp/jn-browser --ignore-scripts --no-audit --no-fund playwright-core@1.58.2 @sparticuz/chromium@143.0.4
node prototypes/native-journeys/browser-check.mjs /tmp/jn-browser /tmp/journey.html
```

The browser check runs against the generated HTML at 1440 × 900 and 360 × 640. Its name and location keep it out of the Node unit glob and existing application suites.
