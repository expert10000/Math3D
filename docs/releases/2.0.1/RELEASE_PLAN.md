# Math3D 2.0.1 Windows release

The published `v2.0.0` tag and its self-signed assets remain pinned to source `300d2420b0cbdac0f04fb9a10fd424ac55f1403a`. This patch line starts from later `main` and must use a new `v2.0.1` tag. The Android 2.0.0 preview remains a separate host artifact.

## Exact release sequence

1. Freeze one clean 2.0.1 source commit and retain the freeze manifest SHA-256. All desktop, renderer, and npm lockfile versions must be 2.0.1. Keep the bundled worker's NumPy, SciPy, SymPy, VTK, CGAL, pygalmesh, and PyInstaller pins; check frozen worker protocol and optional native operations on the built bytes.
2. Build one signed Windows installer with the stable Math3D app ID and the pinned NSIS component. Bind installer, installed executable, worker, source archive, SBOM, licenses, signer, and checksums to that commit. If the owner self-signed certificate is used, label the release **self-signed, untrusted by default** and do not call it a trusted GA candidate.
3. On clean Windows runners, install those exact bytes, reopen a Project, exercise the four connected journeys with the source-matched live Sage route, and run the published 1.7 → 2.0.1 same-key upgrade and guarded rollback. Record installer and Project hashes, registration identity, signatures, and host receipts.
4. Stage a draft `v2.0.1` release, download its assets independently, and compare every SHA-256 with the approved manifest. Publish only the qualified bytes and corresponding source. Keep `v2.0.0` unchanged.

## Current boundary

The preceding [unsigned 2.0.0 stable-identity probe](../../evidence/release20-stable-identity-probe-2026-11-29.json) passed the same-product update, Graph Project/setting reopen, uninstall, backup rollback, and host-state restoration on one Windows workstation. A second local probe built a fresh pinned core worker and passed the same sequence; the installer SHA-256 is `f234d1ae961406c5a82c66c936e0c090cb8c3e817c03fbfb5716bff203f0a451`. Neither probe qualifies 2.0.1 or a signed candidate. The 2.0.1 freeze and exact installed checks must be rerun after versioning.

Publicly trusted Windows signing inputs are absent from this repository. The owner self-signed certificate is available locally, but it cannot satisfy the trusted GA route. Installed retained-memory and mixed Mesh/Volume plateau qualification remain deferred to 2.5 or later and must be disclosed. The UTe2 work remains a bounded toy journey with no material-model or topological-phase claim.
