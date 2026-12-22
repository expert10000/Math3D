# Portable section studies

The workflow is available in Graph under **Graph toolstrip → Panel → Study · Sections**. Kernel Lab exposes numerical continuation under **Notebook → Sections and continuation**. The existing scene language and native command registry remain available.

## Two planes through a ring

1. Set the major radius to 3, the tube radius to 1 and the height to 0.6. Choose the branch of radius 3.8. Click **Add to Graph**. Set h to 0 and add a second circle. The two planes share the ring while retaining independent heights. **Fork as new object** makes an independent target.
2. Set R to 4 and choose **Preview regeneration**. Check both commands. Cancel leaves both objects untouched. Apply changes both in one Graph transaction. Use **Undo regeneration** before any further Graph edit to restore the previous objects and links.
3. A tangent produces one circle. An empty cut cannot replace a valid circle. If a target was edited independently, retain it by forking. Detach removes only the dependency. Review archived receipts before recomputing.
4. Switch between XY, projected 3D and both views. Drag the plane or enter an exact numeric value. Escape during a drag restores the old setting. Saved section parameters are binary64 values.
5. Expand **Numerical and provider evidence**. Compare the branch discriminant and the two rational offsets separately. An engine without a matching exact offset reports unverified. Irrational offsets can remain unverified even on an engine that agrees on the determinant. Neither check certifies the mesh or a full trace.

## Transfer to another machine

**Save section** retains the local editor recipe. **Portable study and report → Save study in Projects** creates a separate native Project in the gallery. **Export study** creates a JSON file for transfer. The snapshot includes the current self-contained Graph and linked Curve documents, revision-bound relations, parameter history, optional loop report and saved comparison evidence. It uses versioned Project Notes to carry the recipe. Keep those notes intact. The original active project stays open.

On another machine use **Review study file** to validate the Project, inspect its document count and add it with **Import into Projects**. Open the saved Graph via the Projects Gallery and return to Sections. The regular Project importer also accepts the file. An existing ID is protected from accidental replacement. Imported engine answers are historical. Rechecking requires an explicit request.

A snapshot supports up to twelve linked sections, 60 parameter states and the existing Project Note limits. External point tables need the full project resource workflow. For a ring, use [the mesh package](ring-mesh-sections.md) to include the Surface and Mesh. Graph → Study → Experiments remains available for other revolution workflows.

## Curves and numerical diagnostics

- On an implicit section choose a regular walk before promotion. The sample chart shows per-surface residuals. At a split or an ambiguous match, choose a walk again. Reversing a walk reverses the lifted sample order.
- For y = 2ax − a² the envelope is y = x² with x in the driver interval. **Use envelope** retains the interval [−2,2] inside the larger display square. Explicit removal of the driver bounds is available.
- Select a parametric figure eight in Graph. In Portable study, choose **Find closed visits**, then a lobe. Its signed area has magnitude 4/3. Reverse traversal and capture again before export. Compare the selected interval in the saved Curve and report.
- Use **Trace branch** after editing F(x,y). Accepted and rejected steps remain distinct. The arc column is the cumulative chord length. The event bracket is local sampling information. An unresolved or singular event requires further analysis. Local refinement can miss small components and isolated contacts.

## Qualification

Run `node tools/math/curveAcceptance.mjs` for the inventory and native suites. After a production web build, use `node tools/math/curveAcceptance.mjs --web` or run the Kernel Playwright suite. Record the actual revision, runtime, OS and external engine versions. Keep installed desktop, physical device and live-engine checks separate from browser and fixture coverage.
