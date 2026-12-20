# Shared language · parser, typed expressions and planning

### MK-L04 Parse source-preserving Wolfram expressions before native dispatch

L04-A–E. Keep UTF-16 spans, nested comments, original token spellings, precedence and suppressed statements. Language and native regressions plus Scene Script passed 55 tests. General parsing and single-command execution have separate limits.

### MK-L05 Lower scoped commands and exact arithmetic into validated v1 expressions

L05-A–E. Keep decimal precision tags, symbolic constants, source spans, scoped assumptions, unit annotations and shapes. Graphics coordinates have their own validation. All 12 language tests passed, including v1 serialization and hash replay.

### MK-L06 Plan effects, validate provider payloads and reject stale work

L06-A–E. Inspect nested commands and stage revision-bound intent without project mutation. External candidates require explicit domain and policy and a validated polynomial payload. All 16 language tests passed, including each LANG001–010 diagnostic. Execution and write authorization remain separate.

### MK-N64 Keep Rational and closed arithmetic exact in the language editor API

WL001–004. Support signed integer fractions, arithmetic and symbolic Pi without binary64 conversion. Retain the existing numeric interface. All 20 focused tests passed, including large integer and zero denominator cases.

### MK-N65 Expose complete rational polynomial Factor results

WL035. Preserve the leading coefficient, irreducible factors and multiplicities. Five focused tests passed. Partial and undefined factorizations produce diagnostics.

### MK-N66 Expose Simplify with guarded real assumptions and probe checks

WL036–037. Apply the existing exact simplifier with the explicit real-x command profile. Constrain optional x>0 and x>=0 probes and preserve conditional expressions. Nine symbolic and registry tests passed.

### MK-I52 Preview command plans and select diagnostics in the source editor

Inspect held calls, planned effects, binders and provider exclusions. Source edits clear the preview. Added a browser journey that selects a blocked inner action without evaluation.

### MK-I53 Show exact arithmetic and editable Simplify assumptions in Commands

The inspector separates machine approximations from exact values. Switching assumptions updates the command and invalidates out-of-domain probes. Added a browser check for 1/2 and the square root of x squared.

### MK-I54 Recompute editable Factor and Simplify cells through Notebook

Admit only pure polynomial operations within Notebook limits and keep assumptions from being dropped. Ten command and notebook tests and two evidence checks passed. Require all three new browser journeys in kernel qualification.

### Wolfram D-38 Compare reduced numerators, denominators and exact fraction sums

Nine half-integer grid points and 27 checks. The native reference and corrupted denominator tests passed alongside the other 15 comparison tests. Live verification requires the optional engine.

### Wolfram D-39 Check factored polynomials and real simplification across zero

The reference suite passed 17 tests, including 27 reduction values and negative receipt checks. The D-38 and D-39 CLI run reported WolframScript unavailable. Native evidence and actual engine verification are separate.

### Qualify native registry examples across planning and execution

Verified all 71 advertised examples through both planner and editor. Covered mixed decimal arithmetic, curve lists, unsupported assumptions and derivative bounds. Combined with the viewport fix and project-open tests, the selected native, Geometry, Scene Script, Journey and Notebook suites passed 838 tests across 58 files.

### Target the accessible Assumption combobox in Kernel Lab acceptance

The browser exposed the correct name and role. A label-text query also read the option strings. The role and name query passed along with the editable Factor journey.
