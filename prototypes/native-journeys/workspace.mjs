// Model of a single App host. Adapters and histories are opaque, retained by reference.
export const modes = ['guided', 'native', 'split']
export const targets = {
  construct: ['geometry', 'procedural', 'construction', 'body'],
  transform: ['geometry', 'procedural', 'transform', 'body'],
  measure: ['geometry', 'procedural', 'measure', 'body'],
  topology: ['surfaces', 'mesh', 'operations', 'topology'],
  analyze: ['surfaces', 'mesh', 'analyze', 'analysis'],
  profile: ['graphs', 'graph2d', 'series', 'probe'],
  frames: ['curves', 'curve', 'analysis', 'probe'],
  sweep: ['curves', 'curve', 'definition', 'sweep'],
  differential: ['surfaces', 'param', 'analysis', 'probe']
}

export function check(condition, reason) {
  if (!condition) throw Error(reason)
}
export function equal(a, b) {
  if (a === b) return true
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object' || Array.isArray(a) !== Array.isArray(b)) return false
  return Object.keys(a).length === Object.keys(b).length &&
    Object.keys(a).every(key => Object.hasOwn(b, key) && equal(a[key], b[key]))
}
export function validateRef(ref) {
  check(ref && ['id','fingerprint'].every(k => typeof ref[k] === 'string' && ref[k].length > 0) &&
    ['revision','generation'].every(k => Number.isSafeInteger(ref[k]) && ref[k] >= 0), 'invalid reference')
}
export function viewOK(view, graph) {
  const vector = (v,n) => Array.isArray(v) && v.length === n && v.every(Number.isFinite)
  if (graph) return vector(view?.bounds,4) && view.bounds[0] < view.bounds[1] && view.bounds[2] < view.bounds[3]
  if (!vector(view?.eye,3) || !vector(view.target,3) || !vector(view.up,3) ||
      !Number.isFinite(view.fov) || view.fov <= 0 || view.fov >= 180) return false
  const [a,b,c] = view.eye.map((x,i) => x - view.target[i])
  const [u,v,w] = view.up
  const area = Math.hypot(b*w-c*v, c*u-a*w, a*v-b*u)
  return Number.isFinite(area) && area > 0
}

function plan(request, current) {
  const { step, task, mode, source, selection, view } = request
  check(step && Object.hasOwn(targets, task) && modes.includes(mode), 'unknown step, task or mode')
  validateRef(source)
  check(equal(source, current?.ref), 'stale source')
  check(current.exact && current.adapter, 'verified source required')
  const [module, kind, tab, inspector] = targets[task]
  check(kind === current.kind, 'wrong dataset')
  if (view) check(viewOK(view, module === 'graphs'), 'invalid view')
  check(current.accepts(selection), 'invalid pick')
  return { module, kind, tab, inspector, adapter: current.adapter, source, step, task, mode, selection,
    view: view ?? null, fit: !view, suppressAutoBrowse: true }
}

// Prepare in isolation. During mount the committed strip still shows the last good state.
// host.install is synchronous, host.ready resolves only after native document + tool acknowledgement.
export class Workspace {
  #root
  #pending
  #token = 0
  active = null
  dirty = false
  constructor(host) { this.host = host }
  cancel() {
    const pending = this.#pending
    if (!pending) return
    this.#pending = null
    pending.controller.abort()
    if (pending.mounted) this.host.restore(pending.before)
  }
  async open(input) {
    this.cancel()
    check(!this.dirty, 'resolve pending edits')
    const request = structuredClone(input)
    if (request.mode === 'guided') {
      this.close()
      return 'guided'
    }
    const host = this.host
    const read = () => plan(request, host.resolve(request.source.id))
    const target = read()
    if (this.active && equal({ ...this.active, mode: request.mode }, request)) {
      host.layout(request.mode)
      this.active = request
      return 'layout'
    }
    const ticket = { controller: new AbortController(), token: ++this.#token }
    this.#pending = ticket
    const verify = () => {
      check(this.#pending === ticket, 'superseded')
      check(read().adapter === target.adapter, 'adapter replaced')
    }
    try {
      await host.prepare(target, ticket.controller.signal)
      verify()
      ticket.before = host.capture()
      ticket.mounted = true
      host.install(target, ticket.token)
      const ack = await host.ready(ticket.token, ticket.controller.signal)
      verify()
      check(ack === ticket.token, 'wrong acknowledgement')
      this.#root ??= ticket.before
      this.#pending = null
      this.active = request
      return 'ready'
    } catch (error) {
      if (this.#pending === ticket) this.cancel()
      throw error
    }
  }
  close() {
    this.cancel()
    check(!this.dirty, 'resolve pending edits')
    if (this.#root) this.host.restore(this.#root)
    this.#root = null
    this.active = null
  }
}

// Pure reducer for movement after the host acknowledges the target.
export function navigate(state, action, available) {
  const next = structuredClone(state)
  const { type, step, mode } = action
  if (type === 'visit' || type === 'inspect') {
    check(available.includes(step), 'blocked step')
    if (type === 'inspect') {
      check(next.stack.length < 8, 'return stack full')
      next.stack.push(next.frame)
    } else {
      check(!next.stack.length, 'return first')
      next.step = step
    }
    next.frame = { step, mode: mode ?? next.frame.mode, focus: 'heading', view: null }
  } else if (type === 'return') {
    const prior = next.stack.pop()
    check(prior && available.includes(prior.step), 'return unavailable')
    next.frame = prior
  } else if (type === 'mode') next.frame.mode = mode
  else throw Error('unknown action')
  check(modes.includes(next.frame.mode), 'invalid mode')
  return next
}
