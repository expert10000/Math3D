#!/usr/bin/env python3
"""Isolated managed Astra journey-design session; reuses the established client."""
import sys
import subprocess
from pathlib import Path
import astra_managed_agent as client

client.BRANCH = "astra/journey-native-workspaces"
client.ROADMAP = "scripts/astra_journeys_agent.py"
# Never reuse the previous professional-program session or evidence.
client.EVIDENCE = client.ROOT.parent / (client.ROOT.name + "-Managed-Journeys-evidence")
client.STATE = client.EVIDENCE / "session.json"
client.INSTRUCTIONS = """You are the independent Math3D senior architecture and
scientific-workflow engineer in an isolated managed Linux sandbox. Work against
the pinned repository /workspace/Math3D. Read agent.md, relevant AGENTS.md,
docs/ROADMAP.md, docs/ASTRA_PROFESSIONAL_PROGRESS.md and actual existing journey,
Guided/Full workspace, project and viewer code. Inspect the running app if
available. No credentials, push, merge, changes to CI, launcher or destructive
actions. HC-51–HC-60 are being implemented concurrently by another agent.
For this initial turn, DO NOT edit existing production or shared test files.
Deliver architecture, interface design, executable isolated contract prototypes
and test specifications in new paths only. No duplicate production viewer.
Use exact source references and explain current versus proposed capabilities.
Use targeted tests for any prototype; mark unavailable evidence NOT_RUN.
Commit each qualified slice locally. After each slice and before stopping,
publish /workspace/outputs/base.txt, cumulative changes.patch (git format-patch
--binary --stdout BASE..HEAD), report.md with commands, test counts, commit IDs,
changed paths and limits, and gate logs. Preserve unqualified work separately
as wip.diff. Keep the patch applicable to the pinned base. No automatic push.
"""
client.PHASES = {
    "journeys": """JN-01–JN-14: NATIVE WORKSPACE JOURNEYS AND STUDIES.

Goal: move from overlay-only/miniature Guided preview to a journey that
orchestrates ACTUAL Math3D native workspaces. Clicking Native (or Open in
workspace) should prepare the main scene/viewer, activate the relevant module,
select the source entity and appropriate tool/inspector, and preserve the
current step, parameters, source revisions, evidence and camera. Keep existing
Guided overlays and introduce a proposed Split mode. Do not copy native viewers.

Priorities:
JN-01 audit actual B-series and AP study/session architecture and reuse points.
JN-02 design Guided/Native/Split presentation with a persistent step navigator.
JN-03 specify native workspace preparation and scene restoration transaction.
JN-04 specify journey state, step navigation, and return-to-journey behavior.
JN-05 Geometry: real body, construction, selections, transform/measurement tools.
JN-06 Mesh: generated geometry, topology, curvature/quality, face/edge selection.
JN-07 Graph: actual graph documents, exact probes, axes/units, linked selection.
JN-08 Curves/Surfaces: centerline, frames, torsion, surface and parameter stations.
JN-09 bidirectional Graph row ↔ Mesh face ↔ Curve station; reject stale revisions.
JN-10 branching steps, preview/apply, cancel, undo/redo and replay semantics.
JN-11 authorable journey-builder model with typed inputs, outputs and dependencies.
JN-12 project persistence, migration, pending preview and cold offline restoration.
JN-13 paired reports, scientific provenance and evidence interoperability.
JN-14 qualification matrix for desktop, web, performance and accessibility.

Reference journeys: bent tube Geometry→Mesh→Graph→Curves; curve sweep→Mesh
→Graph→source station; Surface→Mesh→curvature Graph; Geometry repair
before/after comparison. Make diagrams/wireframes detailed enough to implement.
Show which existing source functions/components own every step and avoid
changing existing shared App.tsx, viewer, study, Graph/Curves or Project
implementations during concurrent HC-51–HC-60.

Deliver new docs/ASTRA_NATIVE_JOURNEYS_ROADMAP.md, detailed contract and
acceptance matrix; if useful, add pure isolated executable prototypes/tests
in a new dedicated directory (not imported by existing production builds).
Keep IDs and step state testable. Specify exact native scene preparation,
camera/selection behavior, project persistence and failure recovery. Identify
integration dependencies on HC-60 and propose implementation commits with
file-level ownership and acceptance tests. The initial hosted turn is a
bounded implementation-ready design, not an unrestricted AP re-audit.
Do not start overlapping production integration before reviewing HC-60.
Produce the cumulative patch and report before budget exhaustion."""
}

if __name__ == "__main__":
    try:
        client.main()
    except KeyboardInterrupt:
        print("Watcher stopped; use status/watch/cancel to inspect cloud work.", file=sys.stderr)
        sys.exit(130)
    except (RuntimeError, ValueError, OSError, subprocess.CalledProcessError) as exc:
        print("STOP:", str(exc), file=sys.stderr)
        sys.exit(1)
