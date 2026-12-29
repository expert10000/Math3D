import { check, equal } from './workspace.mjs'

// Closed registry. Task identity fixes input types, output, adapter and approval.
export const registry = {
  body:       { needs:[],                     gives:'Body', task:'construct', apply:true },
  wall:       { needs:['Body'],               gives:'Mesh', task:'analyze' },
  plot:       { needs:['Mesh'],               gives:'Rows', task:'profile' },
  axis:       { needs:['Rows','Body'],        gives:'Station', task:'frames' },
  spine:      { needs:[],                     gives:'Sweep', task:'sweep' },
  shell:      { needs:['Sweep'],              gives:'Mesh', task:'topology' },
  station:    { needs:['Rows','Sweep'],       gives:'Station', task:'frames' },
  patch:      { needs:[],                     gives:'Surface', task:'differential' },
  grid:       { needs:['Surface'],            gives:'Mesh', task:'analyze' },
  baseline:   { needs:[],                     gives:'Baseline', task:'measure' },
  move:       { needs:['Baseline'],           gives:'Body', task:'transform', apply:true },
  compare:    { needs:['Baseline','Body'],    gives:'Rows', task:'profile' },
  inspect:    { needs:['Rows','Body'],        gives:'Section', task:'measure' }
}
const step = (id, needs=[], op=id) => ({ id, op, needs })
export const routes = [
  { id:'bend',version:1,steps:[step('body'),step('wall',['body']),step('plot',['wall']),step('axis',['plot','body'])] },
  { id:'sweep',version:1,steps:[step('spine'),step('shell',['spine']),step('samples',['shell'],'plot'),step('station',['samples','spine'])] },
  { id:'surface',version:1,steps:[step('patch'),step('grid',['patch']),step('field',['grid'],'plot')] },
  { id:'repair',version:1,steps:[step('baseline'),step('move',['baseline']),step('compare',['baseline','move']),step('inspect',['compare','move'])] }
]

const validId = id => typeof id === 'string' && /^[a-z][a-z0-9-]{0,63}$/.test(id)
export const exact = (obj,fields) => obj && typeof obj === 'object' && !Array.isArray(obj) &&
  equal(Object.keys(obj).sort(),fields.split(' ').sort())
export function compile(definition, capabilities = Object.keys(registry)) {
  check(exact(definition,'id version steps') && validId(definition.id) &&
    Number.isSafeInteger(definition.version) && definition.version > 0 &&
    Array.isArray(definition.steps) && definition.steps.length > 0 && definition.steps.length <= 64, 'invalid definition')
  const outputs = new Map()
  return definition.steps.map(step => {
    check(exact(step,'id op needs') && validId(step.id) && !outputs.has(step.id), 'invalid step')
    check(Object.hasOwn(registry,step.op) && capabilities.includes(step.op), 'missing capability')
    const spec = registry[step.op]
    check(Array.isArray(step.needs) && step.needs.length === spec.needs.length &&
      step.needs.every((id,i) => outputs.get(id) === spec.needs[i]), 'missing, cyclic or mistyped input')
    outputs.set(step.id,spec.gives)
    return structuredClone({ ...spec, ...step })
  })
}
export function descendants(steps, changed) {
  const affected = new Set([changed])
  for (const step of steps) if (step.needs.some(id => affected.has(id))) affected.add(step.id)
  return [...affected]
}
