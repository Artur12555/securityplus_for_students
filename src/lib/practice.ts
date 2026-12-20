// "Ćwiczenia": the student's own exam practice. Server routes under /api/practice/ (server/practice.mjs).
import { getLang, withLang, type Lang } from '@/lib/lang'
import type { Answers, Check, ExamScenario, Text } from '@/lib/pbq'

export { PRACTICE_PATH } from '@/lib/nav'

export type Mode = 'quick' | 'custom' | 'exam' | 'pbq' | 'mistakes' | 'review'
export type FeedbackMode = 'learn' | 'exam'
export type Item = {
  k: number
  qid: string
  module: string
  lesson: string
  domain: number
  question: string
  options: string[]
  multi: boolean
  choice: number[] | null
  flagged: boolean
  correct?: number[]
  ok?: boolean
  justification?: string
  objective?: string
  tags?: string[]
  /** a performance-based question (then options is empty); points, checks and solution only after the end */
  pbq?: { id: string; scenario: ExamScenario | null; answers: Answers; points?: number; max?: number; checks?: Check[]; solution?: Answers; explain?: Text }
}
export type Session = {
  id: string
  mode: Mode
  title: string
  feedback: FeedbackMode
  createdAt: string
  finishedAt: string | null
  abandoned: boolean
  timedOut: boolean
  elapsed: number
  limit: number | null
  pos: number
  items: Item[]
}
export type Tally = { total: number; correct: number }
export type Report = Session & {
  score: { correct: number; answered: number; total: number; points: number; maxPoints: number; pbqs: number; pct: number; scaled: number; pass: boolean; domains: Record<string, Tally>; modules: Record<string, Tally>; lessons: Record<string, Tally> }
  passScaled: number
  domainNames: Record<string, string>
  moduleNames: Record<string, string>
}
export type LessonInfo = { id: string; title: string; count: number }
export type ModuleInfo = { id: string; title: string; count: number; lessons: LessonInfo[] }
export type Status = {
  total: number
  seen: number
  mistakes: number
  due: number
  flagged: number
  modules: ModuleInfo[]
  active: { id: string; mode: Mode; title: string; total: number; answered: number; elapsed: number; limit: number | null; createdAt: string } | null
  exam: { questions: number; pbqs: number; pbqPoints: number; pbqMinutes: number; minutes: number; pass: number }
}
export type Group = { seen: number; right: number; answers: number; ok: number; total: number; accuracy: number | null }
export type TagStat = Group & { tag: string }
export type Domain = { id: number; name: string; pl: string; weight: number }
export type Knowledge = {
  total: number
  seen: number
  perDomain: Record<string, Group>
  perModule: Record<string, Group>
  perLesson: Record<string, Group>
  weakTags: TagStat[]
  strongTags: TagStat[]
  readiness: { pct: number; scaled: number; pass: number; enough: boolean }
  lessonNames: Record<string, string>
  moduleNames: Record<string, string>
  domains: Domain[]
}
export type HistoryRow = { id: string; mode: Mode; title: string; feedback: FeedbackMode; createdAt: string; finishedAt: string; elapsed: number; correct: number; total: number; pct: number; scaled: number | null }
export type Stats = Knowledge & { history: HistoryRow[]; passScaled: number }
async function get<T>(path: string): Promise<{ ok: boolean; status: number; data: (T & { message?: string; status?: string }) | null }> {
  try {
    const r = await fetch(withLang(path))
    return { ok: r.ok, status: r.status, data: (await r.json().catch(() => null)) as T & { message?: string } }
  } catch {
    return { ok: false, status: 0, data: null }
  }
}
export type PostResult<T> = { ok: boolean; status: number; data: T & { message?: string; status?: string } }
async function post<T>(path: string, body: unknown): Promise<PostResult<T>> {
  try {
    const payload = JSON.stringify(body)
    const r = await fetch(withLang(path), { method: 'POST', keepalive: new Blob([payload]).size < 60000, headers: { 'Content-Type': 'application/json' }, body: payload })
    return { ok: r.ok, status: r.status, data: (await r.json().catch(() => ({}))) as T & { message?: string } }
  } catch {
    return { ok: false, status: 0, data: { message: getLang() === 'en' ? 'No connection to the server.' : 'Brak połączenia z serwerem.' } as T & { message?: string } }
  }
}

export const status = () => get<Status>('/api/practice/status')
export const session = (id?: string) => get<{ session: Session | Report | null }>('/api/practice/session' + (id ? '?id=' + encodeURIComponent(id) : ''))
export const stats = () => get<Stats>('/api/practice/stats')
export type StartOptions = { mode: Mode; feedback?: FeedbackMode; modules?: string[]; lessons?: string[]; count?: number; onlyNew?: boolean; pbq?: string; discard?: boolean }
export const start = (o: StartOptions) => post<Session & { active?: string }>('/api/practice/start', o)
export const answer = (id: string, k: number, choice: number[]) => post<{ item: Item; elapsed: number; session?: Report }>('/api/practice/answer', { id, k, choice })
export const pbqAnswer = (id: string, k: number, answers: Answers | null) => post<{ elapsed: number }>('/api/practice/pbq-answer', { id, k, answers })
export const flag = (id: string, k: number, flagged: boolean) => post<{ k: number; flagged: boolean }>('/api/practice/flag', { id, k, flagged })
export const tick = (id: string, pos: number) => post<{ elapsed: number; finished: boolean; timedOut: boolean }>('/api/practice/tick', { id, pos })
export const finish = (id: string) => post<{ session: Report }>('/api/practice/finish', { id })
export const discard = (id: string) => post<{ status: string }>('/api/practice/discard', { id })

export const LETTERS = ['A', 'B', 'C', 'D']
/** Points may have one decimal (partial credit of a PBQ). */
export const pts = (x: number, lang: Lang = getLang()) => (lang === 'en' ? String(x) : String(x).replace('.', ','))
export const pct = (x: number | null | undefined) => (x == null ? '–' : `${Math.round(x * 100)}%`)
export const hms = (s: number) => {
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const sec = s % 60
  return h ? `${h}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}` : `${m}:${String(sec).padStart(2, '0')}`
}
export const modLabel = (m: string, lang: Lang = getLang()) => (lang === 'en' ? 'Module ' : 'Moduł ') + Number(m.slice(1))
export const MODE_LABEL: Record<Mode, string> = { quick: 'Szybka dziesiątka', custom: 'Wg modułu / lekcji', exam: 'Symulacja egzaminu', pbq: 'Egzamin PBQ', mistakes: 'Moje błędy', review: 'Powtórki' }
export const MODE_LABEL_EN: Record<Mode, string> = { quick: 'Quick ten', custom: 'By module / lesson', exam: 'Exam simulation', pbq: 'PBQ exam', mistakes: 'My mistakes', review: 'Reviews' }
/** Dates in the UI language. */
export const dateTime = (iso: string, lang: Lang = getLang()) => new Date(iso).toLocaleString(lang === 'en' ? 'en-US' : 'pl-PL', { dateStyle: 'short', timeStyle: 'short' })
export const date = (iso: string, lang: Lang = getLang()) => new Date(iso).toLocaleDateString(lang === 'en' ? 'en-US' : 'pl-PL')

/** Colour band of a score: at least 80% green, at least 70% yellow, below that red. */
export type Band = 'green' | 'yellow' | 'red'
// tiny epsilon: an average such as (0.8 + 0.6) / 2 must not fall below 0.7 by floating point
export const band = (x: number): Band => (x >= 0.8 - 1e-9 ? 'green' : x >= 0.7 - 1e-9 ? 'yellow' : 'red')
/** A score for the coloured badges: rounded DOWN to 0.1 so the number never shows a higher band than the colour (79.96% = "79,9%"). */
export const pctBand = (x: number | null | undefined, lang: Lang = getLang()) => {
  if (x == null) return '–'
  const v = Math.floor(x * 1000 + 1e-6) / 10
  return Number.isInteger(v) ? `${v}%` : `${lang === 'en' ? v.toFixed(1) : v.toFixed(1).replace('.', ',')}%`
}
export const BAND_CLASS: Record<Band, string> = {
  green: 'border-emerald-500/40 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
  yellow: 'border-amber-500/40 bg-amber-500/15 text-amber-700 dark:text-amber-300',
  red: 'border-red-500/40 bg-red-500/15 text-red-700 dark:text-red-300',
}
export const RECENT_DAYS = 7
/** Average session score (each finished session counts once) of the last RECENT_DAYS days; null = no session then. */
export function recentAverage(rows: HistoryRow[], now = Date.now()): { avg: number | null; count: number } {
  const from = now - RECENT_DAYS * 86400000
  const recent = rows.filter((r) => r.total > 0 && Date.parse(r.finishedAt) >= from)
  return { avg: recent.length ? recent.reduce((x, r) => x + r.pct, 0) / recent.length : null, count: recent.length }
}
