# MK-E01 — Native operation registry and broker

The portable A02 operation contract now has a bounded native adapter for the existing F05 job service and F08 scientific execution broker. This is the first capability set, not a complete computer algebra system, long-running worker, or external-engine adapter.

## Registered native capabilities

Backend ID: `math3d-native-math`, adapter version `1`. Its transport is in-process; retry safety is `never`. It advertises **no cooperative cancellation** or progress. A cancellation or absolute deadline rejects late publication even when synchronous execution cannot be interrupted. Long computations must use a separately qualified worker route.

| Operation | Actual native algorithm | Work ceiling |
|---|---|---:|
| `math.symbolic.differentiate` | First real symbolic derivative, bounded trace | 8192 |
| `math.symbolic.simplify` | Bounded exact rewrite, completed fixed point only | 8192 |
| `math.numeric.evaluate` | Real binary64 numeric evaluator | 4096 |

Each capability admits up to 32 KiB canonical JSON input, 256 KiB output, and 8 MiB managed-byte budget. The adapter reserves a conservative bounded in-process data/trace allowance before execution, not a measurement of total process heap. The trace allowance is at most 64 KiB and no full CAS proof trace is claimed. No external resource references, arbitrary source strings, or arbitrary language evaluation are accepted. The initial operation contract uses the input AST's symbol scope and default assumptions; extending the assumption input format belongs to a separately versioned contract.

## Integration and result ownership

- The canonical operation and scientific capability registries expose the same three IDs, actual method, native owner and explicit execution behavior. Legacy operation IDs and request mappings are unchanged.
- `createNativeMathematicalBackend` is a F08 adapter factory for any existing domain broker. `createNativeMathematicalExecution` composes a shared F08 instance and its existing ExecutionService with the caller's authoritative source resolver and optional reviewed backends. Discovery and submission use that same instance; no alternative queue, runner, or host imports.
- `executeNativeMathematicalOperation` is the pure dispatch; typed values and retained symbolic obligations are independently schema-checked against the canonical request hash and symbol scope. Unresolved/limit outputs carry no publishable value; numerical results explicitly record binary64 and non-exact status.
- `publishNativeMathematicalJob` selects the native provider explicitly (no fallback), validates its F05 outcome, verifies current source/deadline, and creates the compact F06 provenance envelope and one F07 managed artifact. The canonical artifact contains the exact portable operation, typed output, actual provider identity and attempt receipt. Identical replay reuses the artifact; conflicting bytes for the same job/source/input identity are rejected. Stale or incomplete output is not attached.

Architecture projection classifies the three registrations as native; source navigation links to the existing algorithms at its pinned historical revision, and the backend matrix recognizes the exact new provider ID. In-process availability is discovered only from a real registered F08 instance. This milestone exposes the common domain-facing API; existing CAS/Workbook/Graph/Atlas screens are not silently migrated or advertised as live broker consumers. The later AST and assumptions tools can use the typed API explicitly. F07 is an in-memory managed artifact registry, not a substitute for existing durable Project storage.

## Qualification

The MK-E01 conformance fixture checks actual direct native differentiation/simplification/numerics against the brokered path, capability and budget admission, incomplete/invalid results, malformed output, cancellation, stale generation, absolute deadline despite delayed timer delivery, artifact bytes/provenance and replay. Existing regression gates and the full exact PR and post-merge main workflows remain mandatory.
