# MK-A07 — Graph and Surface compatibility bridge

## Integration and rollback

- The shared core entry point `prepareMathExpressionWithPortableAst(source, profile, variables, enabled)` returns legacy parse/evaluation and optional portable inspection metadata. Disabled is the default. The existing expression service, numerical preview, geometry tessellation, commands and persisted document schemas are unchanged.
- In Graph and real-valued Surface formula editors, expand the formula, then enable **Inspect portable AST (experimental)**. The inspector shows canonical A06 text, AST JSON and LaTeX source, explicitly labeling the numerical preview as legacy. Disabling the checkbox or closing the dialog restores the original inspection path. No migration or destructive edit is performed.
- Legacy parsing is authoritative. If the legacy parser rejects a formula, the inspector reports invalid; it never broadens the workbench's accepted grammar. If translation fails, it reports **Legacy fallback** with a reason, and the original valid legacy formula still previews and saves as before.
- The translator walks the normalized legacy AST, preserving grouping and free variable IDs within the declared table. It maps Graph log to log10 and Real log to ln. Legacy IEEE-754 numeric leaves (including Real's folded pi/e) are approximate; exact source literals cannot be recovered from rounded values. Graph named pi/e remain named constants. Legacy functions outside the portable allowlist (e.g. sec, min), tau, values beyond portable decimal limits, and complex profile branch semantics remain on legacy.
- Translated trees are validated against A02 and must round-trip structurally through A06 text. No raw text is sent to any backend. The bridge is inspection only, not a second numeric evaluator: C01 still owns portable numerical evaluation and its parity gate. No scientific accuracy claim is made from comparing two calls to the same numerical implementation.
- All structural edits remain domain-adapter commands. Inspection does not commit a revision, alter expression strings, change object IDs or write any new persisted field. This is a staged migration, not a global switch to the new parser.

## Verification

- 18 bridge/adapter tests (including Graph and custom parametric torus), 202 cumulative kernel tests passing across seven files.
- Graph: same sampled segments before/after inspection; parameter edit produces exactly one revision; undo/redo and serialized reopen retain original formula and object identity; in-dialect but unsupported portable formula (sec) persists unchanged in legacy fallback.
- Surface: parametric torus numerical coordinates and baked mesh positions unchanged; inspection creates no revision; source edit, undo/redo and serialization preserve document identity.
- Existing regression suite: 90 tests across nine Graph, Surface and expression test files passing.
- Scoped strict TypeScript with erasableSyntaxOnly for portable parser and bridge: passed. Dependency boundaries: passed (2,659 modules / 7,670 dependencies).
- Existing Playwright Graph and saved-Surface editor scenarios extended to exercise checkbox, supported translation, fallback and switching back. Actual Electron/browser E2E not executed here (local executable unavailable); installed-app and full scientific qualification remain separate gates.

Next: MK-B01 — bounded symbolic expression rewriting.
