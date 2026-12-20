// Grade a set of answers keyed by panel ID, without running any commands.
const has = (o, k) => o != null && typeof o === 'object' && Object.hasOwn(o, k)
const at = (o, ...keys) => keys.reduce((x, k) => (has(x, k) ? x[k] : undefined), o)
const norm = (s) => String(s ?? '').trim().toLowerCase().replace(/\s+/g, ' ')

/** "100 000 PLN", "100,000" and "100.000" are the same whole number. */
const number = (s) => norm(s).replace(/pln|zł|[\s.,]/g, '')

// ---------- firewall: first match wins, implicit deny at the end (the same logic runs in src/lib/pbq.ts) ----------
const ipNum = (ip) => ip.split('.').reduce((n, x) => n * 256 + Number(x), 0)
function inNet(ip, cidr) {
  const [net, bits = '32'] = cidr.split('/')
  const size = 2 ** (32 - Number(bits))
  return Math.floor(ipNum(ip) / size) === Math.floor(ipNum(net) / size)
}
const PRIVATE = ['10.0.0.0/8', '172.16.0.0/12', '192.168.0.0/16']
export function objectMatches(obj, ip) {
  if (!obj || !(obj.internet || obj.nets)) return false
  if (obj.internet) return !PRIVATE.some((n) => inNet(ip, n))
  return obj.nets.some((n) => inNet(ip, n))
}
/** A service is one port or a range (ports: [low, high], e.g. RTP media). */
const portHit = (svc, port) => (svc.ports ? port >= svc.ports[0] && port <= svc.ports[1] : svc.port === port)
export function evaluate(panel, rules, flow) {
  for (let i = 0; i < rules.length; i++) {
    const r = rules[i]
    const svc = has(panel.services, r.svc) ? panel.services[r.svc] : null
    if (!svc || !['allow', 'deny'].includes(r.action)) continue
    if (svc.proto && (svc.proto !== flow.proto || !portHit(svc, flow.port))) continue
    if (objectMatches(panel.objects[r.src], flow.src) && objectMatches(panel.objects[r.dst], flow.dst)) return { action: r.action, rule: i }
  }
  return { action: 'deny', rule: -1 }
}

// ---------- terminal: what the student changed on a simulated host, on top of its starting state ----------
function hostView(host, delta) {
  const list = (k) => (Array.isArray(at(delta, k)) ? at(delta, k).map(String) : [])
  return {
    killed: (pid) => list('killed').includes(String(pid)),
    locked: (user) => list('locked').includes(user),
    denied: (ip) => list('deny').includes(ip),
    exists: (path) => (has(at(delta, 'fs'), path) ? at(delta, 'fs', path) !== null : has(host.files, path)),
    content: (path) => {
      if (has(at(delta, 'fs'), path)) return String(at(delta, 'fs', path, 'c') ?? '')
      const f = at(host, 'files', path)
      return typeof f === 'string' ? f : String(f?.c ?? '')
    },
    paths: () => [...new Set([...Object.keys(host.files || {}), ...Object.keys(at(delta, 'fs') || {})])].filter((p) => (has(at(delta, 'fs'), p) ? delta.fs[p] !== null : true)),
  }
}

const sameSet = (a, b) => a.length === b.length && a.every((x) => b.includes(x))

/** Every check of a panel: { key, label, ok, want?, why? }. want/why go to the student only with the solution, why is { en, pl } as written in the scenario. */
const GRADERS = {
  doc: () => [],
  logs: () => [],
  form: (p, a) => p.fields.map((f) => {
    const v = at(a, f.key) ?? f.start // a prefilled setting the student left alone
    const ok = f.kind === 'multi' ? Array.isArray(v) && sameSet([...new Set(v)], f.answer)
      : f.kind === 'text' ? f.answer.some((x) => (f.numeric ? number(x) === number(v) : norm(x) === norm(v)))
        : v === f.answer
    const name = (k) => f.options?.find((o) => o.id === k)?.label ?? k
    return { key: f.key, label: f.label, ok, want: f.kind === 'text' ? f.answer[0] : f.kind === 'multi' ? f.answer.map(name) : name(f.answer),
      got: v === undefined ? undefined : Array.isArray(v) ? v.slice(0, 20).map(name) : f.kind === 'text' ? String(v).slice(0, 200) : name(v), why: f.why }
  }),
  grid: (p, a) => p.rows.flatMap((r) => p.cols.map((c) => ({
    key: `${r.key}.${c.key}`, label: r.cells[0], sub: c.label, ok: at(a, r.key, c.key) === r.answer[c.key],
    want: c.options.find((o) => o.id === r.answer[c.key])?.label, got: c.options.find((o) => o.id === at(a, r.key, c.key))?.label, why: r.why,
  }))),
  order: (p, a) => p.answer.map((id, i) => ({
    key: String(i), label: `${i + 1}.`, ok: at(a, String(i)) === id, want: p.items.find((x) => x.id === id).label, got: p.items.find((x) => x.id === at(a, String(i)))?.label, why: p.items.find((x) => x.id === id).why,
  })),
  place: (p, a) => p.slots.map((s) => ({
    key: s.id, label: s.label, ok: at(a, s.id) === s.answer, want: p.tokens.find((t) => t.id === s.answer)?.label, got: p.tokens.find((t) => t.id === at(a, s.id))?.label, why: s.why,
  })),
  rules: (p, a) => {
    const rules = Array.isArray(a) ? a.slice(0, 40).filter((r) => r && typeof r === 'object') : p.start
    return p.checks.map((c) => {
      const bad = c.flows.filter((f) => evaluate(p, rules, f).action !== c.expect)
      return { key: c.key, label: c.label, ok: bad.length === 0, why: c.why, want: bad.slice(0, 4).map((f) => `${f.src} > ${f.dst} ${f.proto}/${f.port}: ${c.expect === 'allow' ? 'blocked, should pass' : 'passes, should be blocked'}`) }
    })
  },
  terminal: (p, a) => (p.checks || []).map((c) => {
    const view = (id) => hostView(p.hosts.find((h) => h.id === id), at(a, id))
    let ok = false
    try { ok = Boolean(c.test(view)) } catch { /* malformed state = not done */ }
    return { key: c.key, label: c.label, ok, want: c.commands, why: c.why }
  }),
}

export function grade(scenario, answers) {
  const checks = scenario.panels.flatMap((p) => GRADERS[p.type](p, at(answers, p.id)).map((c) => ({ panel: p.id, ...c })))
  return { checks, score: checks.filter((c) => c.ok).length, max: checks.length }
}

/** What the browser may see before the solution: a whitelist per panel type, so a new field never leaks by accident. */
const pick = (o, keys) => Object.fromEntries(keys.filter((k) => k in o).map((k) => [k, o[k]]))
const BASE = ['id', 'type', 'title', 'note', 'hint', 'wide']
const PUBLIC = {
  doc: (p) => pick(p, ['body']),
  logs: (p) => pick(p, ['columns', 'rows']),
  form: (p) => ({ ...pick(p, ['device', 'groups']), fields: p.fields.map((f) => pick(f, ['key', 'label', 'kind', 'options', 'group', 'placeholder', 'start'])) }),
  grid: (p) => ({ ...pick(p, ['head', 'cols']), rows: p.rows.map((r) => pick(r, ['key', 'cells'])) }),
  order: (p) => ({ items: p.items.map((i) => pick(i, ['id', 'label'])) }),
  place: (p) => ({ ...pick(p, ['tokens', 'nodes', 'links', 'zones']), slots: p.slots.map((s) => pick(s, ['id', 'label', 'x', 'y'])) }),
  rules: (p) => pick(p, ['objects', 'services', 'start', 'requirements']),
  terminal: (p) => ({ hosts: p.hosts, hasTasks: Boolean(p.checks?.length) }),
}
export const publicPanel = (p) => ({ ...pick(p, BASE), ...PUBLIC[p.type](p) })
export const META = ['id', 'title', 'titlePl', 'day', 'modules', 'objectives', 'domain', 'minutes', 'difficulty']
export const meta = (s) => pick(s, META)
// a line "---" in the English brief separates the story from the instructions (two parts in the exam view)
const SPLIT = '\n\n---\n\n'
export const publicScenario = (s) => ({ ...meta(s), brief: { en: s.brief.en.replace(SPLIT, '\n\n'), pl: s.brief.pl }, panels: s.panels.map(publicPanel) })

/** The exam view: English only, no hints, no time, difficulty or objectives. */
const english = (x) => (Array.isArray(x) ? x.map(english) : !x || typeof x !== 'object' ? x : typeof x.en === 'string' && typeof x.pl === 'string' ? x.en : Object.fromEntries(Object.entries(x).map(([k, v]) => [k, english(v)])))
export function examVersion(s) {
  const [story, instructions = ''] = s.brief.en.split(SPLIT)
  return english({ id: s.id, title: s.title, story, instructions, exam: s.exam || null, panels: s.panels.map((p) => { const { hint: _, ...x } = publicPanel(p); return x }) })
}

/** The full right answer in the shape of the student's answers (terminal: none, the commands are in the checks). */
export function solutionAnswers(s) {
  const out = {}
  for (const p of s.panels) {
    if (p.type === 'form') out[p.id] = Object.fromEntries(p.fields.map((f) => [f.key, f.kind === 'text' ? f.answer[0] : f.answer]))
    if (p.type === 'grid') out[p.id] = Object.fromEntries(p.rows.map((r) => [r.key, r.answer]))
    if (p.type === 'order') out[p.id] = Object.fromEntries(p.answer.map((id, i) => [String(i), id]))
    if (p.type === 'place') out[p.id] = Object.fromEntries(p.slots.map((x) => [x.id, x.answer]))
    if (p.type === 'rules') out[p.id] = p.solution
  }
  return out
}
