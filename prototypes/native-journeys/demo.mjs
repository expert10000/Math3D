import { modes, navigate, targets } from './workspace.mjs'
import { compile, routes } from './builder.mjs'
import { linkIndex } from './links.mjs'

const el = id => document.getElementById(id)
const route = compile(routes[0])
const ids = route.map(step => step.id)
const labels = ['Body','Wall','Plot','Axis']
const modules = ['Geometry','Mesh','Graph','Curves']
const hints = [
  ['Review the bend','Check the placed body before sampling the outer wall. The section identifies a physical station on the bend.'],
  ['Inspect a wall face','Choose a triangle below. Its parent and wall interval determine the matching row.'],
  ['Find peak curvature','Choose the highest recorded wall value. Inspect its triangle and return here to compare another sample.'],
  ['Trace the centerline','Follow the selected interval to its centerline station. The marker follows the exact linked sample.']
]
const ref = id => ({ id,revision:7,generation:1,fingerprint:'fixture-'+id })
const refs = { mesh:ref('elbow'),curve:ref('axis'),graph:ref('plot') }
const rows = [.46,.68,1.14,.79,.51].map((y,i) => ({ id:'row_'+(i+1),x:i+.5,y }))
const triples = rows.map(({id},i) => ({ id:'e'+i,row:id,face:19+4*i,station:{branch:'outer',t:i+.5,fraction:(i+.5)/5} }))
const lookup = linkIndex({ refs,rows,triples,faces:48,series:'peak' })
const initial = { step:'plot', frame:{step:'plot',mode:'split',focus:'heading',view:null}, stack:[] }
let state = initial, selected = 2, seq = 0, stale = false
const cap = s => s[0].toUpperCase()+s.slice(1)
function buttons(group, names, click) {
  names.forEach((name,i) => {
    const button = document.createElement('button')
    button.textContent = name
    button.onclick = () => click(i)
    el(group).append(button)
  })
}
const group = (name,apply) => Array.from(el(name).children).forEach(apply)
function move(action) {
  state = navigate(state,action,ids)
  render()
}
buttons('modes',modes.map(cap),i => move({type:'mode',mode:modes[i]}))
buttons('steps',labels.map((v,i) => (i+1)+'  '+v),i => move({type:'visit',step:ids[i]}))
buttons('sample',rows,i => {
  const entry = triples[i]
  const from = {body:'mesh',wall:'mesh',plot:'graph',axis:'curve'}[state.frame.step]
  const pick = {graph:{series:'peak',...rows[i]},mesh:entry.face,curve:entry.station}[from]
  const result = lookup(refs,{from,pick,seq:++seq})
  if (result.status === 'selected') selected = triples.findIndex(t => t.id === result.selection.id)
  render()
})
function diagram(i) {
  const start = '<svg viewBox="0 0 560 335" role="img" aria-label="Schematic of '+modules[i]+' sample '+(selected+1)+'">'
  const point = (x,y,k) => `<circle cx="${x}" cy="${y}" r="${k===selected?10:6}" fill="${k===selected?'#ba4918':'#00695e'}" stroke="white" stroke-width="3"/>`
  if (i === 2) {
    const coords = rows.map(({y},k) => [80+k*100,280-y*185])
    return start + `<path d="M55 50V280H520" fill="none" stroke="#597482"/>
    <text x="55" y="31">Peak |H| (1/u)</text><text x="493" y="320">s (u)</text>
    <path d="M${coords[selected].join(' ')}V280" stroke="#ba4918" stroke-dasharray="5 4"/>
    <polyline points="${coords.join(' ')}" fill="none" stroke="#007569" stroke-width="4"/>` +
      coords.map(([x,y],k) => point(x,y,k)+`<text text-anchor="middle" x="${x}" y="306">${rows[k].x}</text>`).join('') + '</svg>'
  }
  const path = 'M52 252 H207 A126 126 0 0 0 333 126 V31'
  const coords = [[95,252],[193,252],[296.1,215.1],[333,128],[333,58]]
  const [x,y] = coords[selected]
  const angle = [0,0,-45,-90,-90][selected]
  return start + `<g fill="none" stroke-linejoin="round">
    <path d="${path}" stroke="#426876" stroke-width="85"/>
    <path d="${path}" stroke="#c7e1e3" stroke-width="81"/>
    <path d="${path}" stroke="#387181" stroke-dasharray="7 5" stroke-width="2"/>
    ${i===1 ? '<path d="M52 211L120 293L172 211L234 290L250 200L340 225L288 155L374 129L292 69L374 32" stroke="#467a84" stroke-width="2"/>' : ''}
    <path d="M${x} ${y}H407" stroke="#ba4918" stroke-dasharray="5 4"/>
    <ellipse cx="${x}" cy="${y}" rx="10" ry="43" transform="rotate(${angle} ${x} ${y})" stroke="#ba4918" stroke-width="3"/>
    </g><text x="415" y="${y+6}">s = ${rows[selected].x} u</text>` +
    coords.map(([x,y],k) => point(x,y,k)).join('') + '</svg>'
}
function render() {
  const {step,mode} = state.frame
  const i = ids.indexOf(step)
  const [, , tab, tool] = targets[route[i].task]
  const row = rows[selected]
  const entry = triples[selected]
  const returning = state.stack.length > 0
  group('modes',(b,k) => b.setAttribute('aria-pressed',modes[k]===mode))
  group('steps',(b,k) => {
    b.setAttribute('aria-current',ids[k]===state.step?'step':'false')
    b.disabled = returning || stale
  })
  group('sample',(b,k) => {
    b.textContent = ['s '+rows[k].x,'Face '+triples[k].face,'Row '+(k+1),'t '+triples[k].station.t][i]
    b.setAttribute('aria-pressed',k===selected)
    b.disabled = stale
  })
  el('stage').dataset.mode = mode
  el('progress').textContent = returning ? 'Inspecting '+labels[i] : 'Step '+(i+1)+' of 4'
  el('instruction').textContent = hints[i][0]
  el('hint').textContent = hints[i][1]
  el('module').textContent = (mode==='guided'?'Guided ':'')+modules[i]
  el('tab').textContent = cap(tab)+'  /  Elbow r7'
  el('drawing').innerHTML = diagram(i)
  el('tool').textContent = cap(tool)
  const facts = [['Graph row',row.id],['Mesh face',entry.face],['Parent',11+4*selected],['Station',row.x+' u'],['Peak |H|',row.y+' u⁻¹']]
  el('facts').innerHTML = facts.map(([k,v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('')
  el('readout').textContent = 'Face '+entry.face+' · '+row.id+' · '+row.y+' u⁻¹'
  el('back').disabled = stale || returning || !i
  el('back').onclick = () => move({type:'visit',step:ids[i-1]})
  el('next').textContent = returning ? 'Return to '+labels[ids.indexOf(state.step)] : i===3 ? 'Start over' : 'Next · '+labels[i+1]+' →'
  el('next').disabled = stale
  el('next').onclick = () => move(returning ? {type:'return'} : {type:'visit',step:ids[(i+1)%4]})
  for (const button of [el('inspect'),el('detour')]) {
    button.hidden = returning || (button.id==='detour' && mode==='split')
    button.disabled = stale
    button.textContent = i===2 ? 'Inspect in Mesh' : 'Inspect in Graph'
    button.onclick = () => { move({type:'inspect',mode:'native',step:i===2?'wall':'plot'}); el('next').focus() }
  }
  el('open').disabled = stale
  el('open').hidden = mode!=='guided'
  el('open').onclick = () => { move({type:'mode',mode:'native'}); el('modes').children[1].focus() }
  el('guideButton').onclick = () => { move({type:'mode',mode:'guided'}); el('modes').children[0].focus() }
  el('status').textContent = stale ? 'Historical only. Elbow r7 changed to r8. Reset to reload the fixture.' :
    'Linked · '+row.id+' ↔ face '+entry.face+' ↔ station '+row.x+' u'
  el('stale').disabled = stale
  group('modes',b => b.disabled=stale && b.textContent!=='Guided')
}
el('stale').onclick = () => {
  const live = structuredClone(refs)
  live.mesh.revision++
  try { lookup(live,{from:'mesh',pick:0,seq:++seq}) }
  catch (e) { if (e.message !== 'stale binding') throw e; stale=true }
  render()
  el('reset').focus()
}
el('reset').onclick = () => { state = initial; selected = 2; stale = false; render() }
render()
