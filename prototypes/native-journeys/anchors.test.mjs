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
