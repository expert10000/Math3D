# Closed mesh reference comparison (MK-N151–154 / MK-I134–137 / GC-121–126 / GUX-67–72)

Open **Sections and continuation → Closed mesh volume check** in Kernel Lab, or Graph's **Study · Sections**. A valid oriented shell exposes Mesh provider comparison. Download the reference request from the chosen normal and 16/32/64 slab plan. The request uses local-coordinate IEEE-754 positions and zero-based indexed triangles; its SHA-256 binds the exact binary coordinates and faces, and the plan ID identifies all plane offsets and boundaries. A different mesh, normal or slab count requires a new receipt.

Run one or more standalone reference providers from the repository root (choose a new output file for each run):

```sh
python tools/math/closed-mesh-reference.py --provider python request.json python-receipt.json
sage -python tools/math/closed-mesh-reference.py --provider sage request.json sage-receipt.json
wolframscript -file wolfram/closed-mesh-reference.wls request.json wolfram-receipt.json
```

The Python standard-library control is not Sage. Sage uses RDF vector/matrix operations; Wolfram uses Det and Cross. These independent oriented-edge integrals refuse ambiguous vertex/edge contact rather than silently filling a gap. Runtime-specific behavior (including negative zero parsing) needs real-engine qualification. The UI never executes an uploaded file or claims a provider ran locally. Import a receipt; inspect signed and sliced volumes, selected slab metrics and agreement/disagreement/missing. The default tolerance is absolute 1e-9 + relative 1e-8 times the maximum magnitude. The signed residual is native minus reference; gaps remain gaps and incomplete series cannot become connected Graph snapshots. Native convergence is independently measured for 16, 32, 64 slabs, not an error guarantee.

Save the mesh comparison archive to preserve exact mesh bytes, original native report, imported receipts, comparison summaries, selected provider/quantity/profile/slab and optional native convergence. Reopen offline from the closed mesh panel on a fresh client. All native quantities are regenerated and saved comparisons recomputed before replacing current state. The checksum detects corruption, not malicious authorship; provider receipts remain unauthenticated external claims. Geometric self-intersection and solid certification are not provided.

## Qualification

- Native acceptance: `node tools/math/curveAcceptance.mjs`; includes plan identity, independent cell states, graph snapshot gap refusal, and archive replay.
- Chromium production candidate: `node tools/math/curveAcceptance.mjs --web` after building the intended candidate.
- Actual Python runner: retain request, receipt, runtime version and comparison results for an analytic 2 × 3 × 4 box and a non-axis-aligned case.
- Sage and Wolfram: execute the above commands with actual installed runtimes on the same request; record exact engine versions, request checksum, plan ID, per-quantity states and all gaps. Mark unavailable runtimes unverified.
- Windows installed app / Android physical device: record candidate commit and installer/APK SHA-256, OS/device, import and download receipt, Graph snapshot, cold restart with offline archive, rejection of changed checksum and preserved state. Browser portrait emulation is not Android installed-app qualification. Until those receipts exist, both platforms remain unverified.
