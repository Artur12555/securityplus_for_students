import { useEffect, useMemo, useRef, useState } from 'react'
import { BookA, Layers, Lightbulb, Loader2, Search, Star, Target } from 'lucide-react'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { go } from '@/lib/nav'
import {
  FLASHCARDS_PATH, PROFILE, fold, loadGlossary, loadProgress, newCard, rank, resolveRelated, saveProgress,
  type Entry, type Glossary, type Progress,
} from '@/lib/glossary'

/** Category colours: the same in the list, the popup and the flashcards. */
export const CAT_STYLE: Record<string, string> = {
  net: 'bg-sky-500/10 text-sky-700 dark:text-sky-300 ring-sky-500/30',
  crypto: 'bg-violet-500/10 text-violet-700 dark:text-violet-300 ring-violet-500/30',
  iam: 'bg-amber-500/10 text-amber-700 dark:text-amber-300 ring-amber-500/30',
  threat: 'bg-rose-500/10 text-rose-700 dark:text-rose-300 ring-rose-500/30',
  ops: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 ring-emerald-500/30',
  cloud: 'bg-cyan-500/10 text-cyan-700 dark:text-cyan-300 ring-cyan-500/30',
  gov: 'bg-slate-500/10 text-slate-700 dark:text-slate-300 ring-slate-500/30',
  resil: 'bg-orange-500/10 text-orange-700 dark:text-orange-300 ring-orange-500/30',
  app: 'bg-fuchsia-500/10 text-fuchsia-700 dark:text-fuchsia-300 ring-fuchsia-500/30',
  device: 'bg-lime-500/10 text-lime-700 dark:text-lime-300 ring-lime-500/30',
}

export function CatBadge({ g, cat }: { g: Glossary; cat: string }) {
  return <span className={cn('rounded-md px-1.5 py-0.5 text-[11px] font-medium ring-1', CAT_STYLE[cat] || CAT_STYLE.gov)}>{g.categories[cat] || cat}</span>
}

/** The explanation of one abbreviation or term. Shared by Skróty and Fiszki. */
export function EntryBody({ g, e, onRelated }: { g: Glossary; e: Entry; onRelated?: (abbr: string) => void }) {
  const known = (a: string) => Boolean(resolveRelated(g, a, e))
  return (
    <div className="flex flex-col gap-3 text-sm leading-relaxed">
      <p>{e.desc}</p>
      {e.example && (
        <div className="flex gap-2 rounded-xl bg-muted/60 p-3">
          <Lightbulb className="mt-0.5 size-4 shrink-0 text-amber-500" />
          <p>
            <span className="font-medium">Przykład: </span>
            {e.example}
          </p>
        </div>
      )}
      {e.exam && (
        <div className="flex gap-2 rounded-xl bg-indigo-500/10 p-3 ring-1 ring-indigo-500/20">
          <Target className="mt-0.5 size-4 shrink-0 text-indigo-500" />
          <p>{e.exam}</p>
        </div>
      )}
      {e.related.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 pt-1">
          <span className="text-xs text-muted-foreground">Powiązane:</span>
          {e.related.map((r) =>
            onRelated && known(r) ? (
              <button
                key={r}
                type="button"
                className="rounded-md border px-1.5 py-0.5 font-mono text-xs hover:bg-muted"
                onClick={(ev) => {
                  // inside a flashcard: do not flip the card
                  ev.stopPropagation()
                  onRelated(r)
                }}
              >
                {r}
              </button>
            ) : (
              <span key={r} className="rounded-md px-1.5 py-0.5 font-mono text-xs text-muted-foreground">{r}</span>
            ),
          )}
        </div>
      )}
      <span className="sr-only">{g.categories[e.cat]}</span>
    </div>
  )
}

/** The popup: closes on a click outside or Escape, arrows move to the previous / next entry of the list. */
export function EntryDialog({ g, entry, list, onPick, starred, onStar }: {
  g: Glossary
  entry: Entry | null
  list: Entry[]
  onPick: (e: Entry | null) => void
  starred?: boolean
  onStar?: () => void
}) {
  useEffect(() => {
    if (!entry) return
    const on = (ev: KeyboardEvent) => {
      if (ev.key !== 'ArrowRight' && ev.key !== 'ArrowLeft') return
      const i = list.findIndex((x) => x.id === entry.id)
      const n = list[i + (ev.key === 'ArrowRight' ? 1 : -1)]
      if (n) {
        ev.preventDefault()
        onPick(n)
      }
    }
    // capture: the dialog handles key events inside itself before they bubble to the window
    window.addEventListener('keydown', on, true)
    return () => window.removeEventListener('keydown', on, true)
  }, [entry, list, onPick])
  const related = (a: string) => {
    const x = entry && resolveRelated(g, a, entry)
    if (x) onPick(x)
  }
  return (
    <Dialog open={Boolean(entry)} onOpenChange={(o) => !o && onPick(null)}>
      <DialogContent data-glossary-popup="">
        {entry && (
          <div className="flex flex-col gap-4">
            <div className="flex items-start gap-3">
              <div className="min-w-0 flex-1">
                <DialogTitle className="font-mono text-2xl font-bold tracking-tight break-words">{entry.abbr}</DialogTitle>
                {entry.kind === 'abbr' ? (
                  <p className="mt-1 text-base font-medium">{entry.full}</p>
                ) : (
                  <p className="mt-1 text-sm text-muted-foreground italic">{entry.full}</p>
                )}
                <DialogDescription className="mt-0.5 text-sm text-muted-foreground">{entry.pl}</DialogDescription>
              </div>
              {onStar && (
                <Button
                  variant="ghost"
                  size="icon"
                  aria-pressed={starred}
                  title={starred ? 'Usuń z trudnych' : 'Oznacz jako trudne (trafi do zestawu Trudne w fiszkach)'}
                  onClick={onStar}
                  data-star=""
                >
                  <Star className={cn('size-5', starred ? 'fill-amber-400 text-amber-500' : 'text-muted-foreground')} />
                </Button>
              )}
            </div>
            <div className="flex flex-wrap gap-1.5">
              <CatBadge g={g} cat={entry.cat} />
              {entry.official && <span className="rounded-md bg-primary/10 px-1.5 py-0.5 text-[11px] font-medium ring-1 ring-primary/20">lista CompTIA SY0-801</span>}
              {entry.kind === 'term' && <span className="rounded-md bg-muted px-1.5 py-0.5 text-[11px] font-medium">pojęcie</span>}
            </div>
            <EntryBody g={g} e={entry} onRelated={related} />
            {list.length > 1 && <p className="hidden text-center text-[11px] text-muted-foreground sm:block">← → poprzedni / następny · Esc zamyka</p>}
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}

type Kind = 'abbr' | 'term' | 'all'

export function GlossaryView() {
  const [g, setG] = useState<Glossary | null>(null)
  const [failed, setFailed] = useState(false)
  const [q, setQ] = useState('')
  const [kind, setKind] = useState<Kind>('abbr')
  const [cat, setCat] = useState('')
  const [official, setOfficial] = useState(true)
  const [open, setOpen] = useState<Entry | null>(null)
  const [prog, setProg] = useState<Progress | null>(null)
  const search = useRef<HTMLInputElement>(null)
  useEffect(() => {
    document.title = 'Skróty'
    void loadGlossary().then((x) => (x ? setG(x) : setFailed(true)))
    void loadProgress(PROFILE).then(setProg)
  }, [])
  // "/" jumps to the search box
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if (e.key === '/' && document.activeElement !== search.current && !open) {
        e.preventDefault()
        search.current?.focus()
      }
    }
    window.addEventListener('keydown', on)
    return () => window.removeEventListener('keydown', on)
  }, [open])

  const fq = fold(q)
  const list = useMemo(() => {
    if (!g) return []
    // a typed search looks in abbreviations AND terms (a student does not know which one "phishing" is)
    const base = g.entries.filter((e) => (fq || kind === 'all' || e.kind === kind) && (!cat || e.cat === cat) && (!official || e.official))
    if (!fq) return [...base].sort((a, b) => a.abbr.localeCompare(b.abbr, 'pl', { sensitivity: 'base' }))
    return base
      .map((e) => [rank(e, fq), e] as const)
      .filter(([r]) => r >= 0)
      .sort((a, b) => a[0] - b[0] || a[1].abbr.localeCompare(b[1].abbr, 'pl', { sensitivity: 'base' }))
      .map(([, e]) => e)
  }, [g, kind, cat, official, fq])
  const letter = (e: Entry) => {
    const c = fold(e.abbr)[0] || '#'
    return /[a-z]/.test(c) ? c.toUpperCase() : '#'
  }
  const letters = useMemo(() => [...new Set(list.map(letter))], [list])

  const toggleStar = (e: Entry) => {
    if (!prog) return
    const c = prog.cards[e.id] || newCard()
    const p = { ...prog, cards: { ...prog.cards, [e.id]: { ...c, star: !c.star, mt: Date.now() } } }
    setProg(p)
    saveProgress(PROFILE, p)
  }

  if (failed) return <p className="text-sm text-muted-foreground">Nie udało się wczytać słownika. Odśwież stronę.</p>
  if (!g) return <Loader2 className="mx-auto mt-10 size-6 animate-spin text-muted-foreground" aria-label="Ładowanie" />
  const count = (k: Kind) => g.entries.filter((e) => k === 'all' || e.kind === k).length

  return (
    <div className="flex flex-col gap-4" data-glossary="">
      <header className="flex flex-wrap items-end gap-3">
        <div className="min-w-0 flex-1">
          <h1 className="flex items-center gap-2 text-xl font-semibold tracking-tight">
            <BookA className="size-5 text-violet-600 dark:text-violet-400" />
            Skróty i pojęcia
          </h1>
          <p className="text-sm text-muted-foreground">Kliknij skrót, żeby zobaczyć wyjaśnienie. Egzamin jest po angielsku, więc nazwy zostają po angielsku.</p>
        </div>
        <Button variant="outline" size="sm" onClick={() => go(FLASHCARDS_PATH)}>
          <Layers />
          Ucz się z fiszek
        </Button>
      </header>

      <div className="sticky top-14 z-20 -mx-1 rounded-2xl bg-background/95 px-1 py-1 backdrop-blur">
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            ref={search}
            autoFocus={window.innerWidth >= 640}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && list[0]) setOpen(list[0])
              if (e.key === 'Escape') setQ('')
            }}
            placeholder="Szukaj: skrót, nazwa po angielsku albo po polsku, np. RTO, firewall, logi…"
            className="h-11 rounded-xl pl-9 text-base"
            aria-label="Szukaj skrótu"
            data-glossary-search=""
          />
          <kbd className="pointer-events-none absolute top-1/2 right-3 hidden -translate-y-1/2 rounded border px-1.5 text-[11px] text-muted-foreground sm:block">/</kbd>
        </div>
      </div>
      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          {(['abbr', 'term', 'all'] as Kind[]).map((k) => (
            <Button key={k} size="sm" variant={kind === k ? 'secondary' : 'ghost'} className={cn(kind === k && 'ring-1 ring-border')} onClick={() => setKind(k)}>
              {k === 'abbr' ? 'Skróty' : k === 'term' ? 'Pojęcia' : 'Wszystko'}
              <span className="text-xs text-muted-foreground">{count(k)}</span>
            </Button>
          ))}
          <span className="mx-1 h-5 w-px bg-border" />
          <Button size="sm" variant={official ? 'secondary' : 'ghost'} className={cn(official && 'ring-1 ring-border')} onClick={() => setOfficial(!official)} title="Tylko skróty i pojęcia z oficjalnego dokumentu egzaminu">
            Tylko lista CompTIA
          </Button>
        </div>
        <div className="flex flex-wrap gap-1.5">
          <button type="button" onClick={() => setCat('')} className={cn('rounded-full border px-2.5 py-0.5 text-xs', !cat ? 'bg-foreground text-background' : 'hover:bg-muted')}>
            Wszystkie tematy
          </button>
          {Object.entries(g.categories).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setCat(cat === id ? '' : id)}
              className={cn('rounded-full px-2.5 py-0.5 text-xs ring-1', cat === id ? CAT_STYLE[id] + ' font-semibold ring-2' : 'ring-border hover:bg-muted')}
            >
              {label}
            </button>
          ))}
        </div>
        {!fq && letters.length > 3 && (
          <div className="flex flex-wrap gap-0.5 text-xs" aria-label="Skocz do litery">
            {letters.map((l) => (
              <a key={l} href={`#lit-${l}`} className="rounded px-1.5 py-0.5 font-mono text-muted-foreground hover:bg-muted hover:text-foreground">
                {l}
              </a>
            ))}
          </div>
        )}
      </div>

      <p className="text-xs text-muted-foreground" data-glossary-count="">
        {list.length === 0 ? 'Nic nie znaleziono. Spróbuj krótszego słowa albo wyłącz filtry.' : `${list.length} ${list.length === 1 ? 'wynik' : 'wyników'}`}
        {fq && list.length > 0 && ' · Enter otwiera pierwszy'}
      </p>

      <ul className="grid grid-cols-1 gap-1.5 sm:grid-cols-2 [&>li]:min-w-0" data-glossary-list="">
        {list.map((e, i) => {
          const head = !fq && (i === 0 || letter(list[i - 1]) !== letter(e))
          const star = prog?.cards[e.id]?.star
          return (
            <li key={e.id} id={head ? `lit-${letter(e)}` : undefined} className="scroll-mt-32">
              <button
                type="button"
                onClick={() => setOpen(e)}
                className="group flex w-full items-start gap-3 rounded-xl border bg-card px-3 py-2.5 text-left transition-colors hover:border-foreground/20 hover:bg-muted/50 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                data-entry={e.id}
              >
                <span className={cn('mt-0.5 shrink-0 rounded-lg px-2 py-1 font-mono text-sm font-bold ring-1', CAT_STYLE[e.cat] || CAT_STYLE.gov, e.kind === 'term' && 'max-w-[50%] font-sans text-xs leading-snug')}>
                  {e.abbr}
                </span>
                <span className="min-w-0 flex-1">
                  {e.kind === 'abbr' && <span className="block truncate text-sm font-medium">{e.full}</span>}
                  <span className={cn('block text-xs text-muted-foreground', e.kind === 'abbr' ? 'truncate' : 'line-clamp-2 text-sm text-foreground/80')}>{e.pl}</span>
                </span>
                {star && <Star className="mt-1 size-3.5 shrink-0 fill-amber-400 text-amber-500" aria-label="trudne" />}
              </button>
            </li>
          )
        })}
      </ul>

      <EntryDialog
        g={g}
        entry={open}
        list={list}
        onPick={setOpen}
        starred={open ? Boolean(prog?.cards[open.id]?.star) : false}
        onStar={prog && open ? () => toggleStar(open) : undefined}
      />
    </div>
  )
}
