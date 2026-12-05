# Geometry Journey

Open Geometry and expand **Mode & Workflow** in the navbar. The five stages stay horizontal: Create, Place, Transform, Analyze, Save & share. Choosing a stage or subflow opens its selected task, or its first task when entering a different branch. The active task, breadcrumb and opened tool move together. Search finds both curated tasks and every registered Geometry feature.

Explore is a browsing mode: choose a stage, subflow or task to open its tools. Its selected mode button is an indicator, rather than a compute action. Guided offers four reusable recipes: Understand a surface, Build and inspect an object, Geometry → Mesh study, Refresh changed construction. Arrow keys and Home/End move focus within a row; Enter or Space opens the focused task. Long rows scroll internally. Collapsing the Journey preserves its cursor and leaves the tools available. In a normal report workspace, the report and its viewer begin below the measured header; expanding the Journey cannot leave an invisible canvas over its buttons. Fullscreen report mode remains an explicit action.

Tasks open existing tools, configure their target, or reveal a report section. Navigation does not add objects, apply edits, compute analyses, create Mesh products or regenerate derivatives. Those actions remain explicit in their tools. Report and global Guided navigation provide a return to the Journey.

The source label follows the selected scene object. Tasks explain missing curve, surface, comparison or retained-Mesh requirements. Mesh inspection uses a retained handoff only; absent handoffs reveal the source controls rather than creating a substitute mesh. Registry entries without a runnable implementation remain discoverable with their availability explained.

Visiting a task does not complete it. Review steps require **Mark reviewed**. Evidence steps require a current result belonging to the selected source. Stale, frozen, broken, running and unavailable results cannot complete an evidence step. A saved report completes publication for its recorded source revision. Source IDs, revisions and mesh fingerprints bind review checkpoints to the inspected object; changing the source invalidates the review. Guided Next waits for completion; Explore remains available.

The versioned v2 definition in `renderer/src/journeys/definitions/geometry-navigation.v2.json` contains the curated hierarchy and recipe references. The validator rejects unknown routes/features, dangling references, cycles and unbounded structures. Additional registered Geometry features are projected under each stage's More registered tools subflow. Existing v1 Journeys remain unchanged.

The mode, recipe, task cursor and bounded review checkpoints persist in `GeometryStudy.journey` inside Projects and in a versioned local navigation preference. Restoring a Project restores this state without executing a task. Earlier Projects receive the default Explore state.

Scope: Geometry navigation and existing tool adapters. This change adds no scientific algorithms and does not redesign Graphs or Surface workflows. Evidence completion uses the report's current-result qualification; it does not independently certify mathematical correctness. Scene-wide investigation remains in the Geometry Report; Guided checkpoints refer to the current selected source.

Verification: `geometryJourney.test.tsx` covers definition validation, registry coverage, prerequisites, stale review/evidence, Project serialization and semantic markup. `geometry-native-journey.spec.ts` exercises production Electron navigation, explicit computation, keyboard rows, desktop/laptop screenshots and Project restoration. The existing header navigation and Geometry Report tests check compatibility.
