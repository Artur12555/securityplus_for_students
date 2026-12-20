import { readFileSync, readdirSync } from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { loadPbq, savePbq } from './database.mjs'
import { examVersion, grade, solutionAnswers } from './pbq-grade.mjs'

const CONTENT = path.join(import.meta.dirname, '..', 'content', 'pbq')

export const ALL = []
for (const f of readdirSync(CONTENT).filter((x) => /^\d\d-[a-z0-9-]+\.mjs$/.test(x)).sort()) {
  ALL.push((await import(pathToFileURL(path.join(CONTENT, f)).href)).default)
}
export const INTRO = readFileSync(path.join(CONTENT, 'intro.md'), 'utf8') // what a PBQ is (shown above the list)
export const INTRO_EN = readFileSync(path.join(CONTENT, 'intro.en.md'), 'utf8')
export const pbqById = new Map(ALL.map((s) => [s.id, s]))

// ---------- exam sessions ----------
export const EXAM_PBQS = 4
export const PBQ_POINTS = 3 // a normal question is worth 1. Our choice: CompTIA publishes neither number
const r1 = (x) => Math.round(x * 10) / 10

/** PBQs for a session. used: ids from earlier sessions. Unseen first, at most 2 from one domain. */
export function drawPbqs(shuffled, used) {
  const tried = loadPbq().items
  const rank = (s) => (used.has(s.id) ? 4 : 0) + (tried[s.id]?.seen ? 2 : tried[s.id]?.n ? 1 : 0)
  const order = (list) => shuffled(list).sort((a, b) => rank(a) - rank(b))
  const out = []
  const take = (list, n) => {
    for (const strict of [true, false]) for (const s of list) {
      if (n <= 0) return
      if (out.includes(s) || (strict && out.filter((x) => x.domain === s.domain).length >= 2)) continue
      out.push(s); n--
    }
  }
  take(order(ALL), EXAM_PBQS)
  return shuffled(out)
}
/** What an exam pays: only what the student put right. Elements right from the start give nothing, breaking one costs. */
export function examPoints(s, answers) {
  const g = grade(s, answers || {}), start = grade(s, {})
  const share = Math.max(0, g.score - start.score) / Math.max(1, g.max - start.score)
  return { points: r1(PBQ_POINTS * share), full: g.score === g.max, right: g.score, elements: g.max }
}
export const pbqItem = (s) => ({ qid: 'pbq:' + s.id, pbq: s.id, answers: null, choice: null, flag: false,
  snap: { module: 'm' + String(s.modules[0]).padStart(2, '0'), lesson: '', domain: s.domain, objective: s.objectives.join(', '), title: s.title } })
/** One PBQ of a session for the browser; the solution only after the end. */
export function pbqItemView(it, k, done) {
  const s = pbqById.get(it.pbq)
  const v = { k, qid: it.qid, module: it.snap.module, lesson: '', domain: it.snap.domain, question: it.snap.title, options: [], multi: false,
    choice: it.answers ? [] : null, flagged: Boolean(it.flag), pbq: { id: it.pbq, scenario: s ? examVersion(s) : null, answers: it.answers || {} } }
  if (done) {
    const x = it.result || { points: 0, full: false }
    Object.assign(v, { ok: x.full, objective: it.snap.objective })
    Object.assign(v.pbq, { points: x.points, max: PBQ_POINTS })
    if (s) Object.assign(v.pbq, { checks: grade(s, it.answers || {}).checks, solution: solutionAnswers(s), explain: s.explain })
  }
  return v
}
/** After the end the solutions have been shown, so these scenarios no longer raise the best training score. */
export function markSeen(ids) {
  const d = loadPbq()
  for (const id of ids) (d.items[id] ||= { n: 0 }).seen = true
  savePbq(d)
}
