# Math3D 2.0.1 Windows release

The published `v2.0.0` tag and its self-signed assets remain pinned to source `300d2420b0cbdac0f04fb9a10fd424ac55f1403a`. The [Windows self-signed `v2.0.1` release](https://github.com/expert10000/Math3D/releases/tag/v2.0.1) is pinned to source `6d3dbb0f3c7d7fe47fbe72d9a813b0dc347a7368`. The Android 2.0.0 preview remains a separate host artifact.

## Exact release sequence

1. Freeze one clean 2.0.1 source commit and retain the freeze manifest SHA-256. All desktop, renderer, and npm lockfile versions must be 2.0.1. Keep the bundled worker's NumPy, SciPy, SymPy, VTK, CGAL, pygalmesh, and PyInstaller pins; check frozen worker protocol and optional native operations on the built bytes.
2. Build one signed Windows installer with the stable Math3D app ID and the pinned NSIS component. Bind installer, installed executable, worker, source archive, SBOM, licenses, signer, and checksums to that commit. If the owner self-signed certificate is used, label the release **self-signed, untrusted by default** and do not call it a trusted GA candidate.
3. On clean Windows runners, install those exact bytes, reopen a Project, exercise the five installed journey checks with the source-matched live Sage route, and run the published 1.7 → 2.0.1 same-key upgrade and guarded rollback. Record installer and Project hashes, registration identity, signatures, and host receipts.
4. Stage a draft `v2.0.1` release, download its assets independently, and compare every SHA-256 with the approved manifest. Publish only the qualified bytes and corresponding source. Keep `v2.0.0` unchanged.

## Delivered evidence

The release freeze SHA-256 is `bbefec852957b0a2e0f6f23fcf922e570b158cd811de6fe483116a45c2c46bfc`; the signed installer SHA-256 is `e80e445a02c8a5c7ac1ae63d168d2ad67a740a3463ffa85e2327421ca399b58d`. The [clean Windows installed trial](https://github.com/expert10000/Math3D/actions/runs/46269200337) passed Fresh and Upgrade on these exact bytes. Fresh covered the frozen worker without Python on `PATH`, Project and hard-exit reopening, a source-matched live SageMath 10.10 oracle, and Surface, Quantum, CAS polynomial, CAS ideal, and Field journey checks. Upgrade covered the published 1.7.0 cold reopen, same-directory registered update, uninstall, and rollback with the original Project bytes retained. The acceptance harness fix is at descendant commit `cb105689cc316553e03ef3d485e6c08fab8fa4f6`; it does not change the installer source.

The [exact-source Windows smoke](https://github.com/expert10000/Math3D/actions/runs/46267794154) passed. All 22 release-branch checks completed (20 passed, two intentionally skipped). The staged set and all 26 independently downloaded release assets matched SHA-256 and size; GitHub's asset digests matched the same map. [PR #143](https://github.com/expert10000/Math3D/pull/143) was merged by fast-forward into `main`, while `v2.0.1` remains pinned to the frozen installer source.

Publicly trusted Windows signing inputs are absent from this repository. The release uses the owner's self-signed certificate and is untrusted by default; it does not satisfy the trusted GA route. Installed retained-memory and mixed Mesh/Volume plateau qualification remain deferred to 2.5 or later. The UTe₂ work remains a bounded toy journey with no material-model, Chern-number, or installed Theory Lab–Math3D pair claim. The chapter PDF remains local.
