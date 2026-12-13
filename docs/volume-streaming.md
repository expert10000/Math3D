# File-backed Volume regions

In desktop Volume, open **Inspector → Provenance → File-backed regions → Open streamed file**. Choose RAW with its JSON spatial sidecar, or an uncompressed C-order NPY file with an optional matching sidecar. Opening reads metadata and pins a native file handle; it does not read the full payload. Choose a zero-based region start, a size from 1 to 128 on each axis, and a source component, then **Load region**.

Only that scalar region enters the viewer. Its label records the original file indices and selected component. Spatial placement includes the original origin, signed spacing, direction matrix and cell/point centering. Float64 and 32-bit integer samples retain their precision; missing-value sentinels become NaN in the working region. File size does not determine the resident scalar allocation: the largest region is 128³ samples, at most 16 MiB, plus native row scratch of at most 64 KiB. IPC, rendering, managed history and analysis have additional allocations.

**The Analysis inspector, isosurfaces, native Project resources and scientific exports cover the loaded region only.** Exported dimensions and origin describe that region. Source provenance retains the full file dimensions, original indices and component count. The separate whole-file scan reports counts and range. Contours across region boundaries, automatic GPU brick paging and full-source Project archiving are deferred. Compressed/Fortran NPY, 64-bit integer NPY, and ASCII/appended/compressed VTI are outside this seekable reader.

Cancel interrupts the native row loop and withholds partial output. Changing region settings or the active Volume also withholds superseded replies. Only one read per window runs at a time; the client serializes replacements. A completed region stays available after **Close file**. Window closure releases its native file handle. Opening a replacement that fails validation leaves the existing session intact.

Native file sessions use window-owned random capabilities; read requests contain no paths. The original source and sidecar file identities, sizes and timestamps are checked before and after a region read. Changed, replaced or truncated sources must be reopened. The stable version token describes this file generation and normalized metadata; it is **not** a cryptographic receipt of the complete payload. Compact workspace history can retain loaded regions in the existing bounded session cache; reopening a file and loading the same region reproduces the same generation identity. The source file itself is never embedded in workspace JSON.

## Scan a whole file for range and threshold counts

After opening a streamed file, select a source component and enter a finite
**Threshold** under **Whole-file scan**, then choose **Scan whole file**.
Use **Add threshold** to compare up to 16 distinct values in the same scan.
The result reports one set of finite and missing counts and extrema, and how
many finite samples are below, equal to, or above each threshold. The table
follows the order of the inputs. Nonfinite values
and a declared missing-value sentinel count as missing. An empty finite range
is shown as unavailable. The result identifies the file dimensions, component,
thresholds, units and source version. The displayed region remains available.

The native process reads the payload sequentially in chunks aligned to complete
interleaved samples. Input scratch is at most **1 MiB** and the renderer receives
progress and scalar summary values. All thresholds share one payload pass.
Duration depends on file size, storage speed, interleaved component count, and
the number of thresholds. There is one active file operation per window.
Cancel, close, component or threshold edits, and detected source or
sidecar changes withhold a pending result. Whole-file percentiles and scan
export are deferred.

### Count iso crossings

With one threshold, select **Count iso crossings** to count strict crossings
along each source-index axis and in total. Both edge endpoints must be finite
and on opposite sides of the level. This includes edges that cross read-chunk
boundaries and the edges between different resident regions.

The optional count uses up to two 1 MiB read buffers. X edges use adjacent
samples in file order. Y and Z use shifted reads into one reusable buffer,
so total input reads can reach three times the payload. Scan provenance shows
the additional neighbor bytes and scratch. Results contain scalar counts.

### Measure a threshold region

For a cell-centered file and one threshold, select **Measure threshold region**
and choose **Scan whole file**. The result gives the physical volume of finite
cells strictly above the threshold in the selected component. It splits exposed
grid-face area into faces against known unselected cells, faces against missing
samples, and faces at the file exterior. Areas and volumes use the full grid
transform, including signed spacing and shear. Shared faces between selected
cells contribute zero area, even across read chunks or viewer-region bounds.

The measurement shares the two read buffers and shifted reads with **Count iso
crossings** when both options are enabled. It uses up to 2 MiB of input scratch
and reads at most three times the payload. The scan returns a scalar summary
and leaves the displayed region available. Cancel, scan setting changes, and
detected source changes withhold pending results.

### Locate and inspect matches

Select **Locate matches above each threshold** before scanning to get exact,
inclusive, zero-based bounds for finite samples strictly above each threshold.
Choose **Inspect matches** to load those bounds with nearby context in the
normal viewer. For a box wider than 128 samples on any axis, the button loads
a labeled partial view up to 64 samples per axis containing the first matching
sample in file order. Samples inside either crop can have any value. The
chosen component and source coordinates carry through to analysis and export.

Localization shares the scan's single payload pass and 1 MiB input buffer.
It retains a small bounding box and first index per threshold. A zero-hit
row has no inspection action. Component and threshold edits, closing the file,
or a superseded scan withhold its inspection results. The native region loader
checks the file and sidecar again before replacing the displayed region.

### Rank matching regions

For one threshold, select **Rank matching regions** before choosing **Scan
whole file**. The scan counts the selected component's finite samples strictly
above the threshold in disjoint 64³ tiles. Tiles at the file edges use the
remaining samples. The result shows up to eight tiles ranked by count, the
total number of matching tiles, and each tile's source indices. Equal counts
follow file order. Choose **Inspect region** to load that tile in the viewer.

Ranking uses the same payload pass with up to 256 KiB of tile counters in
addition to the 1 MiB read buffer. Layouts with more than 65,536 tiles can still
use the counts and bounds scan. The result describes counts in fixed tiles.

Use **Save ranking** to download the ranked results as JSON. After reopening
the original streamed source, choose **Open saved ranking** to review them
without another scan. The recorded component, threshold and tile bounds must
match the source generation and layout. Opening a recorded tile reads only
that region and verifies its strict above-threshold count before changing the
viewer. The full-file ranking remains a recorded result.

## Validation

```text
npm run test:volume:streaming-provider
npm --prefix renderer test -- src/volume/streamedRegion.test.ts
npm run build:renderer
npm run test:volume:streaming
```

The provider checks all eight scalar types in both byte orders, component/sentinel decoding, bounded NPY headers, unsupported formats, owner isolation, region bounds, cancellation/retry, source and metadata changes, and capability replacement. A sparse 8 GiB RAW fixture verifies an 8-byte read beyond the 32-bit offset range without allocating an 8 GiB buffer. On Windows this case is explicitly skipped if the temporary file cannot be marked sparse; it never creates an ordinary 8 GiB allocation as a fallback.

The Electron region scenario opens a real sparse 8 GiB, two-component Float64
source. A 4³ region reads 1,024 bytes in 64-byte rows and holds a 512-byte scalar
array. It checks rotated physical placement, cancellation, region analysis and
export, changed-file refusal and session closure. The separate 64 MiB scan
scenario checks single and multiple thresholds, the final sample, cancellation,
component and threshold edits after progress starts, and retention of the
viewed region. The native checks cover both byte orders and RAW/NPY encodings,
a partial final chunk, and mid-scan file and sidecar changes. On a 64.25 MiB
fixture, the three-threshold batch matched three single scans and read
67,371,008 payload bytes instead of 202,113,024 across the three single scans.
A second 64 MiB desktop fixture checks exact match bounds and the data and
physical placement of the exported crop, the oversized-box partial view, and
refusal after a sidecar edit. The ranked-region fixture checks strict counts,
tie order, cancellation and staleness, and the exported data and physical
position of a 4×2×2 edge tile. The desktop scenarios are part of
`test:volume:v1:e2e`.

Full-analysis numerical speed is a separate follow-up; this change bounds the data supplied to existing analysis rather than accelerating its numerical kernels.
