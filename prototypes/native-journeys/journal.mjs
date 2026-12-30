import { createHash } from 'node:crypto'
import { check, equal, validateRef, viewOK, modes } from './workspace.mjs'
import { compile, descendants, exact } from './builder.mjs'

// Fixture bytes are JSON. In production the Project store verifies binary resources.
export const digest = bytes => createHash('sha256').update(bytes).digest('hex')
const validId = id => typeof id === 'string' && /^[a-z][a-z0-9-]{0,63}$/.test(id)
const validHash = hash => typeof hash === 'string' && /^[a-f0-9]{64}$/.test(hash)
const validRef = ref => {
  validateRef(ref)
  check(exact(ref,'id revision generation fingerprint'), 'unexpected reference field')
}
const fields = {
  preview:'type step value unit artifact', apply:'type approval', cancel:'type',
  undo:'type', redo:'type', fork:'type name', switch:'type name', show:'type step mode view'
}

export function start(definition, source) {
  const steps = compile(definition)
  validRef(source)
  const frame = { step:steps[0].id, mode:'guided', view:null }
  return structuredClone({ definition, source, events:[], active:'main', pending:null,
    branches:[{ name:'main', parent:null, cursor:0, history:[{}], frame }] })
}
export function branch(run) { return run.branches.find(b => b.name === run.active) }
export function head(run) { const b = branch(run); return b.history[b.cursor] }

export function change(run, event, live) {
  check(equal(live,run.source), 'stale source')
  check(run.events.length < 512 && typeof event?.type === 'string' && Object.hasOwn(fields,event.type) && exact(event,fields[event.type]), 'invalid event')
  const next = structuredClone(run)
  const steps = compile(next.definition)
  const task = steps.find(s => s.id === event.step)
  const b = branch(next)
  const current = head(next)
  const ready = task && task.needs.every(id => Object.hasOwn(current,id))
  const pending = next.pending
  if (pending) check(['apply','cancel','show'].includes(event.type), 'pending decision')
  switch (event.type) {
    case 'show':
      check(ready && modes.includes(event.mode) && (event.view === null || viewOK(event.view,task.task === 'profile')), 'invalid frame')
      check(!pending || event.step === pending.step, 'pending decision')
      b.frame = { step:event.step, mode:event.mode, view:structuredClone(event.view) }
      break
    case 'preview':
      check(ready && b.frame.step === task.id && validHash(event.artifact), 'unavailable step or artifact')
      check(Number.isFinite(event.value) && event.value > 0 && event.unit === 'u', 'invalid parameter')
      next.pending = { step:task.id, value:event.value, unit:event.unit, artifact:event.artifact,
        dependencies:task.needs.map(id => current[id].artifact), kind:task.gives }
      break
    case 'cancel':
      check(pending,'nothing pending')
      next.pending = null
      break
    case 'apply': {
      check(pending && event.approval === pending.artifact, 'approval required for this preview')
      const output = { ...current }
      for (const key of descendants(steps,pending.step)) delete output[key]
      output[pending.step] = pending
      b.history.splice(++b.cursor,Infinity,output)
      next.pending = null
      break
    }
    case 'undo':
    case 'redo': {
      b.cursor += event.type === 'undo' ? -1 : 1
      check(head(next),'empty history')
      const visible = steps.find(s => s.id === b.frame.step)
      if (!visible.needs.every(id => Object.hasOwn(head(next),id)))
        b.frame = { step:steps.find(s => !Object.hasOwn(head(next),s.id)).id, mode:b.frame.mode, view:null }
      break
    }
    case 'fork':
      check(validId(event.name) && next.branches.length < 16 && !next.branches.some(x => x.name === event.name),'invalid branch')
      next.branches.push({ name:event.name, parent:{ name:b.name, event:run.events.length },
        cursor:0, history:[structuredClone(current)], frame:structuredClone(b.frame) })
      next.active = event.name
      break
    case 'switch':
      next.active = event.name
      check(branch(next),'unknown branch')
      break
  }
  next.events.push(structuredClone(event))
  return next
}

export function save({ definition, source, events }) {
  const raw = JSON.stringify({ format:'jn-fixture/1', definition, source, events })
  check(Buffer.byteLength(raw) <= 256*1024, 'oversize checkpoint')
  return { raw, hash:digest(raw) }
}

// expectedHash comes from a separate trusted inventory. Replay is an inert fold,
// with no task, workspace, provider, script or native undo dispatch.
export function restore(raw, expectedHash, definition, live, store) {
  check(typeof raw === 'string' && Buffer.byteLength(raw) <= 256*1024 && digest(raw) === expectedHash,'bad checkpoint')
  const data = JSON.parse(raw)
  check(exact(data,'format definition source events') && data.format === 'jn-fixture/1' &&
    equal(definition,data.definition) && Array.isArray(data.events) && data.events.length <= 512, 'unsupported checkpoint')
  const run = data.events.reduce((r,e) => change(r,e,data.source),start(definition,data.source))
  const retained = new Set(run.pending ? [run.pending.artifact] : [])
  for (const b of run.branches) for (const h of b.history)
    for (const out of Object.values(h)) retained.add(out.artifact)
  for (const key of retained) {
    const bytes = store.get(key)
    if (bytes == null || digest(bytes) !== key) return { status:'blocked', reason:'unverified artifact', key }
  }
  if (!equal(run.source,live)) return { status:'historical', snapshot:head(run) }
  return { status:run.pending ? 'decision' : 'resume', run }
}

// Projection AFTER the production readFlow + checkSource validators.
export function migrateValidatedFlow(flow) {
  check([1,2].includes(flow.version) && ['geometry','mesh','analysis'].includes(flow.step) &&
    !(flow.step === 'analysis' && (flow.version !== 2 || !flow.preview)), 'unsupported flow')
  const view = mode => {
    check(mode === undefined || mode === 'guided' || mode === 'full','unknown viewer')
    return mode === 'full' ? 'native' : 'guided'
  }
  return { frame:{step:flow.step,mode:view(flow.step === 'geometry' ? flow.geometryView : flow.viewer)},
    modes:{geometry:view(flow.geometryView),mesh:view(flow.viewer)},
    recipe:structuredClone(flow), status:flow.draft ? 'decision' : 'review' }
}

function verifySample(side) {
  check(exact(side,'source method quantity unit frame rows warnings') &&
    ['method','quantity','unit','frame'].every(k => typeof side[k] === 'string' && side[k].length) &&
    Array.isArray(side.warnings) && side.warnings.every(w => typeof w === 'string') &&
    Array.isArray(side.rows) && side.rows.length > 0 && side.rows.length <= 2048, 'invalid record')
  validRef(side.source)
  const ids = new Set()
  for (const row of side.rows) {
    check(exact(row,'id x y') && validId(row.id) && !ids.has(row.id) && Number.isFinite(row.x) &&
      (row.y === null || Number.isFinite(row.y)), 'invalid sample')
    ids.add(row.id)
  }
}
export function pair(before, after) {
  verifySample(before)
  verifySample(after)
  check(['method','quantity','unit','frame'].every(k => before[k] === after[k]),'incompatible comparison')
  const bytes = JSON.stringify({ format:'jn-pair-fixture/1',before,after })
  return { bytes, hash:digest(bytes) }
}
export function readPair(bytes, expectedHash, live) {
  check(Buffer.byteLength(bytes) <= 6*1024*1024 && digest(bytes) === expectedHash,'bad pair')
  const result = JSON.parse(bytes)
  check(pair(result.before,result.after).hash === expectedHash,'invalid pair')
  return { ...result, beforeLive:false, afterLive:equal(result.after.source,live) }
}
