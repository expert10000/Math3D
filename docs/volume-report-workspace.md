# Volume Report workspace

Open **Volume → Reports** in the navy/teal field toolbar. **Open beside viewer** places the report next to the live slice and spatial panes, following Geometry's report workflow. Drag the divider or focus it and use Left/Right to resize; Home/End select the minimum/maximum report width. Expand/Restore changes the workspace size. Escape closes the linked workspace and returns to the inspector. On narrow screens the report occupies the available screen. **Expand** in the inspector also retains the standalone report view.

The Analysis, Views, Lineage, Saved and Compare tabs support Left/Right/Home/End. Opening a report does not compute new analysis. Use **Open Analysis → Run analysis** to record numerical results for the current source and settings.

- **Analysis** retains the feature library, qualified numerical tables, status colors, charts, derivative maps, comparison heatmaps and report exports.
- **Views** captures the currently visible slice/3D canvases with their source revision, slice coordinates and displayed scale. Choose Quad to include all four panes. A changed or affected grid requires a fresh capture. Images document the display and do not independently verify mathematical results.
- **Lineage** lists source revisions and report freshness, including derived surfaces. Selecting an entry returns to the corresponding analysis report. The selected report's parameters, dependencies and method remain available.
- **Saved** stores an immutable copy of the selected report, including qualified images when enabled. Up to eight snapshots / 3 MiB are retained in the current app profile. A storage error leaves existing snapshots intact. JSON export is the portable copy. Captured image galleries load on demand.
- **Compare** compares a saved report with the live selected report or another saved report. Numeric deltas require the same Volume ID, report kind, method, parameters and unit, with current recorded evidence at each capture. Source revisions and source content fingerprints may change; grid dimensions and analysis settings must still agree. Missing or incompatible quantities receive no delta. A zero baseline receives no percentage change. Unchanged rows are hidden by default. Comparison CSV includes the qualification for each quantity.

Saved status describes the capture time, rather than asserting freshness against the live field. This snapshot comparison does not register or resample fields; spatial Volume A/B comparison remains a separate feature report. Numerical report freshness checks and withholding rules apply in every layout.

Focused tests cover persistence limits, immutable captures, actual field-offset deltas, source/method/settings/unit incompatibility and zero baselines. Electron checks cover linked resizing, tab keyboard navigation, captures, snapshots, mobile layout, reload persistence and the existing scientific-report/export flow.
