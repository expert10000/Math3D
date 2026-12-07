# Curves Reports

Open **Curves → Reports ↗** in the module toolbar, or use **Reports ↗** beside the viewport's Display controls. This opens a dedicated report workspace with the interactive source curve on the left and the report on the right. At narrow widths the viewer stacks above the report.

- **Overview** shows result counts, current evidence, saved references, and warnings.
- **Results** provides search, All results / Saved results filtering, and individual result details. Qualified results include quantitative summaries, recorded sample charts, and uncertainty. Computation details retain source revision, result key, engine, method, and version.
- **Source & quality** records the source definition, domain, units, sampling, derivative availability, dependencies, and verification limits.

Use **Open Analysis** to apply a preset and create result records. **Save result reference** keeps the result's identity in the existing Curve workspace. References survive a reload; result values must be recomputed when they are unavailable in the new session.

**Export report HTML** downloads a standalone printable document containing the current filtered result list, source basis, qualified measurements, and sample charts. Open it in a browser to print or save as PDF. Each result also offers the existing qualified JSON, CSV, and common evidence receipt exports.

Historical and unavailable records retain provenance and status but withhold quantitative summaries and charts. A sampling tolerance is not a proven mathematical error bound.

**Fit curve**, **Expand / Restore**, the close button, and Escape control the report workspace. Closing restores focus to its opening control.

Validation: `npm --prefix renderer test -- src/components/CurveReportsPanel.test.tsx src/curveAnalysis/resultQualification.test.ts src/curveAnalysis/resultLifecycle.test.ts` and `npx playwright test tests/e2e/curve-reports.spec.ts --reporter=list`.
