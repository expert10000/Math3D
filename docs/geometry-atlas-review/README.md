# Construction & Lineage Atlas review

The Atlas is a read-only map of Geometry's existing scene identities, dependency edges, object history, saved analyses, derived products, and Geometry↔Mesh relations. Node selection uses the established Geometry selection and Inspector routes. Regeneration uses the existing derived-product or linked-Mesh action.

## Screenshots

- [Desktop map](desktop-map.png): viewer, Atlas, and Provenance Inspector after selecting an operation.
- [Stale Mesh](stale-mesh.png): source revision 1 → 2, stale derived hull and saved Mesh relation, explanation, and regeneration action.
- [Phone list](phone-list.png): keyboard-accessible list sheet with a return to the viewer.

The screenshots come from the production Electron acceptance test in `tests/e2e/geometry-construction-lineage-atlas.spec.ts`.

## Validation

- `npm run test:geometry:professional:unit`
- `npm run typecheck:noemit`
- `npm run build:core`
- `npm run test:geometry:professional:e2e`
- `npm run test:app:responsive:smoke`

The Atlas initially shows a selected node's two-hop neighborhood and renders at most 60 cards. Search, chain expansion, and Show more reveal additional nodes up to a 180-card view; use search to narrow larger scenes. Recorded object history is summarized to five entries in a card's detail.
