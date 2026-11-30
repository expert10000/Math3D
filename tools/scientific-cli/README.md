# Math3D scientific CLI

This headless command connects to the existing scientific API. It uses the
same descriptor-checked TypeScript client as other API consumers, so an
operation appears only when the server reports a complete contract and a
verified implementation binding. It does not launch a worker, evaluate
formulas locally, or make a Project record.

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

The default API origin is `http://127.0.0.1:8772`. `--url ORIGIN` or
`MATH3D_SCIENTIFIC_API_URL` selects a different explicitly trusted server.
The service has no public authentication layer; keep the default service on
loopback or provide an authenticated proxy for another deployment.

Run the focused integration checks with `npm run test:scientific-cli`.
