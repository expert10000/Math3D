import { check, equal, validateRef } from './workspace.mjs'

// Construct once per verified binding. Input triples come from native correspondence,
// not proximity tests. match() returns complete candidates for ambiguous seams.
export function linkIndex(binding) {
  const { refs, rows, triples, faces, series } = structuredClone(binding)
  for (const key of ['graph','mesh','curve']) validateRef(refs[key])
  check(typeof series === 'string' && series && Number.isSafeInteger(faces) && faces > 0, 'invalid binding')
  const byId = new Map()
  for (const row of rows) {
    check(typeof row.id === 'string' && row.id && !byId.has(row.id) && Number.isFinite(row.x) &&
      (row.y === null || Number.isFinite(row.y)), 'invalid row')
    byId.set(row.id, row)
  }
  const indices = { graph: new Map(), mesh: new Map(), curve: new Map() }
  const ids = new Set()
  for (const { id, row, face, station } of triples) {
    const point = byId.get(row)
    check(typeof id === 'string' && id && !ids.has(id) && point && point.y !== null, 'invalid correspondence')
    ids.add(id)
    check(Number.isInteger(face) && face >= 0 && face < faces, 'invalid face')
    check(typeof station?.branch === 'string' && station.branch && Number.isFinite(station.t) &&
      Number.isFinite(station.fraction) && station.fraction >= 0 && station.fraction <= 1, 'invalid station')
    const item = { id, graph: { series, ...point }, mesh: face, curve: station }
    for (const [kind,key] of [['graph',row],['mesh',face],['curve',station.t]]) {
      const bucket = indices[kind].get(key) ?? []
      bucket.push(item)
      indices[kind].set(key,bucket)
    }
  }
  let last = 0
  return (live, { seq, from, pick, choice, echo }) => {
    check(equal(live, refs), 'stale binding')
    if (echo || !Number.isSafeInteger(seq) || seq <= last) return { status: 'ignored' }
    check(Object.hasOwn(indices, from), 'unknown origin')
    last = seq
    const key = from === 'graph' ? pick?.id : from === 'curve' ? pick?.t : pick
    const hits = (indices[from].get(key) ?? []).filter(hit => equal(hit[from],pick))
    if (!hits.length) return { status: 'unlinked' }
    if (hits.length > 1 && !choice) return { status: 'choose', options: structuredClone(hits) }
    const hit = choice ? hits.find(h => h.id === choice) : hits[0]
    check(hit, 'invalid choice')
    return { status: 'selected', seq, selection: structuredClone(hit) }
  }
}
