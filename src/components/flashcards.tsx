import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowLeft, BookA, Brain, Check, ChartColumn, EyeOff, Flame, Keyboard, Layers, ListChecks, Loader2, PencilLine,
  Puzzle, RotateCcw, Shuffle, Sparkles, Star, Timer, Trophy, Undo2, X,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils'
import { go } from '@/lib/nav'
import { CAT_STYLE, CatBadge, EntryBody, EntryDialog } from '@/components/glossary'
import {
  GLOSSARY_PATH, LEECH, MASTERED_DAYS, PROFILE, deckList, emptyProgress, inDeck, isHard, isMastered, isSeen, loadGlossary, loadProgress,
  mask, newCard, nextLabel, resolveRelated, saveProgress, schedule, shuffle, streak, tally, today, typedOk,
  type Card, type Direction, type Entry, type Glossary, type Progress, type Rating,
} from '@/lib/glossary'

type Mode = 'srs' | 'quick' | 'quiz' | 'write' | 'match'
type Result = { mode: Mode; total: number; ok: number; points: number; wrong: Entry[]; time?: number; record?: boolean; note?: string }
type Ctx = {
  g: Glossary
  prog: Progress
  update: (f: (p: Progress) => Progress) => void
  entries: Entry[]
  dir: Direction
  size: number
  deck: string
  onExit: () => void
  onDone: (r: Result) => void
  onOpen: (e: Entry) => void
}

const MODES: { id: Mode; icon: typeof Brain; title: string; text: string; tag: string }[] = [
  { id: 'srs', icon: Brain, title: 'Nauka z powtórkami', tag: 'jak Anki', text: 'Karta wraca wtedy, kiedy zaczynasz ją zapominać. Oceniasz, jak Ci poszło, a program sam ustala termin powtórki.' },
  { id: 'quick', icon: Layers, title: 'Szybkie fiszki', tag: 'jak Quizlet', text: 'Odwracasz kartę i mówisz: umiem albo jeszcze nie. Na końcu powtarzasz tylko te, których nie umiesz.' },
  { id: 'quiz', icon: ListChecks, title: 'Quiz ABCD', tag: 'z wynikiem', text: 'Cztery odpowiedzi, jedna dobra. Seria dobrych odpowiedzi daje więcej punktów.' },
  { id: 'write', icon: PencilLine, title: 'Pisanie', tag: 'najtrudniejsze', text: 'Widzisz znaczenie i wpisujesz skrót albo angielską nazwę. Drobna literówka przechodzi.' },
  { id: 'match', icon: Puzzle, title: 'Dopasuj na czas', tag: 'gra', text: 'Połącz 6 skrótów z ich znaczeniem jak najszybciej. Pomyłka to 1 sekunda kary.' },
]

const DIRS: { id: Direction; label: string }[] = [
  { id: 'fwd', label: 'Skrót → znaczenie' },
  { id: 'rev', label: 'Znaczenie → skrót' },
  { id: 'mix', label: 'Na zmianę' },
]

const pickDir = (d: Direction): 'fwd' | 'rev' => (d === 'mix' ? (Math.random() < 0.5 ? 'fwd' : 'rev') : d)

// ---------- small pieces ----------

/** Falling confetti for a good result (pure CSS, removed after the animation). */
function Confetti() {
  const pieces = useMemo(
    () =>
      Array.from({ length: 70 }, (_, i) => ({
        left: Math.random() * 100,
        delay: Math.random() * 0.6,
        dur: 1.8 + Math.random() * 1.6,
        rot: Math.random() * 360,
        color: ['#8b5cf6', '#f59e0b', '#10b981', '#0ea5e9', '#f43f5e', '#eab308'][i % 6],
        w: 6 + Math.random() * 6,
      })),
    [],
  )
  return (
    <div className="pointer-events-none fixed inset-0 z-50 overflow-hidden" aria-hidden="true">
      {pieces.map((p, i) => (
        <span
          key={i}
          className="fc-confetti"
          style={{ left: `${p.left}%`, animationDelay: `${p.delay}s`, animationDuration: `${p.dur}s`, background: p.color, width: p.w, height: p.w * 0.45, transform: `rotate(${p.rot}deg)` }}
        />
      ))}
    </div>
  )
}

function Stat({ icon: Icon, label, value, sub, tone, glow }: { icon: typeof Brain; label: string; value: string | number; sub?: string; tone: string; glow?: boolean }) {
  return (
    <div className="fc-rise flex flex-col gap-1 rounded-2xl border bg-card p-3 shadow-sm">
      <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
        <Icon className={cn('size-4', tone, glow && 'fc-flame')} />
        {label}
      </span>
      <span className="text-2xl font-bold tabular-nums">{value}</span>
      {sub && <span className="text-[11px] text-muted-foreground">{sub}</span>}
    </div>
  )
}

function Bar({ value, max, className }: { value: number; max: number; className?: string }) {
  const pct = max ? Math.round((value / max) * 100) : 0
  return (
    <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
      <div className={cn('fc-bar h-full rounded-full', className || 'bg-primary')} style={{ width: `${pct}%` }} />
    </div>
  )
}

function Top({ title, onExit, right, progress }: { title: string; onExit: () => void; right?: React.ReactNode; progress?: [number, number] }) {
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center gap-2">
        <Button variant="ghost" size="sm" onClick={onExit} data-fc-exit="">
          <ArrowLeft />
          Fiszki
        </Button>
        <span className="min-w-0 flex-1 truncate text-sm font-semibold">{title}</span>
        {right}
      </div>
      {progress && <Bar value={progress[0]} max={progress[1]} className="bg-gradient-to-r from-violet-500 to-sky-500" />}
    </div>
  )
}

/** The question side of a card. */
function Front({ g, e, side }: { g: Glossary; e: Entry; side: 'fwd' | 'rev' }) {
  if (side === 'fwd')
    return (
      <div className="flex flex-col items-center gap-3 text-center">
        <CatBadge g={g} cat={e.cat} />
        <span className={cn('font-mono font-bold tracking-tight break-words', e.kind === 'abbr' ? 'text-5xl sm:text-6xl' : 'text-3xl sm:text-4xl')}>{e.abbr}</span>
        <span className="text-xs text-muted-foreground">{e.kind === 'abbr' ? 'Co oznacza ten skrót?' : 'Co oznacza to pojęcie?'}</span>
      </div>
    )
  return (
    <div className="flex flex-col items-center gap-3 text-center">
      <CatBadge g={g} cat={e.cat} />
      <span className="text-2xl font-semibold sm:text-3xl">{e.pl}</span>
      <span className="max-w-md text-sm text-muted-foreground">{mask(e.desc, e)}</span>
      <span className="text-xs text-muted-foreground">{e.kind === 'abbr' ? 'Jaki to skrót?' : 'Jak to się nazywa po angielsku?'}</span>
    </div>
  )
}

/** The answer side. */
function Back({ g, e, onOpen }: { g: Glossary; e: Entry; onOpen?: (e: Entry) => void }) {
  return (
    <div className="flex flex-col gap-3">
      <div className="text-center">
        <div className={cn('font-mono font-bold tracking-tight', e.kind === 'abbr' ? 'text-3xl' : 'text-2xl')}>{e.abbr}</div>
        {e.kind === 'abbr' && <div className="text-base font-medium">{e.full}</div>}
        <div className="text-sm text-muted-foreground">{e.pl}</div>
      </div>
      <EntryBody g={g} e={e} onRelated={onOpen ? (a) => { const x = resolveRelated(g, a, e); if (x) onOpen(x) } : undefined} />
    </div>
  )
}

/** A card that flips in 3D. Both faces share one grid cell, so the card is as tall as the longer face. */
function FlipCard({ flipped, onFlip, front, back, star, onStar, tint, cardKey }: {
  flipped: boolean
  onFlip: () => void
  front: React.ReactNode
  back: React.ReactNode
  star?: boolean
  onStar?: () => void
  tint?: 'ok' | 'bad' | null
  cardKey: string
}) {
  const starBtn = onStar && (
    <button
      type="button"
      className="absolute top-3 right-3 z-10 rounded-full p-1.5 hover:bg-muted"
      onClick={(ev) => {
        ev.stopPropagation()
        onStar()
      }}
      title="Trudne: oznacz gwiazdką (klawisz S)"
      aria-pressed={star}
      data-fc-star=""
    >
      <Star className={cn('size-5 transition-transform', star ? 'fc-pop fill-amber-400 text-amber-500' : 'text-muted-foreground')} />
    </button>
  )
  return (
    <div key={cardKey} className={cn('fc-scene fc-in', tint === 'ok' && 'fc-leave-ok', tint === 'bad' && 'fc-leave-bad')}>
      <div
        role="button"
        tabIndex={0}
        aria-label={flipped ? 'Odpowiedź' : 'Pytanie, kliknij, żeby odwrócić'}
        className={cn('fc-card cursor-pointer select-none', flipped && 'fc-flipped')}
        onClick={onFlip}
        onKeyDown={(ev) => ev.key === 'Enter' && onFlip()}
        data-fc-card=""
        data-flipped={flipped ? '1' : '0'}
      >
        <div className="fc-face relative flex min-h-[300px] items-center justify-center rounded-3xl border bg-card p-6 shadow-lg sm:min-h-[340px] sm:p-8">
          {starBtn}
          {front}
          <span className="absolute bottom-3 left-0 w-full text-center text-[11px] text-muted-foreground">kliknij albo naciśnij spację</span>
        </div>
        <div className="fc-face fc-back relative flex min-h-[300px] flex-col justify-center rounded-3xl border bg-card p-6 shadow-lg sm:min-h-[340px] sm:p-8">
          {starBtn}
          {back}
        </div>
      </div>
    </div>
  )
}

function useKeys(map: Record<string, () => void>, active = true) {
  const ref = useRef(map)
  ref.current = map
  useEffect(() => {
    if (!active) return
    const on = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA')) return
      if (document.querySelector('[data-glossary-popup]')) return
      if (e.ctrlKey || e.metaKey || e.altKey) return
      const k = e.key === ' ' ? 'space' : e.key.toLowerCase()
      const f = ref.current[k]
      if (f) {
        e.preventDefault()
        f()
      }
    }
    window.addEventListener('keydown', on)
    return () => window.removeEventListener('keydown', on)
  }, [active])
}

const cardOf = (p: Progress, id: string): Card => p.cards[id] || newCard()
const setCard = (p: Progress, id: string, c: Card): Progress => ({ ...p, cards: { ...p.cards, [id]: { ...c, mt: Date.now() } } })
const toggleStar = (p: Progress, id: string): Progress => setCard(p, id, { ...cardOf(p, id), star: !cardOf(p, id).star })
/** Right / wrong outside the spaced repetition (quick, quiz, write): counts for the stats and the "hard" set. */
function mark(p: Progress, e: Entry, ok: boolean, sec: number, pts?: number): Progress {
  const c = cardOf(p, e.id)
  return tally(setCard(p, e.id, { ...c, right: c.right + (ok ? 1 : 0), wrong: c.wrong + (ok ? 0 : 1), last: Date.now() }), ok, sec, false, pts)
}

// ---------- mode 1: spaced repetition ----------

function Srs({ g, prog, update, entries, dir, deck, onExit, onDone, onOpen }: Ctx) {
  const [cur, setCur] = useState<{ e: Entry; side: 'fwd' | 'rev'; shownAt: number } | null>(null)
  const [flipped, setFlipped] = useState(false)
  const [leaving, setLeaving] = useState<'ok' | 'bad' | null>(null)
  type Stats = { n: number; ok: number; points: number; wrong: Entry[] }
  const [stats, setStats] = useState<Stats>({ n: 0, ok: 0, points: 0, wrong: [] })
  const [undo, setUndo] = useState<{ p: Progress; stats: Stats } | null>(null)
  const [toast, setToast] = useState('')
  const [done, setDone] = useState(false)
  const lastId = useRef('')
  const progRef = useRef(prog)
  progRef.current = prog

  const counts = useMemo(() => {
    const now = Date.now()
    const nw = Math.max(0, prog.settings.newPerDay - (prog.days[today()]?.nw || 0))
    let learn = 0, review = 0, fresh = 0
    for (const e of entries) {
      const c = prog.cards[e.id]
      if (c?.hide) continue
      if (!c || c.st === 'new') fresh++
      else if ((c.st === 'learn' || c.st === 'relearn') && c.due <= now + 20 * 60_000) learn++
      else if (c.st === 'review' && c.due <= now) review++
    }
    return { learn, review, fresh: Math.min(fresh, nw) }
  }, [prog, entries])

  const pick = useCallback(() => {
    const p = progRef.current
    const now = Date.now()
    // the "Trudne" deck is practised on demand: no daily limit, and cards come even before their due time
    const hardDeck = deck === 'hard'
    const nwLeft = hardDeck ? Infinity : Math.max(0, p.settings.newPerDay - (p.days[today()]?.nw || 0))
    const live = entries.filter((e) => !p.cards[e.id]?.hide)
    const notLast = (l: Entry[]) => (l.length > 1 ? l.filter((e) => e.id !== lastId.current) : l)
    const learnDue = notLast(live.filter((e) => { const c = p.cards[e.id]; return c && (c.st === 'learn' || c.st === 'relearn') && c.due <= now }))
      .sort((a, b) => p.cards[a.id].due - p.cards[b.id].due)
    const reviewDue = shuffle(live.filter((e) => { const c = p.cards[e.id]; return c && c.st === 'review' && c.due <= now }))
    const fresh = nwLeft > 0 ? live.filter((e) => !p.cards[e.id] || p.cards[e.id].st === 'new') : []
    const ahead = notLast(live.filter((e) => { const c = p.cards[e.id]; return c && (c.st === 'learn' || c.st === 'relearn') && c.due <= now + 20 * 60_000 }))
      .sort((a, b) => p.cards[a.id].due - p.cards[b.id].due)
    let e: Entry | undefined = learnDue[0]
    if (!e && reviewDue.length && fresh.length) e = Math.random() < 0.7 ? reviewDue[0] : fresh[0]
    else e ??= reviewDue[0] || fresh[0] || ahead[0]
    if (!e && hardDeck) e = notLast(live).sort((a, b) => (p.cards[a.id]?.due || 0) - (p.cards[b.id]?.due || 0))[0]
    if (!e) {
      setDone(true)
      setCur(null)
      return
    }
    lastId.current = e.id
    setCur({ e, side: pickDir(dir), shownAt: Date.now() })
    setFlipped(false)
    setLeaving(null)
  }, [entries, dir, deck])
  useEffect(() => pick(), [pick])
  useEffect(() => {
    if (!toast) return
    const t = window.setTimeout(() => setToast(''), 2600)
    return () => window.clearTimeout(t)
  }, [toast])

  const rate = (r: Rating) => {
    if (!cur || !flipped || leaving) return
    const before = progRef.current
    const c = cardOf(before, cur.e.id)
    const wasNew = c.st === 'new'
    let n = schedule(c, r)
    if (n.lapses >= LEECH && c.lapses < LEECH && !n.star) {
      n = { ...n, star: true }
      setToast(`${cur.e.abbr} często ucieka z pamięci, dodano do zestawu Trudne ★`)
    }
    const ok = r > 1
    update((p) => tally(setCard(p, cur.e.id, n), ok, (Date.now() - cur.shownAt) / 1000, wasNew))
    setUndo({ p: before, stats })
    setStats((s) => ({ n: s.n + 1, ok: s.ok + (ok ? 1 : 0), points: s.points + (ok ? 10 : 1), wrong: ok ? s.wrong : [...s.wrong.filter((x) => x.id !== cur.e.id), cur.e] }))
    setLeaving(ok ? 'ok' : 'bad')
    window.setTimeout(pick, 230)
  }
  const doUndo = () => {
    if (!undo) return
    update(() => undo.p)
    setStats(undo.stats)
    setUndo(null)
    setToast('Cofnięto ostatnią ocenę')
    window.setTimeout(pick, 0)
  }
  const hide = () => {
    if (!cur) return
    update((p) => setCard(p, cur.e.id, { ...cardOf(p, cur.e.id), hide: true }))
    setToast(`${cur.e.abbr}: ukryta. Przywrócisz ją w statystykach.`)
    window.setTimeout(pick, 0)
  }
  const finish = () => onDone({ mode: 'srs', total: stats.n, ok: stats.ok, points: stats.points, wrong: stats.wrong, note: done ? 'Na dziś wszystko powtórzone. Wróć jutro, karty same wrócą we właściwym czasie.' : undefined })

  useKeys({
    space: () => (flipped ? rate(3) : setFlipped(true)),
    '1': () => rate(1), '2': () => rate(2), '3': () => rate(3), '4': () => rate(4),
    s: () => cur && update((p) => toggleStar(p, cur.e.id)),
    z: doUndo,
  })

  if (done)
    return (
      <div className="flex flex-col gap-4">
        <Top title="Nauka z powtórkami" onExit={onExit} />
        <div className="fc-in flex flex-col items-center gap-3 rounded-3xl border bg-card p-10 text-center shadow-sm">
          <Sparkles className="fc-pop size-10 text-amber-500" />
          <p className="text-lg font-semibold">Na teraz to wszystko</p>
          <p className="max-w-sm text-sm text-muted-foreground">
            Nie ma kart do powtórki w tym zestawie. Nowe karty: limit {prog.settings.newPerDay} dziennie (zmienisz go na stronie fiszek). Karty wrócą same, kiedy zaczniesz je zapominać.
          </p>
          <div className="flex gap-2">
            {stats.n > 0 && <Button onClick={finish}>Zobacz wynik</Button>}
            <Button variant="outline" onClick={onExit}>Wróć</Button>
          </div>
        </div>
      </div>
    )
  if (!cur) return <Loader2 className="mx-auto mt-10 size-6 animate-spin text-muted-foreground" />
  const c = cardOf(prog, cur.e.id)
  const RB: { r: Rating; label: string; cls: string }[] = [
    { r: 1, label: 'Nie pamiętam', cls: 'border-rose-500/40 hover:bg-rose-500/10 text-rose-700 dark:text-rose-300' },
    { r: 2, label: 'Trudne', cls: 'border-orange-500/40 hover:bg-orange-500/10 text-orange-700 dark:text-orange-300' },
    { r: 3, label: 'Dobrze', cls: 'border-emerald-500/40 hover:bg-emerald-500/10 text-emerald-700 dark:text-emerald-300' },
    { r: 4, label: 'Łatwe', cls: 'border-sky-500/40 hover:bg-sky-500/10 text-sky-700 dark:text-sky-300' },
  ]
  return (
    <div className="flex flex-col gap-4" data-fc-mode="srs">
      <Top
        title="Nauka z powtórkami"
        onExit={stats.n ? finish : onExit}
        right={
          <span className="flex items-center gap-2 font-mono text-sm tabular-nums" title="nowe · w nauce · do powtórki">
            <span className="text-sky-600 dark:text-sky-400">{counts.fresh}</span>
            <span className="text-rose-600 dark:text-rose-400">{counts.learn}</span>
            <span className="text-emerald-600 dark:text-emerald-400">{counts.review}</span>
          </span>
        }
      />
      <FlipCard
        cardKey={cur.e.id + cur.shownAt}
        flipped={flipped}
        onFlip={() => setFlipped(!flipped)}
        front={<Front g={g} e={cur.e} side={cur.side} />}
        back={<Back g={g} e={cur.e} onOpen={onOpen} />}
        star={c.star}
        onStar={() => update((p) => toggleStar(p, cur.e.id))}
        tint={leaving}
      />
      {flipped ? (
        <div className="fc-rise grid grid-cols-4 gap-2" data-fc-ratings="">
          {RB.map((b) => (
            <button key={b.r} type="button" onClick={() => rate(b.r)} className={cn('flex flex-col items-center rounded-2xl border-2 bg-card px-1 py-2 text-sm font-semibold transition-transform active:scale-95', b.cls)} data-rate={b.r}>
              {b.label}
              <span className="text-[11px] font-normal opacity-80">{nextLabel(c, b.r)}</span>
              <kbd className="hidden text-[10px] font-normal opacity-60 sm:block">{b.r}</kbd>
            </button>
          ))}
        </div>
      ) : (
        <Button size="lg" className="h-12 rounded-2xl text-base" onClick={() => setFlipped(true)} data-fc-show="">
          Pokaż odpowiedź
        </Button>
      )}
      <div className="flex flex-wrap items-center justify-center gap-2 text-xs text-muted-foreground">
        <Button variant="ghost" size="sm" onClick={doUndo} disabled={!undo}>
          <Undo2 />
          Cofnij (Z)
        </Button>
        <Button variant="ghost" size="sm" onClick={hide} title="Znam to dobrze, nie pokazuj więcej">
          <EyeOff />
          Znam, ukryj
        </Button>
        <span className="hidden items-center gap-1 sm:flex">
          <Keyboard className="size-3.5" /> spacja odwraca, 1 do 4 ocena, S gwiazdka
        </span>
        <span className="tabular-nums">W tej sesji: {stats.ok} z {stats.n} dobrze</span>
      </div>
      {toast && <div className="fc-toast fixed bottom-6 left-1/2 z-40 -translate-x-1/2 rounded-full bg-foreground px-4 py-2 text-sm text-background shadow-lg">{toast}</div>}
    </div>
  )
}

// ---------- mode 2: quick cards (Quizlet "Flashcards") ----------

function Quick({ g, prog, update, entries, dir, size, onExit, onDone, onOpen }: Ctx) {
  const [order, setOrder] = useState<Entry[]>(() => shuffle(entries).slice(0, size))
  const [i, setI] = useState(0)
  const [flipped, setFlipped] = useState(false)
  const [side, setSide] = useState<'fwd' | 'rev'>(() => pickDir(dir))
  const [known, setKnown] = useState<Entry[]>([])
  const [unknown, setUnknown] = useState<Entry[]>([])
  const [leaving, setLeaving] = useState<'ok' | 'bad' | null>(null)
  const shownAt = useRef(Date.now())
  const e = order[i]
  const answer = (ok: boolean) => {
    if (!e || leaving) return
    update((p) => mark(p, e, ok, (Date.now() - shownAt.current) / 1000))
    const k = ok ? [...known, e] : known
    const u = ok ? unknown : [...unknown, e]
    setKnown(k)
    setUnknown(u)
    setLeaving(ok ? 'ok' : 'bad')
    window.setTimeout(() => {
      if (i + 1 >= order.length) {
        onDone({ mode: 'quick', total: order.length, ok: k.length, points: k.length * 10 + u.length, wrong: u })
        return
      }
      setI(i + 1)
      setFlipped(false)
      setLeaving(null)
      setSide(pickDir(dir))
      shownAt.current = Date.now()
    }, 230)
  }
  useKeys({
    space: () => setFlipped(!flipped),
    arrowright: () => answer(true),
    arrowleft: () => answer(false),
    s: () => e && update((p) => toggleStar(p, e.id)),
  })
  if (!e) return null
  return (
    <div className="flex flex-col gap-4" data-fc-mode="quick">
      <Top
        title={`Szybkie fiszki · ${i + 1} z ${order.length}`}
        onExit={onExit}
        progress={[i, order.length]}
        right={
          <Button variant="ghost" size="sm" title="Potasuj pozostałe" onClick={() => setOrder([...order.slice(0, i + 1), ...shuffle(order.slice(i + 1))])}>
            <Shuffle />
          </Button>
        }
      />
      <div className="flex items-center justify-between text-sm font-semibold tabular-nums">
        <span className="rounded-full bg-rose-500/10 px-3 py-1 text-rose-700 dark:text-rose-300">Jeszcze nie: {unknown.length}</span>
        <span className="rounded-full bg-emerald-500/10 px-3 py-1 text-emerald-700 dark:text-emerald-300">Umiem: {known.length}</span>
      </div>
      <FlipCard
        cardKey={e.id + i}
        flipped={flipped}
        onFlip={() => setFlipped(!flipped)}
        front={<Front g={g} e={e} side={side} />}
        back={<Back g={g} e={e} onOpen={onOpen} />}
        star={cardOf(prog, e.id).star}
        onStar={() => update((p) => toggleStar(p, e.id))}
        tint={leaving}
      />
      <div className="grid grid-cols-2 gap-3">
        <button type="button" onClick={() => answer(false)} className="flex items-center justify-center gap-2 rounded-2xl border-2 border-rose-500/40 bg-card py-3 font-semibold text-rose-700 transition-transform hover:bg-rose-500/10 active:scale-95 dark:text-rose-300" data-quick="no">
          <X className="size-5" /> Jeszcze nie <kbd className="hidden text-xs font-normal opacity-60 sm:inline">←</kbd>
        </button>
        <button type="button" onClick={() => answer(true)} className="flex items-center justify-center gap-2 rounded-2xl border-2 border-emerald-500/40 bg-card py-3 font-semibold text-emerald-700 transition-transform hover:bg-emerald-500/10 active:scale-95 dark:text-emerald-300" data-quick="yes">
          <Check className="size-5" /> Umiem <kbd className="hidden text-xs font-normal opacity-60 sm:inline">→</kbd>
        </button>
      </div>
    </div>
  )
}

// ---------- mode 3: multiple choice quiz ----------

function optionsFor(e: Entry, pool: Entry[], all: Entry[], side: 'fwd' | 'rev'): Entry[] {
  const label = (x: Entry) => (side === 'fwd' ? x.pl : x.abbr).toLowerCase()
  const same = (l: Entry[]) => shuffle(l.filter((x) => x.id !== e.id && x.kind === e.kind && label(x) !== label(e)))
  const picked: Entry[] = []
  for (const x of [...same(pool.filter((y) => y.cat === e.cat)), ...same(pool), ...same(all)]) {
    if (picked.length >= 3) break
    if (!picked.some((y) => label(y) === label(x))) picked.push(x)
  }
  return shuffle([e, ...picked])
}

function Quiz({ g, update, entries, dir, size, onExit, onDone, onOpen }: Ctx) {
  const [qs] = useState(() =>
    shuffle(entries).slice(0, size).map((e) => {
      const side = pickDir(dir)
      return { e, side, opts: optionsFor(e, entries, g.entries, side) }
    }),
  )
  const [i, setI] = useState(0)
  const [chosen, setChosen] = useState<number | null>(null)
  const [score, setScore] = useState({ ok: 0, points: 0, combo: 0, best: 0, wrong: [] as Entry[] })
  const shownAt = useRef(Date.now())
  const q = qs[i]
  const choose = (k: number) => {
    if (chosen !== null || !q) return
    setChosen(k)
    const ok = q.opts[k].id === q.e.id
    const combo = ok ? score.combo + 1 : 0
    const pts = ok ? 10 * Math.min(combo, 5) : 0
    update((p) => mark(p, q.e, ok, (Date.now() - shownAt.current) / 1000, pts))
    setScore((s) => ({ ok: s.ok + (ok ? 1 : 0), points: s.points + pts, combo, best: Math.max(s.best, combo), wrong: ok ? s.wrong : [...s.wrong, q.e] }))
  }
  const next = () => {
    if (chosen === null) return
    if (i + 1 >= qs.length) return onDone({ mode: 'quiz', total: qs.length, ok: score.ok, points: score.points, wrong: score.wrong, note: `Najdłuższa seria: ${score.best}` })
    setI(i + 1)
    setChosen(null)
    shownAt.current = Date.now()
  }
  useKeys({ '1': () => choose(0), '2': () => choose(1), '3': () => choose(2), '4': () => choose(3), enter: next, space: next })
  if (!q) return null
  const right = chosen !== null && q.opts[chosen].id === q.e.id
  return (
    <div className="flex flex-col gap-4" data-fc-mode="quiz">
      <Top
        title={`Quiz · pytanie ${i + 1} z ${qs.length}`}
        onExit={onExit}
        progress={[i + (chosen !== null ? 1 : 0), qs.length]}
        right={
          <span className="flex items-center gap-2 text-sm font-semibold tabular-nums">
            {score.combo >= 2 && (
              <span key={score.combo} className="fc-pop flex items-center gap-0.5 text-orange-500">
                <Flame className="size-4" />x{Math.min(score.combo, 5)}
              </span>
            )}
            <span data-quiz-points="">{score.points} pkt</span>
          </span>
        }
      />
      <div key={i} className="fc-in rounded-3xl border bg-card p-6 text-center shadow-lg sm:p-8">
        <Front g={g} e={q.e} side={q.side} />
      </div>
      <div className="grid gap-2 sm:grid-cols-2" data-quiz-options="">
        {q.opts.map((o, k) => {
          const isRight = o.id === q.e.id
          const state = chosen === null ? '' : isRight ? 'ok' : chosen === k ? 'bad' : 'dim'
          return (
            <button
              key={o.id}
              type="button"
              onClick={() => choose(k)}
              disabled={chosen !== null}
              style={{ animationDelay: `${k * 50}ms` }}
              className={cn(
                'fc-rise flex items-start gap-3 rounded-2xl border-2 bg-card p-3 text-left text-sm transition-all',
                chosen === null && 'hover:-translate-y-0.5 hover:border-foreground/30 hover:shadow-md',
                state === 'ok' && 'fc-pop border-emerald-500 bg-emerald-500/10',
                state === 'bad' && 'fc-shake border-rose-500 bg-rose-500/10',
                state === 'dim' && 'opacity-50',
              )}
              data-opt={isRight ? 'right' : 'wrong'}
            >
              <kbd className="mt-0.5 rounded border px-1.5 font-mono text-xs text-muted-foreground">{k + 1}</kbd>
              {q.side === 'fwd' ? (
                <span>
                  <span className="block font-medium">{o.pl}</span>
                  {/* the English name only after answering: its initials would give the abbreviation away */}
                  {o.kind === 'abbr' && chosen !== null && <span className="block text-xs text-muted-foreground">{o.full}</span>}
                </span>
              ) : (
                <span className="font-mono text-base font-bold">{o.abbr}</span>
              )}
            </button>
          )
        })}
      </div>
      {chosen !== null && (
        <div className={cn('fc-rise flex flex-col gap-2 rounded-2xl p-4 text-sm', right ? 'bg-emerald-500/10' : 'bg-rose-500/10')}>
          <p className="font-semibold">{right ? 'Dobrze!' : 'Niestety nie.'} {q.e.abbr}{q.e.kind === 'abbr' ? ` = ${q.e.full}` : ''}</p>
          <p className="text-muted-foreground">{q.e.desc}</p>
          <div className="flex gap-2">
            <Button onClick={next} data-quiz-next="">{i + 1 >= qs.length ? 'Wynik' : 'Dalej'} <kbd className="text-xs opacity-60">Enter</kbd></Button>
            <Button variant="ghost" onClick={() => onOpen(q.e)}>Więcej</Button>
          </div>
        </div>
      )}
    </div>
  )
}

// ---------- mode 4: typing ----------

function Write({ g, update, entries, dir, size, onExit, onDone, onOpen }: Ctx) {
  const [qs] = useState(() => shuffle(entries).slice(0, size).map((e) => ({ e, side: pickDir(dir) })))
  const [i, setI] = useState(0)
  const [val, setVal] = useState('')
  const [res, setRes] = useState<'ok' | 'typo' | 'no' | null>(null)
  const [hint, setHint] = useState(0)
  const [score, setScore] = useState({ ok: 0, points: 0, wrong: [] as Entry[] })
  const input = useRef<HTMLInputElement>(null)
  const shownAt = useRef(Date.now())
  const q = qs[i]
  // fwd: the abbreviation is shown, type the English expansion (or for a term: the Polish meaning is not typed, the term is)
  const want = q ? (q.side === 'fwd' && q.e.kind === 'abbr' ? q.e.full : q.e.abbr) : ''
  const strict = q ? q.e.kind === 'abbr' && !(q.side === 'fwd') : false
  useEffect(() => input.current?.focus(), [i])
  const check = (given = val) => {
    if (!q || res) return
    const r = typedOk(given, want, strict)
    setRes(r)
    const ok = r !== 'no'
    const pts = ok ? Math.max(4, 15 - hint * 5) : 0
    update((p) => mark(p, q.e, ok, (Date.now() - shownAt.current) / 1000, pts))
    setScore((s) => ({ ok: s.ok + (ok ? 1 : 0), points: s.points + pts, wrong: ok ? s.wrong : [...s.wrong, q.e] }))
  }
  const override = () => {
    // Quizlet's "I was right": a correct answer written differently
    setRes('ok')
    update((p) => {
      const c = cardOf(p, q.e.id)
      const d = p.days[today()]
      return { ...setCard(p, q.e.id, { ...c, wrong: Math.max(0, c.wrong - 1), right: c.right + 1 }), points: p.points + 10, days: d ? { ...p.days, [today()]: { ...d, ok: d.ok + 1 } } : p.days }
    })
    setScore((s) => ({ ok: s.ok + 1, points: s.points + 10, wrong: s.wrong.filter((x) => x.id !== q.e.id) }))
  }
  const next = () => {
    if (!res) return
    if (i + 1 >= qs.length) return onDone({ mode: 'write', total: qs.length, ok: score.ok, points: score.points, wrong: score.wrong })
    setI(i + 1)
    setVal('')
    setRes(null)
    setHint(0)
    shownAt.current = Date.now()
  }
  if (!q) return null
  const prompt =
    q.side === 'fwd' && q.e.kind === 'abbr' ? (
      <div className="flex flex-col items-center gap-2">
        <CatBadge g={g} cat={q.e.cat} />
        <span className="font-mono text-5xl font-bold">{q.e.abbr}</span>
        <span className="text-xs text-muted-foreground">Wpisz pełną nazwę po angielsku</span>
      </div>
    ) : (
      <div className="flex flex-col items-center gap-2">
        <CatBadge g={g} cat={q.e.cat} />
        <span className="text-2xl font-semibold">{q.e.pl}</span>
        <span className="max-w-md text-sm text-muted-foreground">{mask(q.e.desc, q.e)}</span>
        <span className="text-xs text-muted-foreground">{q.e.kind === 'abbr' ? 'Wpisz skrót' : 'Wpisz nazwę po angielsku'}</span>
      </div>
    )
  return (
    <div className="flex flex-col gap-4" data-fc-mode="write">
      <Top title={`Pisanie · ${i + 1} z ${qs.length}`} onExit={onExit} progress={[i + (res ? 1 : 0), qs.length]} right={<span className="text-sm font-semibold tabular-nums">{score.points} pkt</span>} />
      <div key={i} className="fc-in rounded-3xl border bg-card p-6 text-center shadow-lg sm:p-8">{prompt}</div>
      <form
        className="flex gap-2"
        onSubmit={(ev) => {
          ev.preventDefault()
          if (res) next()
          else check()
        }}
      >
        <Input
          ref={input}
          value={val}
          onChange={(ev) => setVal(ev.target.value)}
          readOnly={Boolean(res)}
          placeholder="Twoja odpowiedź"
          className={cn('h-12 rounded-2xl text-lg', res === 'no' && 'fc-shake border-rose-500', res && res !== 'no' && 'border-emerald-500')}
          autoComplete="off"
          autoCapitalize="off"
          spellCheck={false}
          data-write-input=""
        />
        <Button type="submit" size="lg" className="h-12 rounded-2xl" data-write-submit="">
          {res ? 'Dalej' : 'Sprawdź'}
        </Button>
      </form>
      {!res && hint > 0 && (
        <p className="fc-rise text-center font-mono text-sm text-muted-foreground" data-write-hint="">
          Podpowiedź: <span className="font-semibold text-foreground">{want.slice(0, hint * 2)}</span>…
        </p>
      )}
      {!res && (
        <div className="flex justify-center gap-2">
          <Button variant="ghost" size="sm" onClick={() => setHint(Math.min(hint + 1, Math.ceil(want.length / 2)))}>
            Podpowiedź (mniej punktów)
          </Button>
          <Button variant="ghost" size="sm" onClick={() => { setVal(''); check('') }}>
            Nie wiem
          </Button>
        </div>
      )}
      {res && (
        <div className={cn('fc-rise flex flex-col gap-2 rounded-2xl p-4 text-sm', res === 'no' ? 'bg-rose-500/10' : 'bg-emerald-500/10')} data-write-result={res}>
          <p className="font-semibold">
            {res === 'ok' ? 'Dobrze!' : res === 'typo' ? 'Dobrze, z małą literówką.' : 'Poprawna odpowiedź:'} <span className="font-mono">{want}</span>
          </p>
          {q.e.kind === 'abbr' && q.side !== 'fwd' && <p className="text-muted-foreground">{q.e.abbr} = {q.e.full}</p>}
          <p className="text-muted-foreground">{q.e.desc}</p>
          <div className="flex flex-wrap gap-2">
            {res === 'no' && val.trim() && (
              <Button variant="outline" size="sm" onClick={override} data-write-override="">
                Miałem rację
              </Button>
            )}
            <Button variant="ghost" size="sm" onClick={() => onOpen(q.e)}>Więcej</Button>
          </div>
        </div>
      )}
    </div>
  )
}

// ---------- mode 5: match game ----------

type Tile = { key: string; id: string; text: string; side: 'a' | 'b' }
function Match({ g, prog, update, entries, deck, onExit, onDone }: Ctx) {
  const [round, setRound] = useState(0)
  const pairs = useMemo(() => {
    const seen = new Set<string>()
    const out: Entry[] = []
    for (const e of shuffle(entries.filter((x) => x.kind === 'abbr').length >= 6 ? entries.filter((x) => x.kind === 'abbr') : entries)) {
      if (seen.has(e.pl.toLowerCase()) || seen.has(e.abbr.toLowerCase())) continue
      seen.add(e.pl.toLowerCase())
      seen.add(e.abbr.toLowerCase())
      out.push(e)
      if (out.length === 6) break
    }
    return out
    // a new set of pairs for each round
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [entries, round])
  const tiles = useMemo<Tile[]>(
    () => shuffle(pairs.flatMap((e) => [{ key: e.id + 'a', id: e.id, text: e.abbr, side: 'a' as const }, { key: e.id + 'b', id: e.id, text: e.pl, side: 'b' as const }])),
    [pairs],
  )
  const [sel, setSel] = useState<Tile | null>(null)
  const [gone, setGone] = useState<Set<string>>(new Set())
  const [bad, setBad] = useState<string[]>([])
  const [good, setGood] = useState<string[]>([])
  const [start, setStart] = useState(() => Date.now())
  const [penalty, setPenalty] = useState(0)
  const [now, setNow] = useState(Date.now())
  const [misses, setMisses] = useState<Entry[]>([])
  const [touched, setTouched] = useState(false)
  const doneRef = useRef(false)
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 100)
    return () => window.clearInterval(t)
  }, [])
  const elapsed = (now - start) / 1000 + penalty
  const click = (t: Tile) => {
    if (gone.has(t.key) || bad.length) return
    setTouched(true)
    if (!sel) return setSel(t)
    if (sel.key === t.key) return setSel(null)
    if (sel.id === t.id && sel.side !== t.side) {
      setGood([sel.key, t.key])
      const ng = new Set(gone)
      ng.add(sel.key)
      ng.add(t.key)
      setSel(null)
      window.setTimeout(() => {
        setGone(ng)
        setGood([])
        if (ng.size === tiles.length && !doneRef.current) {
          doneRef.current = true
          const time = Math.round(((Date.now() - start) / 1000 + penalty) * 10) / 10
          const prev = prog.best[deck]
          const record = !prev || time < prev
          const points = Math.max(10, Math.round(300 / time) * 10)
          update((p) => {
            let q = p
            pairs.forEach((e, k) => (q = mark(q, e, !misses.some((m) => m.id === e.id), time / pairs.length, k === 0 ? points : 0)))
            return record ? { ...q, best: { ...q.best, [deck]: time } } : q
          })
          onDone({ mode: 'match', total: pairs.length, ok: pairs.length - misses.length, points, wrong: misses, time, record, note: prev ? `Twój rekord w tym zestawie: ${Math.min(prev, time)} s` : undefined })
        }
      }, 280)
    } else {
      setBad([sel.key, t.key])
      setPenalty((x) => x + 1)
      const missed = [sel, t].map((x) => pairs.find((e) => e.id === x.id)!).filter((e) => !misses.some((m) => m.id === e.id))
      setMisses([...misses, ...missed])
      window.setTimeout(() => {
        setBad([])
        setSel(null)
      }, 450)
    }
  }
  void g
  return (
    <div className="flex flex-col gap-4" data-fc-mode="match">
      <Top
        title="Dopasuj na czas"
        onExit={onExit}
        right={
          <span className="flex items-center gap-1 font-mono text-lg font-bold tabular-nums" data-match-time="">
            <Timer className="size-4" />
            {elapsed.toFixed(1)} s
          </span>
        }
        progress={[gone.size / 2, pairs.length]}
      />
      <p className="text-center text-sm text-muted-foreground">Kliknij skrót, a potem jego znaczenie. {prog.best[deck] ? `Rekord: ${prog.best[deck]} s` : ''}</p>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 sm:gap-3" data-match-grid="">
        {tiles.map((t, k) => (
          <button
            key={t.key + round}
            type="button"
            onClick={() => click(t)}
            style={{ animationDelay: `${k * 35}ms` }}
            className={cn(
              'flex min-h-20 items-center justify-center rounded-2xl border-2 bg-card p-3 text-center shadow-sm transition-all',
              !touched && 'fc-rise',
              t.side === 'a' ? 'font-mono text-xl font-bold' : 'text-sm',
              gone.has(t.key) && 'fc-vanish pointer-events-none',
              sel?.key === t.key && 'scale-[1.03] border-violet-500 bg-violet-500/10 shadow-md',
              good.includes(t.key) && 'fc-pop border-emerald-500 bg-emerald-500/15',
              bad.includes(t.key) && 'fc-shake border-rose-500 bg-rose-500/10',
              !gone.has(t.key) && !sel && 'hover:-translate-y-0.5 hover:shadow-md',
            )}
            data-tile={t.id}
            data-side={t.side}
          >
            {t.text}
          </button>
        ))}
      </div>
      <div className="flex justify-center">
        <Button variant="ghost" size="sm" onClick={() => { setRound(round + 1); setGone(new Set()); setSel(null); setStart(Date.now()); setPenalty(0); setMisses([]); setTouched(false); doneRef.current = false }}>
          <RotateCcw />
          Nowe karty
        </Button>
      </div>
    </div>
  )
}

// ---------- summary ----------

function Summary({ r, onAgain, onRetryWrong, onHome, onOpen }: { r: Result; onAgain: () => void; onRetryWrong: () => void; onHome: () => void; onOpen: (e: Entry) => void }) {
  const pct = r.total ? Math.round((r.ok / r.total) * 100) : 0
  const [shown, setShown] = useState(0)
  useEffect(() => {
    let f = 0
    const t = window.setInterval(() => {
      f = Math.min(pct, f + Math.max(1, Math.round(pct / 30)))
      setShown(f)
      if (f >= pct) window.clearInterval(t)
    }, 25)
    return () => window.clearInterval(t)
  }, [pct])
  const great = r.mode === 'match' ? Boolean(r.record) : pct >= 80 && r.total >= 5
  const msg = pct === 100 ? 'Perfekcyjnie!' : pct >= 80 ? 'Świetny wynik!' : pct >= 50 ? 'Dobra robota, jeszcze trochę.' : 'Każda powtórka się liczy. Spróbuj jeszcze raz.'
  return (
    <div className="fc-in flex flex-col items-center gap-5 rounded-3xl border bg-card p-6 text-center shadow-lg sm:p-10" data-fc-summary="">
      {great && <Confetti />}
      <Trophy className={cn('size-10', great ? 'fc-pop text-amber-500' : 'text-muted-foreground')} />
      {r.mode === 'match' ? (
        <div>
          <div className="font-mono text-5xl font-bold tabular-nums">{r.time} s</div>
          <p className="mt-1 text-sm text-muted-foreground">{r.record ? 'Nowy rekord!' : r.note}</p>
        </div>
      ) : (
        <div className="relative size-36 rounded-full p-2" style={{ background: `conic-gradient(rgb(16 185 129) ${shown * 3.6}deg, var(--muted) 0deg)` }}>
          <div className="flex size-full flex-col items-center justify-center rounded-full bg-card">
            <span className="text-4xl font-bold tabular-nums" data-summary-pct="">{shown}%</span>
            <span className="text-xs text-muted-foreground">{r.ok} z {r.total}</span>
          </div>
        </div>
      )}
      <div>
        <p className="text-lg font-semibold">{r.mode === 'match' ? (r.record ? 'Brawo!' : 'Gotowe!') : msg}</p>
        <p className="text-sm text-muted-foreground">
          +{r.points} pkt{r.note && r.mode !== 'match' ? ` · ${r.note}` : ''}
        </p>
      </div>
      {r.wrong.length > 0 && (
        <div className="w-full max-w-md text-left">
          <p className="mb-2 text-xs font-semibold text-muted-foreground uppercase">Do powtórki ({r.wrong.length})</p>
          <div className="flex flex-wrap gap-1.5">
            {r.wrong.map((e) => (
              <button key={e.id} type="button" onClick={() => onOpen(e)} className={cn('rounded-lg px-2 py-1 font-mono text-sm font-semibold ring-1', CAT_STYLE[e.cat])}>
                {e.abbr}
              </button>
            ))}
          </div>
        </div>
      )}
      <div className="flex flex-wrap justify-center gap-2">
        {r.wrong.length > 0 && r.mode !== 'srs' && (
          <Button onClick={onRetryWrong} data-retry-wrong="">
            <RotateCcw />
            Powtórz błędy
          </Button>
        )}
        <Button variant={r.wrong.length ? 'outline' : 'default'} onClick={onAgain}>
          Jeszcze raz
        </Button>
        <Button variant="ghost" onClick={onHome}>
          Wróć do fiszek
        </Button>
      </div>
    </div>
  )
}

// ---------- home ----------

function Activity({ prog }: { prog: Progress }) {
  const days = Array.from({ length: 14 }, (_, k) => {
    const d = new Date()
    d.setDate(d.getDate() - (13 - k))
    const key = today(d.getTime())
    return { key, label: d.toLocaleDateString('pl-PL', { weekday: 'narrow' }), n: prog.days[key]?.n || 0, ok: prog.days[key]?.ok || 0 }
  })
  const max = Math.max(10, ...days.map((d) => d.n))
  return (
    <div className="flex h-28 items-end gap-1" aria-label="Odpowiedzi w ostatnich 14 dniach">
      {days.map((d, k) => (
        <div key={d.key} className="flex flex-1 flex-col items-center gap-1" title={`${d.key}: ${d.n} odpowiedzi, ${d.ok} dobrych`}>
          <div className="flex w-full flex-1 items-end">
            <div className="fc-grow w-full rounded-t-md bg-gradient-to-t from-violet-500 to-sky-400" style={{ height: d.n ? Math.max(3, Math.round((d.n / max) * 88)) : 0, animationDelay: `${k * 30}ms` }} />
          </div>
          <span className={cn('text-[10px] text-muted-foreground', k === 13 && 'font-bold text-foreground')}>{d.label}</span>
        </div>
      ))}
    </div>
  )
}

export function FlashcardsView() {
  const [g, setG] = useState<Glossary | null>(null)
  const [prog, setProg] = useState<Progress | null>(null)
  const [failed, setFailed] = useState(false)
  const [mode, setMode] = useState<Mode | null>(null)
  const [run, setRun] = useState(0)
  const [result, setResult] = useState<Result | null>(null)
  // the cards of the running session, fixed at its start: ratings and stars must not reshuffle them
  const [sess, setSess] = useState<{ list: Entry[]; size: number; retry: Entry[] | null }>({ list: [], size: 20, retry: null })
  const [open, setOpen] = useState<Entry | null>(null)
  const [showMore, setShowMore] = useState(false)
  const [confirmReset, setConfirmReset] = useState(false)
  useEffect(() => {
    document.title = 'Fiszki'
    void loadGlossary().then((x) => (x ? setG(x) : setFailed(true)))
    void loadProgress(PROFILE).then(setProg)
  }, [])
  const update = useCallback(
    (f: (p: Progress) => Progress) =>
      setProg((p) => {
        const n = f(p || emptyProgress())
        saveProgress(PROFILE, n)
        return n
      }),
    [],
  )
  const deck = prog?.settings.deck || 'core'
  const entries = useMemo(() => (g && prog ? g.entries.filter((e) => inDeck(deck, e, prog.cards[e.id])) : []), [g, deck, prog?.cards])
  const setSetting = (k: keyof Progress['settings'], v: string | number) => update((p) => ({ ...p, settings: { ...p.settings, [k]: v, mt: Date.now() } }))
  const size = prog?.settings.size || 20
  const setSize = (n: number) => setSetting('size', n)

  if (failed) return <p className="text-sm text-muted-foreground">Nie udało się wczytać fiszek. Odśwież stronę.</p>
  if (!g || !prog) return <Loader2 className="mx-auto mt-10 size-6 animate-spin text-muted-foreground" aria-label="Ładowanie" />

  const popup = <EntryDialog g={g} entry={open} list={[]} onPick={setOpen} starred={open ? Boolean(prog.cards[open.id]?.star) : false} onStar={open ? () => update((p) => toggleStar(p, open.id)) : undefined} />
  const start = (m: Mode, subset: Entry[] | null = null) => {
    // cards hidden with "Znam, ukryj" stay out of every mode
    const list = (subset || entries).filter((e) => !prog?.cards[e.id]?.hide)
    setSess({ list, size: subset || size >= 9999 ? list.length : size, retry: subset })
    setResult(null)
    setMode(m)
    setRun((r) => r + 1)
    window.scrollTo(0, 0)
  }
  const home = () => {
    setMode(null)
    setResult(null)
  }

  if (mode && result)
    return (
      <>
        <Summary r={result} onAgain={() => start(mode, sess.retry)} onRetryWrong={() => start(mode === 'match' ? 'quick' : mode, result.wrong)} onHome={home} onOpen={setOpen} />
        {popup}
      </>
    )
  if (mode) {
    const ctx: Ctx = { g, prog, update, entries: sess.list, dir: prog.settings.dir, size: sess.size, deck, onExit: home, onDone: setResult, onOpen: setOpen }
    const M = { srs: Srs, quick: Quick, quiz: Quiz, write: Write, match: Match }[mode]
    return (
      <>
        <M key={run} {...ctx} />
        {popup}
      </>
    )
  }

  // home screen
  const now = Date.now()
  const live = entries.filter((e) => !prog.cards[e.id]?.hide)
  const due = live.filter((e) => { const c = prog.cards[e.id]; return c && c.st !== 'new' && c.due <= now }).length
  const seen = live.filter((e) => prog.cards[e.id] && prog.cards[e.id].st !== 'new').length
  // all cards answered in any mode, in every deck: the points also come from every mode and deck
  const seenAll = g.entries.filter((e) => isSeen(prog.cards[e.id])).length
  const mastered = live.filter((e) => isMastered(prog.cards[e.id])).length
  const nwLeft = Math.max(0, prog.settings.newPerDay - (prog.days[today()]?.nw || 0))
  const st = streak(prog)
  const td = prog.days[today()]
  const decks = deckList(g)
  const moreActive = Boolean(decks.find((d) => d.id === deck)?.more)
  const moreOpen = showMore || moreActive
  const hardCount = g.entries.filter((e) => isHard(prog.cards[e.id])).length
  const hardest = g.entries
    .filter((e) => prog.cards[e.id] && prog.cards[e.id].wrong > 0)
    .sort((a, b) => prog.cards[b.id].lapses * 3 + prog.cards[b.id].wrong - prog.cards[b.id].right / 2 - (prog.cards[a.id].lapses * 3 + prog.cards[a.id].wrong - prog.cards[a.id].right / 2))
    .slice(0, 12)
  const hidden = g.entries.filter((e) => prog.cards[e.id]?.hide)
  const tooFew = live.length < (mode === 'match' ? 6 : 1)

  return (
    <div className="flex flex-col gap-6" data-flashcards="">
      <header className="flex flex-wrap items-end gap-3">
        <div className="min-w-0 flex-1">
          <h1 className="flex items-center gap-2 text-xl font-semibold tracking-tight">
            <Layers className="size-5 text-violet-600 dark:text-violet-400" />
            Fiszki
          </h1>
          <p className="text-sm text-muted-foreground">Skróty i pojęcia z kursu. Postęp zapisuje się w tej instalacji, razem z resztą Twoich wyników.</p>
        </div>
        <Button variant="outline" size="sm" onClick={() => go(GLOSSARY_PATH)}>
          <BookA />
          Lista skrótów
        </Button>
      </header>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Stat icon={Brain} label="Do powtórki teraz" value={due} sub={`+ ${Math.min(nwLeft, live.length - seen)} nowych na dziś`} tone="text-violet-500" />
        <Stat icon={Trophy} label="Opanowane" value={`${mastered}/${live.length}`} sub={`powtórka co ${MASTERED_DAYS}+ dni`} tone="text-amber-500" />
        <Stat icon={Flame} label="Seria dni" value={st} sub={td ? `dziś ${td.n} odp., ${Math.round((td.ok / td.n) * 100)}% dobrze` : 'dziś jeszcze nic'} tone="text-orange-500" glow={st > 0} />
        <Stat icon={Sparkles} label="Punkty" value={prog.points} sub={`${seenAll} kart już widzianych`} tone="text-sky-500" />
      </div>

      <section className="flex flex-col gap-3 rounded-2xl border bg-card p-4">
        <div className="flex flex-col gap-1.5">
          <span className="text-xs font-semibold text-muted-foreground uppercase">Zestaw</span>
          <div className="flex flex-wrap gap-1.5" data-fc-decks="">
            {decks.filter((d) => !d.more || moreOpen).map((d) => {
              const n = g.entries.filter((e) => inDeck(d.id, e, prog.cards[e.id]) && !prog.cards[e.id]?.hide).length
              const cat = d.id.startsWith('cat:') ? d.id.slice(4) : ''
              return (
                <button
                  key={d.id}
                  type="button"
                  title={d.hint}
                  onClick={() => setSetting('deck', d.id)}
                  className={cn(
                    'rounded-full px-3 py-1 text-xs ring-1 transition-all',
                    deck === d.id ? (cat ? CAT_STYLE[cat] + ' font-semibold ring-2' : 'bg-foreground font-semibold text-background ring-foreground') : 'ring-border hover:bg-muted',
                  )}
                  data-deck={d.id}
                >
                  {d.label} <span className="opacity-60">{n}</span>
                </button>
              )
            })}
            <button
              type="button"
              onClick={() => setShowMore((v) => !v)}
              disabled={moreOpen && moreActive}
              className="inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs text-muted-foreground border border-dashed hover:bg-muted disabled:opacity-50"
              data-fc-more=""
              title={moreActive ? 'Wybrany zestaw jest w tej grupie' : undefined}
            >
              {moreOpen ? 'Mniej zestawów' : 'Więcej zestawów'}
            </button>
          </div>
        </div>
        <div className="flex flex-wrap gap-x-6 gap-y-3">
          <div className="flex flex-col gap-1.5">
            <span className="text-xs font-semibold text-muted-foreground uppercase">Kierunek</span>
            <div className="flex flex-wrap gap-1">
              {DIRS.map((d) => (
                <Button key={d.id} size="sm" variant={prog.settings.dir === d.id ? 'secondary' : 'ghost'} className={cn(prog.settings.dir === d.id && 'ring-1 ring-border')} onClick={() => setSetting('dir', d.id)}>
                  {d.label}
                </Button>
              ))}
            </div>
          </div>
          <div className="flex flex-col gap-1.5">
            <span className="text-xs font-semibold text-muted-foreground uppercase">Ile kart (szybkie, quiz, pisanie)</span>
            <div className="flex flex-wrap gap-1">
              {[10, 20, 50, 9999].map((n) => (
                <Button key={n} size="sm" variant={size === n ? 'secondary' : 'ghost'} className={cn(size === n && 'ring-1 ring-border')} onClick={() => setSize(n)} data-size={n}>
                  {n === 9999 ? 'wszystkie' : n}
                </Button>
              ))}
            </div>
          </div>
          <div className="flex flex-col gap-1.5">
            <span className="text-xs font-semibold text-muted-foreground uppercase">Nowe karty dziennie</span>
            <div className="flex gap-1">
              {[10, 20, 40, 80].map((n) => (
                <Button key={n} size="sm" variant={prog.settings.newPerDay === n ? 'secondary' : 'ghost'} className={cn(prog.settings.newPerDay === n && 'ring-1 ring-border')} onClick={() => setSetting('newPerDay', n)}>
                  {n}
                </Button>
              ))}
            </div>
          </div>
        </div>
      </section>

      {deck === 'hard' && live.length === 0 ? (
        <p className="rounded-2xl border border-dashed p-6 text-center text-sm text-muted-foreground">
          Zestaw Trudne jest pusty. Oznacz kartę gwiazdką (klawisz S), a karty, które często zapominasz, trafią tu same.
        </p>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {MODES.map((m, k) => (
            <button
              key={m.id}
              type="button"
              disabled={tooFew || (m.id === 'match' && live.length < 6)}
              onClick={() => start(m.id)}
              style={{ animationDelay: `${k * 60}ms` }}
              className={cn(
                'fc-rise group relative flex flex-col gap-2 overflow-hidden rounded-2xl border bg-card p-4 text-left shadow-sm transition-all hover:-translate-y-1 hover:shadow-lg disabled:opacity-50',
                k === 0 && 'sm:col-span-2 lg:col-span-1 border-violet-500/40 bg-gradient-to-br from-violet-500/10 to-sky-500/5',
              )}
              data-mode={m.id}
            >
              <span className="flex items-center gap-2">
                <m.icon className="size-5 text-violet-600 transition-transform group-hover:scale-110 dark:text-violet-400" />
                <span className="font-semibold">{m.title}</span>
                <span className="ml-auto shrink-0 rounded-full bg-muted px-2 py-0.5 text-[10px] whitespace-nowrap text-muted-foreground">{m.tag}</span>
              </span>
              <span className="text-xs text-muted-foreground">{m.text}</span>
              {m.id === 'srs' && (
                <span className="text-xs font-medium text-violet-700 dark:text-violet-300">
                  {due + Math.min(nwLeft, live.length - seen) > 0 ? `Dziś czeka: ${due} do powtórki i ${Math.min(nwLeft, live.length - seen)} nowych` : 'Na dziś wszystko zrobione'}
                </span>
              )}
              {m.id === 'match' && prog.best[deck] && <span className="text-xs font-medium text-amber-600">Rekord: {prog.best[deck]} s</span>}
            </button>
          ))}
        </div>
      )}

      <section className="grid gap-4 lg:grid-cols-2">
        <div className="flex flex-col gap-3 rounded-2xl border bg-card p-4">
          <span className="flex items-center gap-2 text-sm font-semibold">
            <ChartColumn className="size-4" /> Ostatnie 14 dni
          </span>
          <Activity prog={prog} />
        </div>
        <div className="flex flex-col gap-2 rounded-2xl border bg-card p-4">
          <span className="text-sm font-semibold">Postęp według tematów{deck === 'core' && <span className="font-normal text-muted-foreground"> (Podstawy)</span>}</span>
          {Object.entries(g.categories).map(([id, label]) => {
            const all = g.entries.filter((e) => e.cat === id && (deck !== 'core' || e.core))
            const m = all.filter((e) => isMastered(prog.cards[e.id])).length
            const s = all.filter((e) => isSeen(prog.cards[e.id])).length
            return (
              <button key={id} type="button" className="grid grid-cols-[8.5rem_1fr_3.5rem] items-center gap-2 rounded-md text-left text-xs hover:bg-muted/50" onClick={() => setSetting('deck', 'cat:' + id)} title="Wybierz ten zestaw">
                <span className="truncate">{label}</span>
                <div className="relative h-2 overflow-hidden rounded-full bg-muted">
                  <div className="fc-bar absolute inset-y-0 left-0 rounded-full bg-sky-300/60 dark:bg-sky-700/60" style={{ width: `${(s / all.length) * 100}%` }} />
                  <div className="fc-bar absolute inset-y-0 left-0 rounded-full bg-emerald-500" style={{ width: `${(m / all.length) * 100}%` }} />
                </div>
                <span className="text-right text-muted-foreground tabular-nums">{s}/{all.length}</span>
              </button>
            )
          })}
          <span className="text-[11px] text-muted-foreground">Jasny pasek: karty już ćwiczone. Zielony: opanowane.</span>
        </div>
      </section>

      {(hardest.length > 0 || hardCount > 0) && (
        <section className="flex flex-col gap-2 rounded-2xl border bg-card p-4">
          <span className="flex items-center gap-2 text-sm font-semibold">
            <Star className="size-4 fill-amber-400 text-amber-500" /> Najczęściej mylone
            {hardCount > 0 && (
              <Button size="sm" variant="ghost" className="ml-auto" onClick={() => setSetting('deck', 'hard')}>
                Ćwicz trudne ({hardCount})
              </Button>
            )}
          </span>
          {hardest.length === 0 && <p className="text-xs text-muted-foreground">Tu pojawią się karty, z którymi masz najwięcej kłopotu.</p>}
          <div className="flex flex-wrap gap-1.5">
            {hardest.map((e) => (
              <button key={e.id} type="button" onClick={() => setOpen(e)} className={cn('rounded-lg px-2 py-1 font-mono text-sm font-semibold ring-1', CAT_STYLE[e.cat])} title={`${prog.cards[e.id].wrong} błędów, ${prog.cards[e.id].right} dobrze`}>
                {e.abbr}
                <span className="ml-1 text-[10px] font-normal opacity-70">{prog.cards[e.id].wrong}×</span>
              </button>
            ))}
          </div>
        </section>
      )}

      <section className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
        {hidden.length > 0 && (
          <Button variant="ghost" size="sm" onClick={() => update((p) => { const cards = { ...p.cards }; for (const e of hidden) cards[e.id] = { ...cards[e.id], hide: false }; return { ...p, cards } })}>
            <EyeOff />
            Przywróć ukryte karty ({hidden.length})
          </Button>
        )}
        <span className="flex-1" />
        {confirmReset ? (
          <span className="flex items-center gap-2">
            Na pewno wyzerować cały postęp?
            <Button size="sm" variant="destructive" onClick={() => { update(() => ({ ...emptyProgress(), epoch: Date.now(), settings: prog.settings })); setConfirmReset(false) }}>
              Tak, wyzeruj
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setConfirmReset(false)}>
              Nie
            </Button>
          </span>
        ) : (
          <Button size="sm" variant="ghost" onClick={() => setConfirmReset(true)}>
            <RotateCcw />
            Wyzeruj postęp
          </Button>
        )}
      </section>
      {popup}
    </div>
  )
}
