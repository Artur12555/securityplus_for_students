// Skróty i Fiszki. content/glossary/glossary.json holds the abbreviations and technical terms of the course (one list,
// `kind` tells them apart). The flashcard progress is one small JSON blob in the `progress` table of the local profile:
//   { v, epoch, cards: { <id>: { due, ivl, ease, reps, lapses, star, hide, mt, ... } }, days, best, settings, points }
// The browser runs the scheduling. The server never simply replaces the blob: every save is MERGED with the stored one
// (per card the newer change wins, per day the larger tally), so two tabs or browsers cannot wipe each other's work and a
// browser that failed to load the progress cannot overwrite it. A reset sets a new `epoch`: older data is then dropped.
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { loadFlashcards, saveFlashcards } from './database.mjs'

const glossary = JSON.parse(readFileSync(path.join(import.meta.dirname, '..', 'content', 'glossary', 'glossary.json'), 'utf8'))
const SAFE_KEY = /^[a-z0-9:._-]{1,80}$/i
const DATE = /^\d{4}-\d{2}-\d{2}$/
export const PROGRESS_LIMIT = 1024 * 1024

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v)
const num = (v, d = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : d)
const STATES = new Set(['new', 'learn', 'review', 'relearn'])

/** Keeps only known fields with sane types: a broken blob can never break the page. */
export function clean(p) {
  const out = { v: 1, epoch: 0, cards: {}, days: {}, best: {}, settings: {}, points: 0 }
  if (!isObj(p)) return out
  out.epoch = num(p.epoch)
  out.points = Math.max(0, Math.round(num(p.points)))
  if (isObj(p.cards))
    for (const [id, c] of Object.entries(p.cards)) {
      if (!SAFE_KEY.test(id) || !isObj(c)) continue
      out.cards[id] = {
        st: STATES.has(c.st) ? c.st : 'new',
        step: Math.max(0, Math.round(num(c.step))),
        due: num(c.due),
        ivl: Math.max(0, num(c.ivl)),
        ease: Math.min(5, Math.max(1.3, num(c.ease, 2.5))),
        reps: Math.max(0, Math.round(num(c.reps))),
        lapses: Math.max(0, Math.round(num(c.lapses))),
        right: Math.max(0, Math.round(num(c.right))),
        wrong: Math.max(0, Math.round(num(c.wrong))),
        star: c.star === true,
        hide: c.hide === true,
        last: num(c.last),
        mt: num(c.mt, num(c.last)),
      }
    }
  if (isObj(p.days))
    for (const [d, t] of Object.entries(p.days)) {
      if (!DATE.test(d) || !isObj(t)) continue
      out.days[d] = { n: Math.max(0, Math.round(num(t.n))), ok: Math.max(0, Math.round(num(t.ok))), sec: Math.max(0, num(t.sec)), nw: Math.max(0, Math.round(num(t.nw))) }
    }
  if (isObj(p.best)) for (const [k, t] of Object.entries(p.best)) if (SAFE_KEY.test(k) && num(t) > 0) out.best[k] = num(t)
  if (isObj(p.settings)) {
    const s = p.settings
    if ([10, 20, 40, 80].includes(s.newPerDay)) out.settings.newPerDay = s.newPerDay
    if (['fwd', 'rev', 'mix'].includes(s.dir)) out.settings.dir = s.dir
    if (typeof s.deck === 'string' && SAFE_KEY.test(s.deck)) out.settings.deck = s.deck
    if ([10, 20, 50, 9999].includes(s.size)) out.settings.size = s.size
    out.settings.mt = num(s.mt)
  }
  return out
}

/** Merges two cleaned blobs. The newer epoch (reset) wins, then per card the newer change, per day the larger tally. */
export function merge(a, b) {
  if (a.epoch !== b.epoch) {
    const [nw, old] = a.epoch > b.epoch ? [a, b] : [b, a]
    // from the blob before the reset keep only what changed after it
    const late = { ...old, cards: Object.fromEntries(Object.entries(old.cards).filter(([, c]) => c.mt > nw.epoch)), days: {}, best: {}, points: 0 }
    return merge(nw, { ...late, epoch: nw.epoch })
  }
  const cards = { ...a.cards }
  for (const [id, c] of Object.entries(b.cards)) if (!cards[id] || c.mt > cards[id].mt) cards[id] = c
  const days = { ...a.days }
  for (const [d, t] of Object.entries(b.days)) if (!days[d] || t.n > days[d].n) days[d] = t
  const best = { ...a.best }
  for (const [k, t] of Object.entries(b.best)) if (!best[k] || t < best[k]) best[k] = t
  const settings = num(b.settings.mt) > num(a.settings.mt) ? b.settings : a.settings
  return { v: 1, epoch: a.epoch, cards, days, best, settings, points: Math.max(a.points, b.points) }
}

function stored() {
  try {
    const value = loadFlashcards()
    return value ? clean(value) : null
  } catch {
    return null
  }
}

export function flashcards(action, body) {
  if (action === 'glossary') return { code: 200, body: glossary }
  if (action === 'load') return { code: 200, body: { progress: stored() } }
  if (!isObj(body.progress)) return { code: 400, body: { status: 'invalid' } }
  const incoming = clean(body.progress)
  const old = stored()
  const merged = old ? merge(old, incoming) : incoming
  saveFlashcards(merged)
  return { code: 200, body: { status: 'ok', progress: merged } }
}
