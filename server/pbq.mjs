// Simulated terminals run entirely in the browser.
import { openExamPbqs } from './practice.mjs'
import { grade, meta, publicScenario, solutionAnswers } from './pbq-grade.mjs'
import { ALL, INTRO, INTRO_EN, pbqById } from './pbq-bank.mjs'
import { loadPbq, savePbq } from './database.mjs'

const reply = (code, body) => ({ code, body })
const progress = (e) => (e ? { n: e.n || 0, best: e.best ?? null, last: e.last ?? null, max: e.max ?? null, at: e.at || null, draft: Boolean(e.answers), seen: Boolean(e.seen) } : null)

export function pbq(action, query, bd, id) {
  const en = query.get('lang') === 'en'
  const t2 = (pl, english) => en ? english : pl
  if (action === 'list') {
    const d = loadPbq()
    return reply(200, { intro: en ? INTRO_EN : INTRO, items: ALL.map((s) => ({ ...meta(s), progress: progress(d.items[s.id]) })) })
  }
  if (action === 'item') {
    const s = pbqById.get(id)
    if (!s) return reply(404, { status: 'not_found' })
    const e = loadPbq().items[id]
    const all = ALL, i = all.indexOf(s)
    return reply(200, { scenario: publicScenario(s), answers: e?.answers || {}, progress: progress(e), prev: all[i - 1]?.id || null, next: all[i + 1]?.id || null })
  }
  const s = pbqById.get(bd.id)
  if (!s) return reply(404, { status: 'not_found' })
  if (action !== 'save' && openExamPbqs()) return reply(409, { status: 'exam', message: t2('Masz otwartą sesję egzaminacyjną. Zakończ ją, a sprawdzanie i rozwiązania w treningu znów zadziałają.', 'You have an open exam session. Finish it and checking and solutions in training will work again.') })
  const answers = bd.answers && typeof bd.answers === 'object' && !Array.isArray(bd.answers) ? bd.answers : null
  const d = loadPbq()
  const e = (d.items[s.id] ||= { n: 0 })
  if (action === 'save') {
    e.answers = answers // null = start again
    savePbq(d)
    return reply(200, { status: 'ok' })
  }
  if (action === 'check') {
    const g = grade(s, answers || {})
    e.answers = answers
    e.n = (e.n || 0) + 1
    e.max = g.max
    e.last = g.score
    // a score reached after the solution was shown does not raise the best one
    if (!e.seen) e.best = Math.max(e.best ?? 0, g.score)
    e.at = new Date().toISOString()
    savePbq(d)
    return reply(200, { score: g.score, max: g.max, checks: g.checks.map(({ panel, key, label, sub, ok }) => ({ panel, key, label, sub, ok })), progress: progress(e) })
  }
  if (!e.n) return reply(409, { status: 'check_first', message: t2('Najpierw sprawdź własne rozwiązanie.', 'Check your own solution first.') })
  e.seen = true
  savePbq(d)
  return reply(200, { answers: solutionAnswers(s), checks: grade(s, answers || {}).checks, explain: s.explain, progress: progress(e) })
}
