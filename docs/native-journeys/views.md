# JN-02 / JN-04 · One navigator, three presentations

Try the [interactive schematic](../../prototypes/native-journeys/README.md) to exercise the three presentations with a linked bent-tube sample.

Proposed interaction design. Values illustrate a fixture. The global Journey strip occupies the viewer header above the active module and below Project tabs. Host it once in App. Supply a portal target inside StudyDialog when modal so the same actions remain keyboard reachable in its focus scope. Return the strip to the header before releasing the dialog. Use StudySlot for in-panel actions. Suppress the duplicate module strip only while this run owns it.

## Guided · keep current teaching views

```text
Project  Lab 4      Bent tube  /  main                  Source  elbow · r7
‹ Back    1 Body ✓   2 Wall ✓   [3 Plot]   4 Axis       Next · Axis →
[Guided ✓] [Native] [Split]        Why this step?    Save step    Exit
┌─ Compare the two curvatures ──────────┬─ Guided Graph ─────────────┐
│ Outer wall ▾   Segment  8 of 16      │ |H| and κ (1/u)             │
│ Peak |H| at s = 2.5 u                │           ● row_3           │
│ Row 3  ·  face 27  ·  parent 19      │   ·  ·  ·   ·  ·   gap   · │
│ [‹ Previous sample] [Next sample ›]  │                 s (u)       │
│ [Open in workspace] [Show in Mesh]   │ [View table] [Evidence]     │
└───────────────────────────────────────┴─────────────────────────────┘
```

Keep existing Geometry focus, MeshFlowViewer, ProfilePlot and module guidance. A Guided step may start without an applied body. Explain “Apply body to open its mesh” and focus the unmet prerequisite. Open in workspace requests Native for this step. Show in Mesh is an inspection detour with a return frame. Neither operation advances completion.

## Native · the application owns the viewer

```text
‹ Back   Bent tube   3/4 Plot   • inspecting Wall     Return to Plot ↩
 Guided   [Native ✓]  Split      Details    Saved view    Fit     Exit
┌─ Mesh ───────────┬─ Working copy · elbow r7 ─────┬─ Inspector ─────┐
│ Operations       │                               │ Face 27        │
│ Analyze ●        │    Main SurfaceViewer         │ Parent 19      │
│ Topology Edit    │    orange triangle outline    │ outer / seg 8  │
│ Outliner         │    section ring and axes      │ s = 2.5 u      │
│ Snapshots        │                               │ [Focus section]│
│ Reports          │  [quality] [mean curvature]   │ [Show row 3]   │
└──────────────────┴───────────────────────────────┴────────────────┘
Status    Synced · 18 valid stations    [Open evidence]    [Branch…]
```

Retain native shortcuts, inspector resize, visibility and camera controls. Details opens a nonmodal drawer of the current controls. Hover is local. A committed pick updates the shared selection without navigating. A detour uses Return in place of Next. A nested detour pushes another frame. Return pops one frame and restores the prior module, step, mode, bounds, tab and focus. Keep the last valid linked pick on the same binding. Cancel detour restores the entry pick. Global module shortcuts suspend with a “Resume Bent tube · Plot” chip and release temporary slots after guarding edits.

## Split · same native owner, docked guide

```text
‹ Back   Bent tube     Body ✓   [Wall 2/4]    Plot    Axis   Next · Plot →
 Guided    Native    [Split ✓]           main ▾        Save step      Exit
┌─ Guide 320 ───────────╥─ Mesh Analyze ────────────┬─ Inspector ────┐
│ 02  Inspect a wall    ║ Operations | Analyze …   │ Face 27        │
│ Outer ●   Inner ○     ║                          │ Quality        │
│ Face [27] [Locate]    ║    Main SurfaceViewer    │ Curvature      │
│ ☑ Include neighbors   ║    native selection       │ Selection set  │
│ [Preview] [Cancel]    ║                          │                │
│ Preview 12 → 18 faces ║    [Fit] [Focus]         │                │
│ [Compare]   [Apply…]  ║                          │                │
└───────────────────────╨──────────────────────────┴────────────────┘
```

Guide provides steps, inputs, accessible results table, explanation, warnings and evidence links. No second WebGL context or live chart. Use the same handlers for inputs in either location. Native ↔ Split changes CSS and focus only. At ≥1180 CSS px let the guide take 280–440 px, clamped to leave 640 px to native content. Keyboard separator moves 16 px per arrow with Home/End limits. Below that, switch to a collapsible bottom sheet in document flow, up to 45% of available height. At 360 × 640 or 200% zoom show “2/4 Wall ▾”, mode menu and Next in two sticky rows. The menu lists every step and disabled reason. Collapse guide on canvas focus by request only. Native drawers use existing compact chrome. Preserve preferred split size across resizes. Recalculate aspect without Fit.

## States and decisions

| Trigger | Visible feedback and controls | Commit and focus |
|---|---|---|
| Requested mode | “Opening Mesh · verifying elbow r7” with Cancel. Previous mode remains pressed. Disable duplicate navigation. | On ready announce module, tab, source and selection. Focus module heading. On failure restore invoker with inline Retry and reason. |
| Missing worker or proxy | “Full mesh required” or “Curvature unavailable offline”. Offer verified snapshot and Retry. | Never relabel cached evidence current. Allow unrelated steps with satisfied inputs. |
| Ambiguous seam | List parameter, branch, wall, row and face for each candidate. | Require explicit choice. Escape leaves previous pick. |
| Source changed | Show expected and actual revision, affected steps and “Refresh”, “Keep branch”, “Review snapshot”. | Disable Apply, live links and stale Next. Keep original evidence visible. |
| Dirty native draft | Review changed counts, lost links and destination. Offer “Keep as copy”, “Discard edits”, “Stay”. Save pending where supported. | Stay is default. Escape cancels decision. A failed save leaves edits mounted. |
| Exit or Finish | Show summary of published outputs, pending work and “Return to workspace”. | Release temporary state, restore launch focus and offer Resume from Project. Applied edits persist. |

Use named navigation, ordered steps with `aria-current="step"`, pressed mode buttons, labels for units and text status alongside color. Tab order follows strip → guide → native tools → inspector. Provide indexed inputs for faces, edge endpoints and stations, keyboard table row selection, a live region for settled changes and an error summary. No global arrow capture in expressions or native editors. Escape dismisses only the top transient surface. Preserve visible focus and reduced motion. Use ≥44 px touch targets. Expose the same “Next · task” and disabled reason in both locales.

## Author and report surfaces

**Builder** places a catalog on the left, an ordered task list in the middle and a typed connection editor on the right. Example row “Wall · mesh.analyze ← Body.body” shows output kinds, units, approval, capability and fallback. Choosing an incompatible source explains both types. Provide Move up/down and Choose input alongside drag. Validate before Save as version and before Run. Preview starts in a disposable branch. A changed definition forks an existing run only after explicit mapping review.

**Review pair** stacks Before and After tables with source badges, independent grids, settings and view thumbnails. A vertical marker shows the chosen relative station and both physical coordinates. Mark unmatched rows and withheld differences explicitly. “Open current” checks identity. “Inspect snapshot” stays offline. Export offers the manifest plus original JSON and table CSV files.
