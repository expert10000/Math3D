# Graph Report and inspection polish

Open **Graphs → Graph Report** in the primary plot toolbar.

The report follows the evidence workspace pattern used by Geometry: scene source cards,
available current analysis tables, source lineage, registered Graph features, and saved
session snapshots. Current tables are checked against document ID, revision and source
hash. Stale values are withheld. The report lists every scene object but does not claim
that every object has been analyzed. “Analyze selected graph” opens the existing tools.

Save snapshot retains at most three read-only snapshots while this workspace remains
mounted. JSON retains a snapshot outside the session. CSV exports the current bounded
analysis tables. Print prints the active report section. Publication preview opens the
existing bounded export worker and shows its actual SVG artifact, with the same snapshot
ID and checked probe list as the downloadable files. Hover is excluded from publication.

On screens up to 767px, the Graph header collapses to a Navigation button. Expanding it
exposes the existing module and application controls. Other workspaces retain their
navigation behavior. Graph headings, legend and result cards share sans-serif typography
and spacing. Mobile inspection and report controls have 44px targets.

Click/tap freezes inspection until dismissal or a source/viewport change. Entering the
inspection card also freezes the candidate position so reaching Pin does not move it.
Pin precedes the other branch action. Escape dismisses and restores viewer focus.

Trajectory and time ODE pins store their integration coordinate as parameter=x. They
declare `graph2d.integrated-probes.v1`. Current source hash, bounded sampled integration
and coordinate checks are required for markers/comparison/publication. They remain
approximate interpolated observations. Missing integration evidence is unverified;
source changes are stale. The original seed and linked field are covered by source hash.
With an integrated object selected, comma/period step samples and P pins. Existing
source-evaluated explicit/parametric/polar and checked row/orbit semantics remain.

Probe comparisons can choose A and B independently; parameter deltas require the same
object and orbit. Distance is a coordinate-space quantity, with mixed or unspecified
units called out. Labels do not perform dimensional validation or conversions.

## Verification

- Focused report, probe, hover, publication and capability inventory unit tests.
- Electron report navigation, source coverage, session snapshot retention and focus.
- Mobile header and minimum plot height assertions plus screenshots.
- Direct integrated Pin, stable readout and keyboard step/Pin.
- Existing checked row, phase orbit, parametric/polar keyboard/touch and crossing tests.
- Dense fixture records hover/pan rAF cadence and event-to-two-rAF timing in an artifact.
- Renderer and E2E typechecks, production main and renderer build.

Timing results are machine-specific; automated touch does not establish physical device
or screen reader signoff. Report viewer captures are bounded at 20,000 elements / 2 MiB.
Oversized captures are omitted without affecting existing source or analysis.
