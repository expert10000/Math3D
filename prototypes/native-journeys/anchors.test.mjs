import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import assert from 'node:assert/strict'

const read = file => readFileSync(new URL('../../' + file, import.meta.url), 'utf8')
const roadmap = read('docs/ASTRA_NATIVE_JOURNEYS_ROADMAP.md')
test('JN-01 roadmap anchors resolve to the named owners at the pin', () => {
  const anchors = [...roadmap.matchAll(/`([\w/.]+):(\d+) ([\w.]+)`/g)]
  assert.ok(anchors.length >= 35)
  const files = new Map()
  const mismatches = []
  for (const [, path, line, symbol] of anchors) {
    const file = path.startsWith('core/') ? path.replace('core/', 'packages/core/src/') : 'renderer/src/' + path
    if (!files.has(file)) files.set(file, read(file).split('\n'))
    const lines = files.get(file)
    if (!lines[line-1]?.includes(symbol)) {
      mismatches.push([file, line, symbol, lines.flatMap((v,i) => v.includes(symbol) ? [i+1] : [])])
    }
  }
  assert.deepEqual(mismatches, [])
})

test('JN-14 every implementation gate and route has an acceptance entry', () => {
  const matrix = read('docs/native-journeys/acceptance.md')
  const ids = Array.from({length:16},(_,i) => 'A'+String(i+1).padStart(2,'0'))
  for (const gate of [...ids,'R1','R2','R3','R4'])
    assert.equal(matrix.split('| '+gate+' ·').length,2,gate)
  for (let i=1; i<=14; i++) assert.ok(matrix.includes('JN-'+String(i).padStart(2,'0')))
})
