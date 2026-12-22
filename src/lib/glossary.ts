// "Skróty" (/skroty) and "Fiszki" (/fiszki): the abbreviations and terms of the course (server/glossary.mjs) and the
// flashcard progress. Scheduling runs here, in the browser (an Anki-like SM-2), the server only keeps the progress blob
// in the local SQLite profile. localStorage is the fallback when the server is unreachable.

/** There is one local profile, so the localStorage copy has one fixed key. */
export const PROFILE = 'local'

export const GLOSSARY_PATH = '/skroty'
export const FLASHCARDS_PATH = '/fiszki'

export type Entry = {
  id: string
  abbr: string
  full: string
  pl: string
  desc: string
  example: string
  exam: string
  cat: string
  official: boolean
  /** one of the ~140 basic entries: the default flashcard deck "Podstawy" (Artur 22.12.2026) */
  core?: boolean
  related: string[]
  kind: 'abbr' | 'term'
}
export type Glossary = { categories: Record<string, string>; entries: Entry[] }

let glossaryCache: Promise<Glossary | null> | null = null
export function loadGlossary(): Promise<Glossary | null> {
  glossaryCache ??= fetch('/api/glossary', { credentials: 'same-origin' })
    .then(async (r) => {
      if (!r.ok) throw new Error(String(r.status))
      return (await r.json()) as Glossary
    })
    .catch(() => {
      glossaryCache = null
      return null
    })
  return glossaryCache
}

/** Lowercase, no Polish diacritics, no punctuation: for search and for checking typed answers. */
export function fold(s: string): string {
  return s
    .toLowerCase()
    .replace(/ł/g, 'l')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9+]+/g, ' ')
    .trim()
}

const squash = (s: string) => s.replace(/ /g, '')
function rankOne(e: Entry, q: string): number {
  const a = fold(e.abbr), f = fold(e.full), pl = fold(e.pl)
  if (a === q || squash(a) === squash(q)) return 0
  if (a.startsWith(q) || squash(a).startsWith(squash(q))) return 1
  if (f.split(' ').some((w) => w.startsWith(q)) || pl.startsWith(q)) return 2
  if (a.includes(q) || f.includes(q) || squash(f).includes(squash(q))) return 3
  if (pl.includes(q) || squash(pl).includes(squash(q))) return 4
  const body = fold(e.desc + ' ' + e.example + ' ' + e.exam)
  if (body.includes(q) || squash(body).includes(squash(q))) return 5
  return -1
}
/** Search rank (lower is better, -1 = no match): the whole phrase first, otherwise every word must match somewhere. */
export function rank(e: Entry, q: string): number {
  if (!q) return 0
  const whole = rankOne(e, q)
  if (whole >= 0) return whole
  const words = q.split(' ').filter((w) => w.length > 1)
  if (words.length < 2) return -1
  let worst = 0
  for (const w of words) {
    const r = rankOne(e, w)
    if (r < 0) return -1
    worst = Math.max(worst, r)
  }
  return 6 + worst
}

/** The entry a "related" name points to: exact spelling first, then the same category, then any. */
export function resolveRelated(g: Glossary, name: string, from?: Entry): Entry | undefined {
  const n = name.toLowerCase()
  // "AP / WAP": every name of an entry counts
  const names = (x: Entry) => [x.abbr, ...x.abbr.split(' / ')].map((y) => y.toLowerCase())
  const same = g.entries.filter((x) => names(x).includes(n) && x.id !== from?.id)
  if (same.length <= 1) return same[0]
  const exact = same.filter((x) => x.abbr === name || x.abbr.split(' / ').includes(name))
  const pool = exact.length ? exact : same
  return pool.find((x) => x.cat === from?.cat) || pool[0]
}

// ---------- progress ----------

export type Card = {
  /** new, learn (first steps), review, relearn (forgotten, back to short steps) */
  st: 'new' | 'learn' | 'review' | 'relearn'
  step: number
  due: number
  ivl: number
  ease: number
  reps: number
  lapses: number
  right: number
  wrong: number
  star?: boolean
  hide?: boolean
  last?: number
  /** time of the last change (merging between devices: the newer change wins) */
  mt?: number
}
export type Day = { n: number; ok: number; sec: number; nw: number }
export type Settings = { newPerDay: number; dir: Direction; deck: string; size: number; mt?: number }
export type Progress = {
  v: 1
  /** time of the last reset: data from before it is dropped when devices merge */
  epoch: number
  cards: Record<string, Card>
  days: Record<string, Day>
  best: Record<string, number>
  settings: Settings
  points: number
}
export type Direction = 'fwd' | 'rev' | 'mix'

export const emptyProgress = (): Progress => ({
  v: 1,
  epoch: 0,
  cards: {},
  days: {},
  best: {},
  settings: { newPerDay: 20, dir: 'fwd', deck: 'core', size: 20 },
  points: 0,
})
export const newCard = (): Card => ({ st: 'new', step: 0, due: 0, ivl: 0, ease: 2.5, reps: 0, lapses: 0, right: 0, wrong: 0 })

const LOCAL = (u: string) => `sp-fiszki-${u}`

/** Settings saved before the "Podstawy" deck existed: their deck choice is dropped, so everyone starts with the basics. */
export const CORE_SINCE = Date.UTC(2026, 11, 22, 17, 40) // wdrożenie Podstaw
const isObj = (v: unknown): v is Record<string, unknown> => v !== null && typeof v === 'object' && !Array.isArray(v)
/** Fills the gaps of a stored blob (old or damaged copies never break the page). */
function normalize(p: unknown): Progress {
  const e = emptyProgress()
  if (!isObj(p)) return e
  const q = p as Partial<Progress>
  return {
    v: 1,
    epoch: typeof q.epoch === 'number' ? q.epoch : 0,
    cards: isObj(q.cards) ? (q.cards as Progress['cards']) : {},
    days: isObj(q.days) ? (q.days as Progress['days']) : {},
    best: isObj(q.best) ? (q.best as Progress['best']) : {},
    settings: (() => {
      const st = { ...e.settings, ...(isObj(q.settings) ? (q.settings as Partial<Settings>) : {}) }
      if ((st.mt || 0) < CORE_SINCE && st.deck !== 'hard') st.deck = 'core'
      return st
    })(),
    points: typeof q.points === 'number' && Number.isFinite(q.points) ? q.points : 0,
  }
}

async function post(p: Progress): Promise<Progress | null> {
  try {
    const r = await fetch('/api/flashcards/progress', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ progress: p }),
      keepalive: true,
    })
    if (!r.ok) return null
    return normalize(((await r.json()) as { progress?: unknown }).progress)
  } catch {
    return null
  }
}

/** The progress of the user: the server copy merged with this browser's copy (the server does the merge). */
export async function loadProgress(username: string): Promise<Progress> {
  let local: Progress | null = null
  try {
    const raw = localStorage.getItem(LOCAL(username))
    if (raw) local = normalize(JSON.parse(raw))
  } catch {
    /* none */
  }
  if (local) {
    // send this browser's copy: the server merges it into its own and answers the result
    const merged = await post(local)
    if (merged) return keepLocal(username, merged)
    return local
  }
  try {
    const r = await fetch('/api/flashcards/progress', { credentials: 'same-origin' })
    if (r.ok) return keepLocal(username, normalize(((await r.json()) as { progress: unknown }).progress))
  } catch {
    /* offline */
  }
  return emptyProgress()
}
function keepLocal(username: string, p: Progress): Progress {
  try {
    localStorage.setItem(LOCAL(username), JSON.stringify(p))
  } catch {
    /* full or private mode */
  }
  return p
}

let timer: number | undefined
let pending: Progress | null = null
async function flush() {
  if (!pending) return
  const p = pending
  pending = null
  await post(p) // merged on the server, so a failed or late save never overwrites newer data
}
/** Saves now to localStorage and soon (debounced) to the server. */
export function saveProgress(username: string, p: Progress) {
  keepLocal(username, p)
  pending = p
  window.clearTimeout(timer)
  timer = window.setTimeout(() => void flush(), 1200)
}
if (typeof window !== 'undefined') {
  window.addEventListener('pagehide', () => void flush())
  document.addEventListener('visibilitychange', () => document.visibilityState === 'hidden' && void flush())
}

// ---------- scheduling (Anki SM-2, simplified) ----------

export type Rating = 1 | 2 | 3 | 4 // Again, Hard, Good, Easy
const MIN = 60_000
const DAY = 86_400_000
/** Local midnight `days` days after `now`: a review card is due for the whole of that day. */
function dayDue(now: number, days: number): number {
  const d = new Date(now)
  d.setHours(0, 0, 0, 0)
  d.setDate(d.getDate() + Math.round(days))
  return d.getTime()
}
const LEARN_STEPS = [1, 10] // minutes
const RELEARN_STEPS = [10]
const GRADUATE = 1 // days
const EASY_GRADUATE = 4
export const MASTERED_DAYS = 21
export const LEECH = 4 // lapses: the card counts as hard

/** The next state of a card after a rating (pure: the caller saves it). */
export function schedule(c: Card, r: Rating, now = Date.now()): Card {
  const n: Card = { ...c, reps: c.reps + 1, last: now, mt: now }
  if (r === 1) n.wrong++
  else n.right++
  if (c.st === 'new' || c.st === 'learn' || c.st === 'relearn') {
    const steps = c.st === 'relearn' ? RELEARN_STEPS : LEARN_STEPS
    const step = c.st === 'new' ? 0 : c.step
    if (r === 1) return { ...n, st: c.st === 'relearn' ? 'relearn' : 'learn', step: 0, due: now + steps[0] * MIN }
    if (r === 2) {
      const a = steps[step], b = steps[step + 1] ?? a * 1.5
      return { ...n, st: c.st === 'relearn' ? 'relearn' : 'learn', step, due: now + Math.round(((a + b) / 2) * MIN) }
    }
    if (r === 4) {
      const ivl = c.st === 'relearn' ? Math.max(c.ivl, 1) + 1 : EASY_GRADUATE
      return { ...n, st: 'review', step: 0, ivl, due: dayDue(now, ivl) }
    }
    if (step + 1 < steps.length) return { ...n, st: c.st === 'relearn' ? 'relearn' : 'learn', step: step + 1, due: now + steps[step + 1] * MIN }
    const ivl = c.st === 'relearn' ? Math.max(c.ivl, 1) : GRADUATE
    return { ...n, st: 'review', step: 0, ivl, due: dayDue(now, ivl) }
  }
  // review
  const late = Math.max(0, (now - c.due) / DAY)
  if (r === 1) {
    const ivl = Math.max(1, Math.round(c.ivl * 0.3))
    return { ...n, st: 'relearn', step: 0, lapses: c.lapses + 1, ease: Math.max(1.3, c.ease - 0.2), ivl, due: now + RELEARN_STEPS[0] * MIN }
  }
  let ivl: number
  let ease = c.ease
  if (r === 2) {
    ivl = Math.max(c.ivl + 1, Math.round(c.ivl * 1.2))
    ease = Math.max(1.3, ease - 0.15)
  } else if (r === 3) ivl = Math.max(c.ivl + 1, Math.round((c.ivl + late / 2) * ease))
  else {
    ivl = Math.max(c.ivl + 2, Math.round((c.ivl + late) * ease * 1.3))
    ease += 0.15
  }
  ivl = Math.min(ivl, 365)
  return { ...n, st: 'review', ivl, ease, due: dayDue(now, ivl) }
}

/** "1 min", "10 min", "3 dni": the time on each rating button. */
export function nextLabel(c: Card, r: Rating, now = Date.now()): string {
  const n = schedule(c, r, now)
  const ms = n.due - now
  if (n.st !== 'review') {
    if (ms < 60 * MIN) return `${Math.max(1, Math.round(ms / MIN))} min`
    return `${Math.round(ms / (60 * MIN))} godz.`
  }
  const d = Math.round(n.ivl)
  if (d < 31) return d === 1 ? '1 dzień' : `${d} dni`
  return `${Math.round(d / 30)} mies.`
}

/** The "Trudne" deck: starred cards. A card forgotten LEECH times gets the star by itself, and the student can remove it. */
export const isHard = (c: Card | undefined) => Boolean(c && c.star)
/** Answered at least once in any mode (quick, quiz, write and match leave the card "new" for the spaced repetition). */
export const isSeen = (c: Card | undefined) => Boolean(c && (c.st !== 'new' || c.right + c.wrong > 0))
export const isMastered = (c: Card | undefined) => Boolean(c && c.st === 'review' && c.ivl >= MASTERED_DAYS)

export const today = (t = Date.now()) => {
  const d = new Date(t)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/** Days in a row with at least one answer, ending today (or yesterday, if today is still empty). */
export function streak(p: Progress): number {
  let n = 0
  const d = new Date()
  if (!p.days[today(d.getTime())]?.n) d.setDate(d.getDate() - 1)
  while (p.days[today(d.getTime())]?.n) {
    n++
    d.setDate(d.getDate() - 1)
  }
  return n
}

/** Records one answer in today's tally. */
export function tally(p: Progress, ok: boolean, sec: number, wasNew: boolean, pts = ok ? 10 : 1): Progress {
  const k = today()
  const d = p.days[k] || { n: 0, ok: 0, sec: 0, nw: 0 }
  return {
    ...p,
    points: p.points + pts,
    days: { ...p.days, [k]: { n: d.n + 1, ok: d.ok + (ok ? 1 : 0), sec: d.sec + Math.min(sec, 120), nw: d.nw + (wasNew ? 1 : 0) } },
  }
}

// ---------- decks ----------

/** `more`: shown only after "Więcej zestawów" (the basics are enough for most students). */
export type DeckDef = { id: string; label: string; hint?: string; more?: boolean }
export function deckList(g: Glossary): DeckDef[] {
  return [
    { id: 'core', label: 'Podstawy', hint: 'najważniejsze skróty i pojęcia, od nich zacznij' },
    { id: 'hard', label: 'Trudne ★', hint: 'oznaczone gwiazdką i te, które często zapominasz' },
    ...[
    { id: 'abbr', label: 'Wszystkie skróty' },
    { id: 'term', label: 'Pojęcia techniczne' },
    { id: 'all', label: 'Skróty i pojęcia' },
    { id: 'official', label: 'Lista CompTIA', hint: 'skróty z oficjalnej listy egzaminu SY0-801' },
    ...Object.entries(g.categories).map(([id, label]) => ({ id: 'cat:' + id, label })),
    ].map((d) => ({ ...d, more: true })),
  ]
}
export function inDeck(deck: string, e: Entry, c: Card | undefined): boolean {
  if (deck === 'core') return Boolean(e.core)
  if (deck === 'abbr' || deck === 'term') return e.kind === deck
  if (deck === 'official') return e.official && e.kind === 'abbr'
  if (deck === 'hard') return isHard(c)
  if (deck.startsWith('cat:')) return e.cat === deck.slice(4)
  return true
}

/** Hides the abbreviation inside a text (for the reverse side: guess the abbreviation from the meaning). */
export function mask(text: string, e: Entry): string {
  if (!text) return text
  // the abbreviation and its English name (an expansion like "False Positive" gives FP away)
  const words = [e.full, e.abbr, ...(e.kind === 'term' ? e.abbr.split(' / ') : e.abbr.split('/'))].filter((w) => w.length >= 2)
  let t = text
  for (const w of words) t = t.replace(new RegExp(w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi'), '▢▢▢')
  return t
}

export function shuffle<T>(a: T[]): T[] {
  const b = [...a]
  for (let i = b.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[b[i], b[j]] = [b[j], b[i]]
  }
  return b
}

function lev(a: string, b: string): number {
  const m = a.length, n = b.length
  const d = Array.from({ length: n + 1 }, (_, j) => j)
  for (let i = 1; i <= m; i++) {
    let prev = d[0]
    d[0] = i
    for (let j = 1; j <= n; j++) {
      const t = d[j]
      d[j] = Math.min(d[j] + 1, d[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1))
      prev = t
    }
  }
  return d[n]
}
const SMALL = new Set(['and', 'of', 'the', 'for', 'a', 'an', 'to', 'in', 'on', 'as', 'or', 'i'])
const words = (s: string) => fold(s.replace(/\([^)]*\)/g, ' ')).split(' ').filter((w) => w && !SMALL.has(w)).join(' ')
/** A typed answer: exact for an abbreviation, a few typos allowed for an English expansion or term. */
export function typedOk(given: string, want: string, strict: boolean): 'ok' | 'typo' | 'no' {
  const g = strict ? fold(given).replace(/ /g, '') : words(given)
  const w = strict ? fold(want).replace(/ /g, '') : words(want)
  if (!g) return 'no'
  if (g === w) return 'ok'
  if (strict) return 'no'
  const allowed = Math.max(1, Math.floor(w.length / 8))
  return lev(g, w) <= allowed ? 'typo' : 'no'
}
