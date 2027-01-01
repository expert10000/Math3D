# Live scientific selections

The [HC-111–HC-120 handoff](ASTRA_HC111_120_HANDOFF.md) describes the ordered cross-window envelope, adapter obligations and Project scope.

A host creates one `selectionChannel` per immutable scientific revision. The revision key identifies the owning document, source generation and correspondence map. Pass it to the adapter when attaching a viewer. The adapter can subscribe and returns its unsubscribe function to the component's effect cleanup. When a document or branch changes, dispose of its subscriptions and bind a new channel.

Publish using the captured revision and sequence at the time the interaction starts. A delayed result can publish only if both still match. Delivery is synchronous. Subscriber callbacks may update a display but a nested publication is rejected. Project writes and native document undo remain with the document owner. The host's acceptance function must validate both the pick kind and its membership in the active source.

| Adapter | Pick and required evidence |
|---|---|
| Mesh | A zero-based indexed face with a current buffer fingerprint. A refined child maps to the recorded parent. A pick on a source triangle in the comparison selects its first indexed child. |
| Graph | A sample index in the bound table. Row identity disambiguates equal abscissae. |
| Curves | An exact parameter from the pinned curve generation. An incident sweep triangle may have two valid parameters at a seam. The station profile uses the first indexed incident triangle for each parameter. |
| Scientific Field Explorer | A physical coordinate triple and explicit unit. The owning adapter checks lattice/geometry revision, unit and finite coordinates before accepting. |
| RH Laboratory | The exact sigma and t literals. The owning adapter validates them with its existing experiment manifest and sampled grid revision. |

Field Explorer and RH can adopt these ports independently. Their existing handoffs continue to use their native adapters. Opt-in live Curve/Graph profile windows use a same-origin broadcast channel scoped to the verified study origin. A receiver accepts only a station represented by a finite source row.
