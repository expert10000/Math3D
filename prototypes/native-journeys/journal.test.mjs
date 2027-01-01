import assert from 'node:assert/strict'
import test from 'node:test'
import { routes, compile } from './builder.mjs'
import { digest, start, change, save, restore, branch, head, migrateValidatedFlow, pair, readPair } from './journal.mjs'

const ref = { id:'tube', revision:2, generation:3, fingerprint:'world' }
const changed = { ...ref, revision:3 }
const store = new Map()
const enter = (run,step) => change(run,{type:'show',step,mode:'split',view:null},ref)
function preview(run, value=2) {
  const step = branch(run).frame.step
  const bytes = JSON.stringify({ step, value, branch:run.active })
  const artifact = digest(bytes)
  store.set(artifact,bytes)
  return change(run,{ type:'preview',step,artifact,value,unit:'u' },ref)
}
const apply = run => change(run,{ type:'apply', approval:run.pending.artifact },ref)
const edit = (run,type,name) => change(run,name ? {type,name} : {type},ref)
function reopen(run, live=ref, inventory=store) {
  const {raw,hash} = save(run)
  return restore(raw,hash,run.definition,live,inventory)
}

for (const route of routes) {
  test('JN-11/12 ' + route.id + ' compiles, runs typed sequence and replays offline', () => {
    let run = start(route,ref)
    for (const task of compile(route)) {
      run = apply(preview(enter(run,task.id)))
      const out = head(run)[task.id]
      assert.equal(out.kind,task.gives)
      assert.deepEqual(out.dependencies,task.needs.map(id => head(run)[id].artifact))
    }
    const cold = reopen(run)
    assert.equal(cold.status,'resume')
    assert.deepEqual(cold.run,run)
  })
}
test('JN-11 reject duplicate ids, cycles, wrong kind, untrusted fields and unavailable capabilities', () => {
  for (const patch of [{id:'body'},{needs:['plot']},{op:'shell'},{op:'fetch'},{execute:'run()'}]) {
    const invalid = structuredClone(routes[0])
    Object.assign(invalid.steps[1],patch)
    assert.throws(() => compile(invalid))
  }
  assert.throws(() => compile(routes[0],['body']),/capability/)
  assert.throws(() => enter(start(routes[0],ref),'axis'),/frame/)
})
test('JN-10 invalid params, stale or unapproved Apply and cancel do not modify history', () => {
  const run = start(routes[0],ref)
  assert.throws(() => preview(run,-1),/parameter/)
  const draft = preview(run)
  assert.throws(() => change(draft,{ type:'apply',approval:draft.pending.artifact },changed),/stale/)
  assert.throws(() => change(draft,{ type:'apply',approval:'different' },ref),/approval/)
  assert.throws(() => edit(draft,'undo'),/decision/)
  const cancelled = edit(draft,'cancel')
  assert.equal(cancelled.pending,null)
  assert.deepEqual(cancelled.branches,run.branches)
  assert.equal(run.pending,null)
})
test('JN-10 sibling remains intact when replacing upstream result and truncating redo', () => {
  const body = apply(preview(start(routes[0],ref)))
  const original = apply(preview(enter(body,'wall')))
  const fork = edit(original,'fork','alternative')
  const newBody = apply(preview(enter(fork,'body'),3))
  assert.equal(head(newBody).wall,undefined)
  const undo = edit(newBody,'undo')
  assert.deepEqual(head(undo),head(original))
  assert.deepEqual(head(edit(undo,'redo')),head(newBody))
  const other = apply(preview(undo,4))
  assert.throws(() => edit(other,'redo'),/history/)
  const main = edit(reopen(other).run,'switch','main')
  assert.deepEqual(head(main),head(original))
  assert.equal(branch(main).frame.step,'wall')
})
test('JN-12 interrupted decision returns only with verified bytes, stale run is historical', () => {
  const run = preview(start(routes[0],ref))
  const cold = reopen(run)
  assert.equal(cold.status,'decision')
  assert.deepEqual(cold.run.pending,run.pending)
  assert.deepEqual(head(cold.run),{})
  assert.equal(reopen(run,changed).status,'historical')
  assert.equal(reopen(run,null).run,undefined)
  assert.equal(reopen(run,ref,new Map()).status,'blocked')
  assert.equal(reopen(run,ref,new Map([[run.pending.artifact,'corrupt']])).status,'blocked')
  assert.equal(reopen(edit(run,'cancel'),ref,new Map()).status,'resume')
})
test('JN-12 reject corrupt inventory, future version, command injection, definition drift and oversize', () => {
  const run = start(routes[0],ref)
  const { raw,hash } = save(run)
  assert.throws(() => restore(raw+' ',hash,routes[0],ref,store),/bad checkpoint/)
  assert.throws(() => restore(raw,hash,routes[1],ref,store),/unsupported/)
  for (const patch of [{format:'future'},{events:[{type:'execute'}]},{events:[{type:['undo']}]},{events:Array(513).fill({})}]) {
    const body = JSON.stringify({...JSON.parse(raw),...patch})
    assert.throws(() => restore(body,digest(body),routes[0],ref,store))
  }
  assert.throws(() => restore(' '.repeat(262145),'x',routes[0],ref,store),/checkpoint/)
})
test('JN-12 validated legacy projection preserves independent modes, camera and pending draft', () => {
  assert.equal(migrateValidatedFlow({version:1,step:'mesh'}).frame.mode,'guided')
  const flow = {version:2,step:'analysis',preview:true,viewer:'full',geometryView:'guided',analysis:{camera:{fov:46}},draft:{input:'p'}}
  const result = migrateValidatedFlow(flow)
  assert.deepEqual(result.modes,{geometry:'guided',mesh:'native'})
  assert.equal(result.status,'decision')
  assert.deepEqual(result.recipe,flow)
  assert.throws(() => migrateValidatedFlow({...flow,version:3}),/unsupported/)
})
const before = { source:ref, method:'sample/v1', quantity:'wall', unit:'1/u', frame:'world',
  rows:[{id:'a',x:1,y:null},{id:'b',x:2,y:4}], warnings:['masked'] }
const after = { ...before, source:changed, rows:[{id:'z',x:1.25,y:3}] }
test('JN-13 paired snapshot preserves independent grids, nulls, warnings and history', () => {
  const {bytes,hash} = pair(before,after)
  const report = readPair(bytes,hash,changed)
  assert.equal(report.beforeLive,false)
  assert.equal(report.afterLive,true)
  assert.deepEqual(report.before,before)
  assert.deepEqual(report.after,after)
  assert.equal(readPair(bytes,hash,ref).afterLive,false)
  assert.throws(() => readPair(bytes.replace('1.25','1.26'),hash,changed),/bad pair/)
})
test('JN-13 reject incompatible methods, frames, units and nonfinite measurements', () => {
  for (const patch of [{unit:'mm'},{method:'other'},{frame:'local'},{rows:[{id:'a',x:1,y:Infinity}]}])
    assert.throws(() => pair(before,{ ...after,...patch }))
})
