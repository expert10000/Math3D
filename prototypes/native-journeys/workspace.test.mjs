import test from 'node:test'
import assert from 'node:assert/strict'
import { Workspace, navigate, targets, viewOK } from './workspace.mjs'
import { linkIndex } from './links.mjs'

const ref = { id:'m', revision:7, generation:3, fingerprint:'indexed' }
const camera = { eye:[0,0,2], target:[0,0,0], up:[0,1,0], fov:52 }
const request = { step:'wall', task:'analyze', mode:'native', source:ref, selection:0, view:camera }
function fixture() {
  const original = { module:'graphs', adapter:{ history:['add plot'] }, focus:'plot-2' }
  const dataset = { kind:'mesh', ref, exact:true, adapter:{ history:[] }, accepts:i => i === 0 }
  const host = {
    scene:original, mounts:0, restores:0, resolve:() => dataset,
    capture() { return this.scene },
    restore(scene) { this.scene = scene; this.restores++ },
    layout(mode) { this.scene = { ...this.scene, mode } },
    prepare() {}, ready:token => token,
    install(scene) { this.mounts++; this.scene = scene }
  }
  return { host, original, dataset, run:new Workspace(host) }
}

for (const [task,[module,kind,tab,inspector]] of Object.entries(targets)) {
  test('JN-03 host routes ' + task + ' and preserves opaque owner', async () => {
    const { host, original, dataset, run } = fixture()
    dataset.kind = kind
    await run.open({ ...request, task, view:null })
    assert.deepEqual([host.scene.module,host.scene.tab,host.scene.inspector], [module,tab,inspector])
    assert.equal(host.scene.fit,true)
    assert.equal(host.scene.adapter,dataset.adapter)
    run.close()
    assert.equal(host.scene,original)
  })
}
test('JN-06 native Analyze selects zero, Split keeps camera and Guided restores once', async () => {
  const { host, original, run } = fixture()
  await run.open(request)
  assert.deepEqual([host.scene.module,host.scene.kind,host.scene.tab,host.scene.selection], ['surfaces','mesh','analyze',0])
  const view = host.scene.view
  assert.equal(await run.open({ ...request, mode:'split' }), 'layout')
  assert.equal(host.scene.view,view)
  assert.equal(host.mounts,1)
  run.dirty = true
  await assert.rejects(run.open({mode:'guided'}),/pending/)
  run.dirty = false
  await run.open({mode:'guided'})
  run.close()
  assert.equal(host.scene.adapter,original.adapter)
  assert.equal(host.restores,1)
})
test('JN-03 reject proxy, wrong tool, invalid pick and degenerate view before mount', async () => {
  const { host, dataset, run } = fixture()
  dataset.exact = false
  await assert.rejects(run.open(request),/verified/)
  dataset.exact = true
  for (const delta of [{task:'unknown'},{task:'frames'},{selection:1},{view:{...camera,fov:180}}])
    await assert.rejects(run.open({ ...request,...delta }))
  assert.equal(host.mounts,0)
  assert.ok(!viewOK({ ...camera,up:[0,0,1] },false))
  assert.ok(viewOK({bounds:[-1,1,0,3]},true))
  assert.ok(!viewOK({bounds:[1,1,0,3]},true))
})
test('JN-03 stale after prepare or after mount cannot change active workspace', async () => {
  for (const stage of ['prepare','ready']) {
    const { host, dataset, run, original } = fixture()
    host[stage] = token => { dataset.ref = { ...ref, fingerprint:'reordered' }; return token }
    await assert.rejects(run.open(request),/stale/)
    assert.equal(host.scene,original)
    assert.equal(host.restores,stage === 'ready' ? 1 : 0)
  }
})
test('JN-03 partial install or wrong acknowledgement rolls back to last committed view', async () => {
  const { host, run, original } = fixture()
  await run.open(request)
  const committed = host.scene
  host.ready = () => -1
  await assert.rejects(run.open({ ...request,task:'topology' }),/acknowledgement/)
  host.install = () => { host.scene = null; throw Error('lost context') }
  await assert.rejects(run.open({ ...request,task:'topology' }),/context/)
  assert.equal(host.scene, committed)
  run.close()
  assert.equal(host.scene,original)
})
test('JN-03 cancel restores promptly even if mount ignores abort, late ack cannot steal focus', async () => {
  const { host, run, original } = fixture()
  const latch = Promise.withResolvers()
  host.ready = () => latch.promise
  const slow = run.open(request)
  await Promise.resolve()
  assert.equal(host.mounts,1)
  run.cancel()
  assert.equal(host.scene,original)
  host.ready = token => token
  await run.open({ ...request,task:'topology' })
  latch.resolve(1)
  await assert.rejects(slow,/superseded/)
  assert.equal(host.scene.tab,'operations')
})
test('JN-04 detour stack restores exact frame and leaves run state alone', () => {
  const state = { step:'plot', frame:{step:'plot',view:{bounds:[0,2,1,5]},mode:'guided',focus:'row_8'},
    stack:[], parameters:{radius:2}, evidence:['e1'] }
  const available = ['plot','wall','axis']
  const wall = navigate(state,{type:'inspect',step:'wall',mode:'native'},available)
  assert.equal(wall.step,'plot')
  const axis = navigate(wall,{type:'inspect',step:'axis'},available)
  assert.throws(() => navigate(axis,{type:'visit',step:'plot'},available),/return first/)
  assert.throws(() => navigate(wall,{type:'return'},['wall']),/unavailable/)
  assert.deepEqual(navigate(navigate(axis,{type:'return'},available),{type:'return'},available),state)
})

const refs = { mesh:ref, graph:{ ...ref,id:'g' }, curve:{ ...ref,id:'c' } }
const row = { id:'row_1', x:2, y:3 }
const station = { branch:'outer',t:8,fraction:.8 }
const triple = { id:'p', row:row.id, face:0, station }
const data = { refs, series:'line', rows:[row,{id:'gap',x:3,y:null}], faces:2, triples:[triple] }
const picks = { graph:{series:'line', ...row}, mesh:0, curve:station }
test('JN-09 each origin gives the exact same triple, repeated sequence and echoes are ignored', () => {
  const select = linkIndex(data)
  let seq = 0
  for (const [from,pick] of Object.entries(picks)) {
    const event = { seq:++seq, from,pick }
    assert.deepEqual(select(refs,event).selection,{id:'p',...picks})
    assert.equal(select(refs,event).status,'ignored')
    assert.equal(select(refs,{ ...event,seq:seq+1,echo:true }).status,'ignored')
  }
})
test('JN-09 gaps, changed floats, caps and unknown station never snap', () => {
  const select = linkIndex(data)
  let seq = 0
  for (const [from,pick] of [['graph',{...picks.graph,x:2.00001}],['graph',{series:'line',...data.rows[1]}],
    ['mesh',1],['curve',{...station,branch:'inner'}]])
    assert.equal(select(refs,{ seq:++seq, from,pick }).status,'unlinked')
  assert.throws(() => linkIndex({...data,triples:[{...triple,row:'gap'}]}),/correspondence/)
})
test('JN-09 reject stale generation, document, revision or same-count replacement on any side', () => {
  const select = linkIndex(data)
  for (const key of Object.keys(refs)) for (const delta of [{generation:4},{revision:8},{id:'z'},{fingerprint:'new'}])
    assert.throws(() => select({...refs,[key]:{...refs[key],...delta}},{seq:1,from:'mesh',pick:0}),/stale/)
})
test('JN-09 welded seam needs a branch choice', () => {
  const other = { ...triple,id:'q',station:{t:0,fraction:0,branch:'start'} }
  const select = linkIndex({ ...data,triples:[triple,other] })
  const event = { seq:1, from:'mesh',pick:0 }
  assert.equal(select(refs,event).options.length,2)
  assert.throws(() => select(refs,{ ...event,seq:2,choice:'missing' }),/choice/)
  assert.equal(select(refs,{ ...event,seq:3,choice:'q' }).selection.curve.t,0)
})

test('JN-03 adapter replacement with unchanged generation prevents publication', async () => {
  const { host, dataset, run, original } = fixture()
  host.ready = token => { dataset.adapter = {history:[]}; return token }
  await assert.rejects(run.open(request),/adapter replaced/)
  assert.equal(host.scene,original)
  assert.equal(run.active,null)
})

test('JN-03 direct supersession aborts slow preparation without disturbing later handoff', async () => {
  const { host, run, original } = fixture()
  const slow = Promise.withResolvers()
  let signal
  host.prepare = (_,s) => { signal = s; return slow.promise }
  const first = run.open(request)
  host.prepare = () => {}
  await run.open({ ...request,task:'topology' })
  assert.ok(signal.aborted)
  slow.resolve()
  await assert.rejects(first,/superseded/)
  assert.equal(host.mounts,1)
  assert.equal(host.scene.inspector,'topology')
  run.close()
  assert.equal(host.scene,original)
})
