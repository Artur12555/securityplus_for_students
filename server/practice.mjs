// Questions are shuffled once per session. In learning mode each answer is final.
// In exam mode grading and explanations wait until the session ends.
// The timer counts active study time, ignoring long gaps between heartbeats.
import { AsyncLocalStorage } from 'node:async_hooks'
import { randomBytes, randomInt } from 'node:crypto'
import { readFileSync, readdirSync } from 'node:fs'
import path from 'node:path'
import { loadState, saveState, loadSession, saveSession, listSessions } from './database.mjs'
import { EXAM_PBQS, PBQ_POINTS, drawPbqs, examPoints, markSeen, pbqById, pbqItem, pbqItemView } from './pbq-bank.mjs'

const BANK_DIR = path.join(import.meta.dirname, '..', 'content', 'practice')
const EN_DIR = path.join(BANK_DIR, 'en')

export const DOMAINS = [
  { id: 1, name: 'General Security Concepts', pl: 'Podstawowe pojęcia bezpieczeństwa', weight: 0.16 },
  { id: 2, name: 'Threats, Vulnerabilities, and Attacks', pl: 'Zagrożenia, podatności i ataki', weight: 0.24 },
  { id: 3, name: 'Security Architecture', pl: 'Architektura bezpieczeństwa', weight: 0.19 },
  { id: 4, name: 'Security Operations', pl: 'Operacje bezpieczeństwa', weight: 0.27 },
  { id: 5, name: 'Security Program Management and Oversight', pl: 'Zarządzanie programem bezpieczeństwa', weight: 0.14 },
]
const EXAM_QUESTIONS = 90
const EXAM_SECONDS = 90 * 60
const PASS_SCALED = 750
const scaled = (pct) => Math.round(100 + 800 * pct) // orientational 100–900 scale, 750 ≈ 81%
const LEITNER_DAYS = [0, 1, 3, 7, 7] // box 1 → 1 day, 2 → 3 days, 3 and 4 → 7 days
const DAY_MS = 86_400_000
const TICK_GAP_MS = 45_000
const PBQ_SECONDS = 10 * 60 // per PBQ in an exam of PBQs only (our choice)
const MODES = ['quick', 'custom', 'exam', 'pbq', 'mistakes', 'review']
const MODE_TITLE = { quick: 'Szybka dziesiątka', custom: 'Wg modułu / lekcji', exam: 'Symulacja egzaminu', pbq: 'Egzamin PBQ', mistakes: 'Moje błędy', review: 'Powtórki' }
const MODE_TITLE_EN = { quick: 'Quick ten', custom: 'By module / lesson', exam: 'Exam simulation', pbq: 'PBQ exam', mistakes: 'My mistakes', review: 'Reviews' }

const langStore = new AsyncLocalStorage()
const lang = () => langStore.getStore() || 'pl'
const t2 = (pl, en) => (lang() === 'en' ? en : pl)
const read = (file) => JSON.parse(readFileSync(file, 'utf8'))
function loadBank() {
  const meta = read(path.join(BANK_DIR, '_modules.json'))
  const enModules = read(path.join(EN_DIR, '_modules.json'))
  const modules = [], byId = new Map(), en = new Map()
  for (const file of readdirSync(BANK_DIR).filter((f) => /^m\d\d\.json$/.test(f)).sort()) {
    const { module: id, questions } = read(path.join(BANK_DIR, file))
    for (const q of read(path.join(EN_DIR, file)).questions) en.set(q.id, q)
    for (const q of questions) {
      if (byId.has(q.id) || !en.has(q.id)) throw new Error('Invalid question ID or missing translation: ' + q.id)
      byId.set(q.id, q)
    }
    modules.push({ id, title: meta.modules[id], questions })
  }
  return { modules, byId, meta, en, enModules }
}
const poolData = loadBank()
/** The question's text in the request language (metadata, correct answer and option order are shared). */
function txt(b, qid, q) {
  const e = lang() === 'en' && b.en ? b.en.get(qid) : null
  return e || { question: q.question, options: q.options, justification: q.justification }
}
const modTitle = (b, m) => (lang() === 'en' && b.enModules && b.enModules[m.id]) || m.title
const domName = (d) => (lang() === 'en' ? d.name : d.pl)
const sessionTitle = (s) => t2(s.title, s.titleEn)
const correctSet = (q) => (Array.isArray(q.correct) ? [...q.correct].sort() : [q.correct])
const sameSet = (a, b) => a.length === b.length && a.every((x, i) => x === b[i])
const lessonOrder = (a, b) => { const [x1, y1] = a.split('.').map(Number); const [x2, y2] = b.split('.').map(Number); return x1 - x2 || y1 - y2 }

// --- the student's knowledge (state.q[qid]) ---
// { n: answers, ok: right answers, last: bool, at: ISO, box: 1–4, due: ISO, flag: bool }
function record(st, qid, right, at) {
  const e = st.q[qid] || { n: 0, ok: 0, box: 0 }
  e.n++
  if (right) e.ok++
  e.last = right
  e.at = at
  e.box = right ? Math.min(4, (e.box || 1) + 1) : 1 // new + right → box 2 (3 days), wrong → box 1 (1 day)
  e.due = new Date(Date.parse(at) + LEITNER_DAYS[e.box] * DAY_MS).toISOString()
  st.q[qid] = e
}
const isMistake = (e) => e && e.n > 0 && e.last === false
const isDue = (e, t) => e && e.n > 0 && e.due && Date.parse(e.due) <= t

// --- drawing questions ---
const shuffled = (list) => {
  const a = list.slice()
  for (let i = a.length - 1; i > 0; i--) {
    const j = randomInt(i + 1)
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}
/** Unseen questions first, then the ones answered wrong last time, then the rest (least recently seen first). */
function prefer(pool, st, count) {
  const fresh = [], weak = [], rest = []
  for (const q of shuffled(pool)) {
    const e = st.q[q.id]
    if (!e || !e.n) fresh.push(q)
    else if (!e.last) weak.push(q)
    else rest.push(q)
  }
  rest.sort((a, b) => (st.q[a.id].at || '').localeCompare(st.q[b.id].at || ''))
  return [...fresh, ...weak, ...rest].slice(0, count)
}
/** Exam simulation: EXAM_QUESTIONS split by the domain weights (largest remainder), topped up from other domains. */
function examDraw(pool, st, size) {
  const byDom = new Map(DOMAINS.map((d) => [d.id, []]))
  for (const q of pool) byDom.get(q.domain)?.push(q)
  const avail = DOMAINS.filter((d) => byDom.get(d.id).length)
  const wsum = avail.reduce((x, d) => x + d.weight, 0)
  const total = Math.min(size, pool.length)
  const want = avail.map((d) => ({ d, exact: (total * d.weight) / wsum }))
  want.forEach((w) => (w.n = Math.min(Math.floor(w.exact), byDom.get(w.d.id).length)))
  let left = total - want.reduce((x, w) => x + w.n, 0)
  for (const w of want.slice().sort((a, b) => (b.exact % 1) - (a.exact % 1))) {
    if (left <= 0) break
    if (w.n < byDom.get(w.d.id).length) { w.n++; left-- }
  }
  const picked = []
  for (const w of want) picked.push(...prefer(byDom.get(w.d.id), st, w.n))
  if (left > 0) {
    const used = new Set(picked.map((q) => q.id))
    picked.push(...prefer(pool.filter((q) => !used.has(q.id)), st, left))
  }
  return shuffled(picked)
}
function perm() {
  const p = [0, 1, 2, 3]
  for (let i = 3; i > 0; i--) {
    const j = randomInt(i + 1)
    ;[p[i], p[j]] = [p[j], p[i]]
  }
  return p // p[display] = original index
}

// --- views ---
const isRight = (q, choice) => Boolean(choice && choice.length && sameSet([...choice].sort(), correctSet(q)))
function elapsedMs(s) {
  return s.elapsed || 0
}
function itemView(s, k, b) {
  const it = s.items[k]
  if (it.pbq) return pbqItemView(it, k, Boolean(s.finishedAt))
  const q = b.byId.get(it.qid) || it.snap
  const reveal = Boolean(s.finishedAt) || (s.feedback === 'learn' && it.choice)
  const toDisp = (orig) => orig.map((o) => it.p.indexOf(o)).sort()
  const tx = txt(b, it.qid, q)
  const v = { k, qid: it.qid, module: q.module, lesson: q.lesson, domain: q.domain, question: tx.question,
    options: it.p.map((i) => tx.options[i]), multi: Array.isArray(q.correct), choice: it.choice ? toDisp(it.choice) : null, flagged: Boolean(it.flag) }
  if (reveal) {
    v.correct = toDisp(correctSet(q))
    v.ok = isRight(q, it.choice)
    v.justification = tx.justification
    v.objective = q.objective
    v.tags = q.tags || []
  }
  return v
}
function sessionView(s) {
  const b = poolData
  return { id: s.id, mode: s.mode, title: sessionTitle(s), lang: lang(), feedback: s.feedback, createdAt: s.createdAt, finishedAt: s.finishedAt || null,
    abandoned: Boolean(s.abandoned), timedOut: Boolean(s.timedOut), elapsed: Math.round(elapsedMs(s) / 1000), limit: s.limit || null, pos: s.pos || 0,
    items: s.items.map((_, k) => itemView(s, k, b)) }
}
const isAnswered = (it) => Boolean(it.choice || it.answers)
function score(s) {
  const b = poolData
  let correct = 0, answered = 0, points = 0, maxPoints = 0
  const dom = {}, mod = {}, les = {}
  for (const it of s.items) {
    const q = it.pbq ? it.snap : b.byId.get(it.qid) || it.snap
    const ok = it.pbq ? Boolean(it.result?.full) : isRight(q, it.choice)
    const worth = it.pbq ? PBQ_POINTS : 1
    const got = it.pbq ? it.result?.points || 0 : ok ? 1 : 0
    if (isAnswered(it)) answered++
    if (ok) correct++
    points += got
    maxPoints += worth
    for (const [m, key] of [[dom, q.domain], [mod, q.module], [les, q.lesson]]) {
      if (!key) continue // a PBQ has no lesson
      m[key] ||= { total: 0, correct: 0 }
      m[key].total += worth
      m[key].correct = Math.round((m[key].correct + got) * 10) / 10
    }
  }
  const total = s.items.length
  points = Math.round(points * 10) / 10
  const pct = maxPoints ? points / maxPoints : 0
  return { correct, answered, total, points, maxPoints, pbqs: s.items.filter((it) => it.pbq).length, pct, scaled: scaled(pct), pass: scaled(pct) >= PASS_SCALED, domains: dom, modules: mod, lessons: les }
}
function report(s) {
  return { ...sessionView(s), score: score(s), passScaled: PASS_SCALED, domainNames: Object.fromEntries(DOMAINS.map((d) => [d.id, domName(d)])),
    moduleNames: Object.fromEntries(poolData.modules.map((m) => [m.id, modTitle(poolData, m)])) }
}

/** The open session of this person contains PBQs: training checks and solutions wait until it ends (server/pbq.mjs). */
export function openExamPbqs() {
  const st = loadState()
  const s = st.active && loadSession(st.active)
  return Boolean(s && !s.finishedAt && s.items.some((it) => it.pbq))
}

const reply = (code, body) => ({ code, body })

/** Adds the time since the last tick (when the page was open) and ends an exam whose time is up. */
function touch(s, { resume = false } = {}) {
  if (s.finishedAt) return false
  const t = Date.now()
  if (!resume && s.lastTick && t - s.lastTick <= TICK_GAP_MS) s.elapsed = (s.elapsed || 0) + (t - s.lastTick)
  s.lastTick = t
  if (s.limit && (s.elapsed || 0) >= s.limit * 1000) {
    s.elapsed = s.limit * 1000
    finishSession(s, { timedOut: true })
  }
  return true
}
function finishSession(s, { timedOut = false, abandoned = false } = {}) {
  if (s.finishedAt) return
  s.finishedAt = new Date().toISOString()
  if (timedOut) s.timedOut = true
  if (abandoned) s.abandoned = true
  // every PBQ of the session is graded once, here; the report shows the solutions from now on
  const pbqs = s.items.filter((it) => it.pbq)
  for (const it of pbqs) { const x = pbqById.get(it.pbq); it.result = x ? examPoints(x, it.answers) : { points: 0, full: false } }
  if (pbqs.length) markSeen(pbqs.map((it) => it.pbq))
  const st = loadState()
  // exam feedback: the answers count only now (learn mode counted each answer when it was given)
  if (s.feedback === 'exam' && !abandoned) {
    const b = poolData
    for (const it of s.items) if (it.choice) record(st, it.qid, isRight(b.byId.get(it.qid) || it.snap, it.choice), it.at || s.finishedAt)
  }
  if (st.active === s.id) st.active = null
  saveState(st)
  saveSession(s)
}
/** Overview: the bank (modules, lessons, counts), my counts (mistakes, due, flagged), the open session. */
function status() {
  const b = poolData
  const st = loadState()
  const t = Date.now()
  const lessons = b.meta.lessons || {}
  const modules = b.modules.map((m) => {
    const per = {}
    for (const q of m.questions) per[q.lesson] = (per[q.lesson] || 0) + 1
    return { id: m.id, title: modTitle(b, m), count: m.questions.length,
      lessons: Object.keys(per).sort(lessonOrder).map((l) => ({ id: l, title: (lessons[l] && lessons[l].title) || '', count: per[l] })) }
  })
  let mistakes = 0, due = 0, flagged = 0, seen = 0
  for (const [qid, e] of Object.entries(st.q)) {
    if (!b.byId.has(qid)) continue
    if (e.n) seen++
    if (isMistake(e)) mistakes++
    if (isDue(e, t)) due++
    if (e.flag) flagged++
  }
  const s = st.active && loadSession(st.active)
  const active = s && !s.finishedAt ? { id: s.id, mode: s.mode, title: sessionTitle(s), total: s.items.length, answered: s.items.filter(isAnswered).length,
    elapsed: Math.round((s.elapsed || 0) / 1000), limit: s.limit || null, createdAt: s.createdAt } : null
  return reply(200, { total: b.byId.size, seen, mistakes, due, flagged, modules, active,
    exam: { questions: Math.min(EXAM_QUESTIONS, b.byId.size), pbqs: EXAM_PBQS, pbqPoints: PBQ_POINTS, pbqMinutes: (EXAM_PBQS * PBQ_SECONDS) / 60, minutes: EXAM_SECONDS / 60, pass: PASS_SCALED } })
}

function start(bd) {
  const mode = MODES.includes(bd.mode) ? bd.mode : null
  if (!mode) return reply(400, { status: 'error', message: t2('Nieznany tryb.', 'Unknown mode.') })
  const st = loadState()
  const open = st.active && loadSession(st.active)
  if (open && !open.finishedAt) {
    if (!bd.discard) return reply(409, { status: 'active', message: t2('Masz niedokończoną sesję. Wróć do niej albo ją zakończ.', 'You have an unfinished session. Go back to it or end it.'), active: open.id })
    finishSession(open, { abandoned: true })
  }
  const b = poolData
  const all = b.modules.flatMap((m) => m.questions)
  const t = Date.now()
  const st2 = loadState()
  let picked = []
  let tasks = []
  const usedPbqs = () => new Set(listSessions().flatMap((x) => x.items.map((it) => it.pbq).filter(Boolean)))
  let feedback = bd.feedback === 'exam' ? 'exam' : 'learn'
  let limit = null
  let title = MODE_TITLE[mode]
  let titleEn = MODE_TITLE_EN[mode]
  const count = (n, def) => Math.max(1, Math.min(200, Math.floor(Number(n) || def)))
  if (mode === 'quick') picked = prefer(all, st2, 10)
  else if (mode === 'custom') {
    const mods = Array.isArray(bd.modules) ? bd.modules.map(String) : []
    const les = Array.isArray(bd.lessons) ? bd.lessons.map(String) : []
    let pool = all.filter((q) => (!mods.length && !les.length) || mods.includes(q.module) || les.includes(q.lesson))
    if (bd.onlyNew) pool = pool.filter((q) => !(st2.q[q.id] && st2.q[q.id].n))
    picked = prefer(pool, st2, count(bd.count, 20))
    const parts = [...new Set([...mods.map((m) => 'M' + Number(m.slice(1))), ...les.filter((l) => !mods.includes('m' + l.split('.')[0].padStart(2, '0')))])]
    if (parts.length) { const tail = ': ' + parts.slice(0, 6).join(', ') + (parts.length > 6 ? '…' : ''); title += tail; titleEn += tail }
  } else if (mode === 'exam') {
    tasks = drawPbqs(shuffled, usedPbqs())
    picked = examDraw(all, st2, EXAM_QUESTIONS - tasks.length)
    feedback = 'exam'
    limit = Math.round((EXAM_SECONDS * (picked.length + tasks.length)) / EXAM_QUESTIONS)
  } else if (mode === 'pbq') {
    const one = typeof bd.pbq === 'string' ? pbqById.get(bd.pbq) : null
    if (bd.pbq !== undefined && !one) return reply(404, { status: 'not_found', message: t2('Nie ma takiego zadania.', 'No such task.') })
    tasks = one ? [one] : drawPbqs(shuffled, usedPbqs())
    if (one) { title += ': ' + one.titlePl; titleEn += ': ' + one.title }
    feedback = 'exam'
    limit = PBQ_SECONDS * tasks.length
  } else if (mode === 'mistakes') {
    picked = shuffled(all.filter((q) => isMistake(st2.q[q.id]))).slice(0, count(bd.count, 20))
  } else if (mode === 'review') {
    const due = all.filter((q) => isDue(st2.q[q.id], t) || (st2.q[q.id] && st2.q[q.id].flag))
    due.sort((a, b2) => (st2.q[a.id].due || '').localeCompare(st2.q[b2.id].due || ''))
    picked = due.slice(0, count(bd.count, 20))
  }
  if (!picked.length && !tasks.length) {
    const msg = { mistakes: t2('Nie masz teraz żadnych błędnych odpowiedzi do poprawienia.', 'You have no wrong answers to fix right now.'), review: t2('Na dziś nie ma pytań do powtórki.', 'No questions are due for review today.') }[mode] || t2('Brak pytań dla tego wyboru.', 'No questions match this choice.')
    return reply(400, { status: 'empty', message: msg })
  }
  const s = { id: randomBytes(6).toString('hex'), mode, title, titleEn, feedback, limit, createdAt: new Date().toISOString(), finishedAt: null,
    elapsed: 0, lastTick: Date.now(), pos: 0,
    // snap: a copy of the question, so an old session still renders if the bank changes later
    items: [...tasks.map(pbqItem), ...picked.map((q) => ({ qid: q.id, p: perm(), choice: null, flag: Boolean(st2.q[q.id] && st2.q[q.id].flag),
      snap: { module: q.module, lesson: q.lesson, domain: q.domain, objective: q.objective, question: q.question, options: q.options, correct: q.correct,
        justification: q.justification, tags: q.tags } }))] }
  saveSession(s)
  st2.active = s.id
  saveState(st2)
  return reply(200, sessionView(s))
}

/** The open session (or ?id= one of mine: a finished one comes as a report). */
function session(query) {
  const id = query.get('id')
  const s = loadSession(id || loadState().active)
  if (!s) return id ? reply(404, { status: 'not_found' }) : reply(200, { session: null })
  if (!s.finishedAt) {
    touch(s, { resume: true })
    saveSession(s)
  }
  return reply(200, { session: s.finishedAt ? report(s) : sessionView(s) })
}

function withSession(bd, fn) {
  if (typeof bd.id !== 'string') return reply(400, { status: 'error' })
  const s = loadSession(bd.id)
  if (!s) return reply(404, { status: 'not_found' })
  return fn(s, bd)
}

const answer = (data) => withSession(data, (s, bd) => {
  if (s.finishedAt) return reply(409, { status: 'finished', message: t2('Ta sesja jest już zakończona.', 'This session has already ended.') })
  touch(s)
  if (s.finishedAt) return reply(409, { status: 'finished', message: t2('Czas minął.', 'Time is up.'), session: report(s) })
  const k = Number(bd.k)
  const it = Number.isInteger(k) ? s.items[k] : null
  if (!it || it.pbq) return reply(400, { status: 'error' })
  if (s.feedback === 'learn' && it.choice) return reply(409, { status: 'locked', message: t2('Odpowiedź na to pytanie jest już zapisana.', 'Your answer to this question is already saved.') })
  const q = poolData.byId.get(it.qid) || it.snap
  const need = Array.isArray(q.correct) ? 2 : 1
  const display = Array.isArray(bd.choice) ? [...new Set(bd.choice.map(Number))] : []
  if (s.feedback === 'exam' && display.length === 0) {
    it.choice = null // exam mode: an answer may be cleared again
  } else {
    if (display.length !== need || !display.every((x) => Number.isInteger(x) && x >= 0 && x < 4)) {
      return reply(400, { status: 'error', message: need === 2 ? t2('Zaznacz dokładnie dwie odpowiedzi.', 'Select exactly two answers.') : t2('Wybierz jedną odpowiedź.', 'Select one answer.') })
    }
    it.choice = display.map((d) => it.p[d]).sort()
    it.at = new Date().toISOString()
  }
  s.pos = k
  if (s.feedback === 'learn') {
    const st = loadState()
    record(st, it.qid, isRight(q, it.choice), it.at)
    saveState(st)
  }
  saveSession(s)
  return reply(200, { item: itemView(s, k, poolData), elapsed: Math.round(s.elapsed / 1000) })
})

/** The state of one PBQ, saved while the student works (null = Reset). The reply says nothing about right or wrong. */
const pbqAnswer = (data) => withSession(data, (s, bd) => {
  if (s.finishedAt) return reply(409, { status: 'finished', message: t2('Ta sesja jest już zakończona.', 'This session has already ended.') })
  const it = Number.isInteger(bd.k) ? s.items[bd.k] : null
  if (!it?.pbq || (bd.answers !== null && (typeof bd.answers !== 'object' || Array.isArray(bd.answers)))) return reply(400, { status: 'error' })
  touch(s)
  if (s.finishedAt) return reply(409, { status: 'finished', message: t2('Czas minął.', 'Time is up.') })
  it.answers = bd.answers && Object.keys(bd.answers).length ? bd.answers : null
  it.at = new Date().toISOString()
  s.pos = bd.k
  saveSession(s)
  return reply(200, { status: 'ok', elapsed: Math.round(s.elapsed / 1000) })
})

const flag = (data) => withSession(data, (s, bd) => {
  const k = Number(bd.k)
  const it = Number.isInteger(k) ? s.items[k] : null
  if (!it) return reply(400, { status: 'error' })
  it.flag = Boolean(bd.flagged)
  if (!s.finishedAt) s.pos = k
  saveSession(s)
  if (it.pbq) return reply(200, { k, flagged: it.flag }) // repetitions are for normal questions only
  const st = loadState()
  const e = st.q[it.qid] || { n: 0, ok: 0, box: 0 }
  e.flag = it.flag
  st.q[it.qid] = e
  saveState(st)
  return reply(200, { k, flagged: it.flag })
})

/** The page is open (every 15 s): counts the time, moves the cursor, ends an exam whose time is up. */
const tick = (data) => withSession(data, (s, bd) => {
  if (!s.finishedAt) {
    touch(s)
    if (Number.isInteger(bd.pos) && bd.pos >= 0 && bd.pos < s.items.length) s.pos = bd.pos
    saveSession(s)
  }
  return reply(200, { elapsed: Math.round((s.elapsed || 0) / 1000), finished: Boolean(s.finishedAt), timedOut: Boolean(s.timedOut) })
})

const finish = (data) => withSession(data, (s) => {
  if (!s.finishedAt) {
    touch(s)
    finishSession(s)
  }
  return reply(200, { session: report(s) })
})

/** Abandon the open session (it is kept, marked abandoned, not counted in the history). */
const discard = (data) => withSession(data, (s) => {
  if (!s.finishedAt) finishSession(s, { abandoned: true })
  return reply(200, { status: 'ok' })
})

/** My statistics: history, progress, strengths/weaknesses, readiness, coverage. */
function stats() {
  const b = poolData
  const st = loadState()
  const sessions = listSessions().filter((s) => s.finishedAt && !s.abandoned)
  const history = sessions.map((s) => {
    const x = score(s)
    return { id: s.id, mode: s.mode, title: sessionTitle(s), feedback: s.feedback, createdAt: s.createdAt, finishedAt: s.finishedAt,
      elapsed: Math.round((s.elapsed || 0) / 1000), correct: x.pbqs ? x.points : x.correct, total: x.maxPoints, pct: x.pct, scaled: s.mode === 'exam' ? x.scaled : null }
  }).reverse()
  return reply(200, { history, ...knowledgeStats(b, st), domains: DOMAINS, passScaled: PASS_SCALED })
}

const routes = { status, start, session, answer, 'pbq-answer': pbqAnswer, flag, tick, finish, discard, stats }
export function practice(action, query, body) {
  return langStore.run(query.get('lang') === 'en' ? 'en' : 'pl', () => routes[action](body ?? query))
}

/** Accuracy per domain / module / lesson / tag from the last answer of every question,
 *  coverage of the pool and the estimated exam readiness. */
function knowledgeStats(b, st) {
  const group = () => ({ seen: 0, right: 0, answers: 0, ok: 0, total: 0 })
  const dom = {}, mod = {}, les = {}, tag = {}
  for (const m of b.modules) for (const q of m.questions) {
    for (const [g, key] of [[dom, q.domain], [mod, q.module], [les, q.lesson]]) (g[key] ||= group()).total += 1
    for (const t of q.tags || []) (tag[t] ||= group()).total += 1
  }
  let seen = 0
  for (const [qid, e] of Object.entries(st.q)) {
    const q = b.byId.get(qid)
    if (!q || !e.n) continue
    seen++
    const gs = [dom[q.domain], mod[q.module], les[q.lesson], ...(q.tags || []).map((t) => tag[t])]
    for (const g of gs) {
      if (!g) continue
      g.seen++; g.answers += e.n; g.ok += e.ok
      if (e.last) g.right++
    }
  }
  const finish = (g) => Object.fromEntries(Object.entries(g).map(([k, v]) => [k, { ...v, accuracy: v.seen ? v.right / v.seen : null }]))
  // readiness: per domain the share of questions known now, smoothed towards 50 % while little is seen (Beta(1,1) prior),
  // times how much of the domain has been seen; weighted by the exam weights; shown on the 100–900 scale
  let est = 0
  for (const d of DOMAINS) {
    const g = dom[d.id]
    if (!g || !g.total) continue
    const acc = (g.right + 1) / (g.seen + 2)
    const cover = g.seen / g.total
    est += d.weight * acc * (0.4 + 0.6 * cover)
  }
  const wsum = DOMAINS.filter((d) => dom[d.id] && dom[d.id].total).reduce((x, d) => x + d.weight, 0) || 1
  const pct = est / wsum
  const tags = Object.entries(finish(tag)).filter(([, v]) => v.seen >= 2).map(([k, v]) => ({ tag: k, ...v }))
  return {
    total: Object.values(mod).reduce((x, g) => x + g.total, 0),
    seen,
    perDomain: finish(dom), perModule: finish(mod), perLesson: finish(les),
    weakTags: tags.slice().sort((a, c) => a.accuracy - c.accuracy || c.seen - a.seen).filter((t) => t.accuracy < 1).slice(0, 12),
    strongTags: tags.slice().sort((a, c) => c.accuracy - a.accuracy || c.seen - a.seen).filter((t) => t.accuracy >= 0.75).slice(0, 12),
    readiness: { pct, scaled: scaled(pct), pass: PASS_SCALED, enough: seen >= 30 },
    lessonNames: Object.fromEntries(Object.entries(b.meta.lessons || {}).map(([k, v]) => [k, v.title])),
    moduleNames: Object.fromEntries(b.modules.map((m) => [m.id, modTitle(b, m)])),
  }
}
