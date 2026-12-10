# Scientific Volume component selection

Imported RAW+JSON, NPY+JSON and VTI tuples can be inspected one scalar component at a time. Use **Inspector → Geometry → Field → Scalar component**, or the same selector in **Provenance → Import / Export**. The interface numbers components from 1; serialized `selectedComponent` is zero-based.

The selected component drives slices, probes, rendering, isosurfaces and analysis. Selection preserves Float64 and 32-bit integer distinctions, spatial transforms, units and component-specific sentinel masking. The original interleaved typed samples remain intact. Scientific NPY/VTI/RAW exports explicitly retain **all original components**, including their original scalar type and missing-value sentinel.

Selection is a source-definition change. Even two components with identical values have distinct Volume revisions, so previous analysis, probes, masks and derived results cannot silently qualify for another component. Workspace JSON records the selected index and original component count without embedding dense samples. Undo/redo and Restore last recover the selection while the session source remains available. After a reload, reimport the same original scientific files, then restore the saved workspace. A loaded original can reconstruct an evicted component snapshot; its reconstructed samples and spatial fingerprint must match before any viewer state changes. Changed values, units or a conflicting serialized recipe are refused.

Native Project resources currently save the **active scalar component**, with its source recipe and label. They do not archive the original interleaved import for further component selection. Keep the original scientific file or export all original components for that purpose. Resampling produces a separate scalar grid; original-source component selection and all-component export no longer apply to that derived grid. True out-of-core loading remains separate work.

Validation:

- `scientificIO.test.ts` covers precision, missing values, unchanged authoritative exports, invalid selection and identical-valued component identity.
- `workspaceRestore.test.ts` covers selection restoration without a cached snapshot, changed samples/units, and conflicting recipes.
- `volume-components.spec.ts` uses real file dialogs/IPC for a three-component Float64 RAW fixture, publishes selected-component analysis, invalidates it on an identical-valued channel, checks undo/redo, reload/reimport restoration, and reads every value from the resulting all-component NPY export.

```text
npm run test:volume:components
npm --prefix renderer test -- src/volume/scientificIO.test.ts src/volume/workspaceRestore.test.ts
```

The component UI regression is also included in `test:volume:v1:e2e`.
