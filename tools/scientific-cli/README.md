# Math3D scientific CLI

This headless command connects to the existing scientific API. It uses the
same descriptor-checked TypeScript client as other API consumers, so an
operation appears only when the server reports a complete contract and a
verified implementation binding. Execute uses the API. Replay, comparison and review run locally.

From the repository root, in separate terminals:

```text
npm run build:scientific-api
npm run start:scientific-api
```

```text
npm run build:scientific-cli
npm run science -- operations
npm run science -- operations --json
npm run science -- describe surface.curvature.parametric
```

Execute an operation by writing a JSON request, for example:

```json
{"input":{"mesh":{"positions":[0,0,0,1,0,0,0,1,0],"indices":[0,1,2]}},"parameters":{}}
```

```text
npm run science -- execute mesh.normals.compute --request normals.json
npm run science -- execute mesh.normals.compute --request normals.json --output normals-result.json
```

Use `--request -` to read JSON from standard input. Requests are limited to
8 MiB, matching the server admission limit. Results include the operation ID
and contract version. Output files are created only after a successful run and
are never overwritten by default.

Run a typed workflow with the same saved node shape used by the application:

```json
{"steps":[{"id":"distance","operationId":"geometry.distance.euclidean","input":{"first":[0,0,0],"second":[3,4,0]},"parameters":{}}]}
```

```text
npm run science -- workflow --request distance-workflow.json --preflight
npm run science -- workflow --request distance-workflow.json
```

The `--mode` values are `all`, `selected`, `downstream`, and `missing`.
`selected` and `downstream` require `--selected STEP_ID`. Preflight validates
the graph and host bindings without executing the operations. The CLI uses
the existing workflow planner and verified API client; it does not add an
independent scheduler.

For a successful operation or workflow run, use `--receipt FILE` instead of
`--output FILE` to retain the exact JSON request, returned result, server
origin, operation contract versions and implementation IDs in one receipt.
Verify it later without a running API:

```text
npm run science -- execute number-theory.modular-inverse.compute --request inverse.json --receipt inverse-receipt.json
npm run science -- verify inverse-receipt.json
```

Verification checks the receipt's SHA-256 integrity, current local operation
contracts, and output schemas. It does **not** authenticate the server, prove
mathematical correctness, reproduce a Project, or replay the computation.
Receipts are limited to 32 MiB and are never overwritten. Preflight reports
are not execution receipts.

The default API origin is `http://127.0.0.1:8772`. `--url ORIGIN` or
`MATH3D_SCIENTIFIC_API_URL` selects a different explicitly trusted server.
The service has no public authentication layer; keep the default service on
loopback or provide an authenticated proxy for another deployment.

Run the focused integration checks with `npm run test:scientific-cli`.

## SCI-21-04 parity cases

The checked-in `fixtures/spherical-cap.json` runs the registered
`surface.area.spherical-cap` operation. With radius 2 and colatitude π/2, its
area must equal 8π within an absolute tolerance of 1e-12. The focused test
compares the built CLI's API result with the same registered implementation
binding used by the editor.

`fixtures/curvature-flow.json` runs the registered
`surface.curvature.parametric` and `surface.curvature.analytic-reference`
operations on a 9 × 7 cylinder grid. The parametric operation checks the
matching exact preset with an absolute tolerance of 0.001 and relative
tolerance of 0.01. The test also compares each finite K, H, k1 and k2 sample
against the analytic field with the same declared thresholds, and verifies a
workflow receipt. Run the cases with:

```text
npm run science -- execute surface.area.spherical-cap --request tools/scientific-cli/fixtures/spherical-cap.json
npm run science -- workflow --request tools/scientific-cli/fixtures/curvature-flow.json --preflight
npm run science -- workflow --request tools/scientific-cli/fixtures/curvature-flow.json --receipt curvature-receipt.json
```

Successful JSON output is limited to 32 MiB, including receipts. With
`--errors-json`, stderr contains one JSON object with `ok: false` and an
`error` containing a stable `code` and `message`. The codes are
`INVALID_ARGUMENT`, `INVALID_REQUEST`, `REQUEST_TOO_LARGE`,
`OUTPUT_TOO_LARGE`, `OUTPUT_EXISTS`, `OPERATION_UNAVAILABLE`,
`HOST_UNAVAILABLE`, `API_FAILURE`, and `INTERRUPTED`. Normal failures exit 1;
an aborted transport exits 130. SIGINT or SIGTERM aborts an outstanding CLI
HTTP request, but the server may finish a computation already in progress;
the curvature operation is not advertised as cancellable.

## Portable execution and per-run review

Rebuild and restart the API before exporting. A Project requires the server's Native version, operation version, implementation ID and unique execution ID. Choose one output option per execution. Existing files are never overwritten. The existing `--receipt` and `verify` commands remain available.

```sh
npm run science -- execute surface.area.spherical-cap --request tools/scientific-cli/fixtures/spherical-cap.json --project cap.math3d.json
npm run science -- execute cas.differentiate.polynomial --request tools/scientific-cli/fixtures/polynomial-derivative.json --project derivative.math3d.json
npm run science -- replay cap.math3d.json
npm run science -- review cap.math3d.json
npm run science -- review derivative.math3d.json
```

The desktop Project reader opens the saved evidence offline. A Note summarizes the operation, input and output. Execution artifacts are limited to 128 KiB and the bounded mathematical data profile. Strict replay invokes the local registered module binding only when the recorded provider and contract versions match. The replay compares canonical output hashes.

The two review fixtures check the cap against 8π within 10⁻¹² and the ascending derivative coefficients against [-4, 0, 3]. Each C5 decision requires versioned execution, parity with a fresh local execution and the portable Project for that exact run. The general inventory remains C4. Checksums detect changes and do not authenticate the issuing server.

For a separate numerical comparison, save the following as `pair.json` and run `npm run science -- compare pair.json`. This remains available across provider versions. It compares only the supplied samples and never advances a replay or maturity claim.

```json
{
  "left":  {"unit":"m^2", "coordinates":[0,1],"valid":[true,false],"values":[2,null]},
  "right": {"unit":"cm^2","coordinates":[0,1],"valid":[true,false],"values":[20000,null]},
  "tolerance":{"absolute":1e-12,"relative":0}
}
```

Coordinates and validity masks must align exactly. Use null for invalid samples. The right series is converted to the left unit. Each error must be at most the absolute tolerance plus the relative tolerance times the larger absolute value. A mismatch exits with code 1.
