import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import MarkdownIt from 'markdown-it'
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, CheckCircle2, ChevronDown, ChevronRight, Clock, Eye, GraduationCap, Lightbulb, Loader2, Plus, RotateCcw, Server, TerminalSquare, Trash2, XCircle } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog'
import { cn } from '@/lib/utils'
import { go } from '@/lib/nav'
import { BAND_CLASS, PRACTICE_PATH, band } from '@/lib/practice'
import * as P from '@/lib/practice'
import * as Q from '@/lib/pbq'
import { tx, type Answers, type Check, type Lang, type Opt, type Panel, type PanelOf, type Rule } from '@/lib/pbq'
import { Shell, type Delta } from '@/lib/shell'
import { useLang } from '@/lib/lang'
import { LangSwitch } from '@/components/lang-switch'

const md = new MarkdownIt({ html: false, linkify: false })
const PROSE = 'prose prose-sm max-w-none dark:prose-invert prose-headings:tracking-tight prose-p:my-2 prose-ul:my-2 prose-ol:my-2 prose-li:my-0.5 prose-table:my-2 prose-pre:bg-muted prose-pre:text-foreground prose-pre:text-xs prose-code:rounded prose-code:bg-muted prose-code:px-1 prose-code:font-normal prose-code:before:content-none prose-code:after:content-none [&_pre_code]:p-0'
export const Md = ({ text, className }: { text: string; className?: string }) => <div className={cn(PROSE, className)} dangerouslySetInnerHTML={{ __html: md.render(text) }} />
/** The UI language (one switch for all of /cwiczenia, lib/lang.ts) and a picker of the Polish or English text. */
const useT = () => {
  const lang = useLang()
  return { lang, T: (pl: string, en: string) => (lang === 'en' ? en : pl) }
}
const Spinner = () => <Loader2 className="mx-auto mt-16 size-6 animate-spin text-muted-foreground" aria-label={useLang() === 'en' ? 'Loading' : 'Ładowanie'} />
const SELECT = 'h-8 w-full min-w-0 rounded-lg border border-input bg-background px-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-100 dark:bg-input/30 dark:[&>option]:bg-popover'

export function PbqView({ sub }: { sub: string }) {
  const lang = useLang()
  useEffect(() => { document.title = lang === 'en' ? 'Performance-based questions (PBQ)' : 'Zadania praktyczne (PBQ)' }, [sub, lang])
  return sub ? <Runner key={sub} id={sub} /> : <PbqList />
}

/** Starts an exam session of PBQs: four of them, or the given one. An open session is ended only after a question. */
function ExamButton({ id, label }: { id?: string; label: string }) {
  const { T } = useT()
  const [ask, setAsk] = useState(false)
  const [err, setErr] = useState('')
  const start = async (discard = false) => {
    const r = await P.start({ mode: 'pbq', pbq: id, discard })
    if (r.ok) return go(P.PRACTICE_PATH + '/sesja')
    if (r.data.status === 'active') return setAsk(true)
    setErr(r.data.message || T('Nie udało się rozpocząć.', 'Could not start the exam.'))
  }
  return (
    <>
      <Button variant={id ? 'outline' : 'default'} size="sm" data-pbq-exam-start="" onClick={() => void start()}><GraduationCap />{label}</Button>
      {err && <span className="text-sm text-destructive" role="alert">{err}</span>}
      <AlertDialog open={ask} onOpenChange={setAsk}>
        <AlertDialogContent>
          <AlertDialogHeader><AlertDialogTitle>{T('Masz niedokończoną sesję', 'You have an unfinished session')}</AlertDialogTitle><AlertDialogDescription>{T('Nowa sesja zakończy poprzednią bez wyniku.', 'A new session ends the previous one without a score.')}</AlertDialogDescription></AlertDialogHeader>
          <AlertDialogFooter><AlertDialogCancel onClick={() => go(P.PRACTICE_PATH + '/sesja')}>{T('Wróć do niej', 'Go back to it')}</AlertDialogCancel><AlertDialogAction onClick={() => { setAsk(false); void start(true) }}>{T('Zacznij nową', 'Start a new one')}</AlertDialogAction></AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}

// ---------------------------------------------------------------- list
function PbqList() {
  const { lang, T } = useT()
  const [data, setData] = useState<{ items: (Q.Meta & { progress: Q.Progress })[]; intro: string } | null>(null)
  const [err, setErr] = useState('')
  const [intro, setIntro] = useState<boolean | null>(null)
  useEffect(() => {
    void Q.list().then((r) => {
      if (r.ok) setData(r.data)
      else setErr(r.data.message || (lang === 'en' ? 'Could not load the tasks.' : 'Nie udało się wczytać zadań.'))
    })
  }, [lang])
  if (!data) return err ? <p className="mt-16 text-center text-sm text-muted-foreground">{err}</p> : <Spinner />
  const open = intro ?? !data.items.some((i) => i.progress?.n)
  return (
    <div className="flex flex-col gap-5" data-pbq-list="">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Button variant="ghost" size="sm" className="w-fit" onClick={() => go(PRACTICE_PATH)}><ArrowLeft />{T('Ćwiczenia', 'Practice')}</Button>
        <LangSwitch pbq />
      </div>
      <header className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h1 className="flex items-center gap-2 text-xl font-semibold"><TerminalSquare className="size-5" />{T('Zadania praktyczne (PBQ)', 'Performance-based questions (PBQ)')}</h1>
          <p className="text-sm text-muted-foreground">{T('Symulacje w stylu egzaminu: terminale, firewall, konfiguracja urządzeń, logi. Treść po angielsku, jak na egzaminie, z przełącznikiem na polski.', 'Exam-style simulations: terminals, firewall, device configuration, logs. In English, as on the exam.')}</p>
        </div>
      </header>
      <Card>
        <button type="button" aria-expanded={open} onClick={() => setIntro(!open)} className="flex items-center gap-2 px-4 text-left font-medium" data-pbq-intro="">
          {open ? <ChevronDown className="size-4" /> : <ChevronRight className="size-4" />}{T('Jak wygląda PBQ na egzaminie?', 'What do PBQs look like on the exam?')}
        </button>
        {open && <CardContent><Md text={data.intro.replace(/^# .*\n/, '')} /></CardContent>}
      </Card>
      <Card>
        <CardHeader>
          <CardTitle className="text-base">{T('Egzamin PBQ', 'PBQ exam')}</CardTitle>
          <CardDescription>{T('4 zadania, 40 minut, wygląd i zasady jak na egzaminie: po angielsku, bez podpowiedzi i bez sprawdzania w trakcie. Wynik i rozwiązania na końcu. Liczbę zadań i czas ustaliliśmy sami, bo CompTIA ich nie podaje. Najwygodniej na komputerze.', '4 tasks, 40 minutes, the look and rules of the real exam: in English, no hints and no checking along the way. Score and solutions at the end. We set the number of tasks and the time ourselves because CompTIA does not publish them. Best on a computer.')}</CardDescription>
        </CardHeader>
        <CardContent><ExamButton label={T('Zacznij egzamin PBQ', 'Start the PBQ exam')} /></CardContent>
      </Card>
      {[1, 2, 3, 4, 5].map((day) => {
        const items = data.items.filter((i) => i.day === day)
        return items.length > 0 && (
          <section key={day} className="flex flex-col gap-2">
            <h2 className="text-sm font-medium text-muted-foreground">{T('Dzień', 'Day')} {day}</h2>
            <ul className="grid gap-3 sm:grid-cols-2">
              {items.map((s) => {
                const p = s.progress
                return (
                  <li key={s.id}>
                    <button type="button" data-pbq={s.id} onClick={() => go(`${Q.PBQ_PATH}/${s.id}`)} className="flex h-full w-full flex-col gap-1.5 rounded-xl border bg-card p-4 text-left transition-colors hover:bg-muted/40">
                      <span className="flex items-start justify-between gap-2 font-semibold tracking-tight">{lang === 'en' ? s.title : s.titlePl}
                        {p?.n && p.max ? <Badge variant="outline" className={BAND_CLASS[band((p.best ?? 0) / p.max)]}>{p.best ?? 0}/{p.max}</Badge> : p?.draft ? <Badge variant="secondary">{T('w trakcie', 'in progress')}</Badge> : null}
                      </span>
                      {lang !== 'en' && <span className="text-sm text-muted-foreground">{s.title}</span>}
                      <span className="mt-auto flex items-center gap-2 pt-1 text-xs text-muted-foreground"><Clock className="size-3" />{T('ok.', 'approx.')} {s.minutes} min<span>·</span>{lang === 'en' ? ['', 'easy', 'medium', 'hard'][s.difficulty] : ['', 'łatwe', 'średnie', 'trudne'][s.difficulty]}<span>·</span>{T('cel', 'objective')} {s.objectives.join(', ')}</span>
                    </button>
                  </li>
                )
              })}
            </ul>
          </section>
        )
      })}
    </div>
  )
}

// ---------------------------------------------------------------- one PBQ
type Marks = Record<string, Check>
type PanelProps<T extends Panel['type']> = { p: PanelOf<T>; lang: Lang; value: Answers; onChange: (v: unknown, key?: string) => void; marks: Marks; locked: boolean }
const tone = (c?: Check) => (!c ? '' : c.ok ? 'border-emerald-600 bg-emerald-500/10' : 'border-destructive bg-destructive/10')
function Mark({ c }: { c?: Check }) {
  const { T } = useT()
  return !c ? null : c.ok ? <CheckCircle2 className="size-4 shrink-0 text-emerald-600" aria-label={T('dobrze', 'correct')} /> : <XCircle className="size-4 shrink-0 text-destructive" aria-label={T('źle', 'incorrect')} />
}

function Runner({ id }: { id: string }) {
  const [d, setD] = useState<Q.ItemReply | null>(null)
  const [err, setErr] = useState('')
  const { lang, T } = useT()
  const [answers, setAnswers] = useState<Answers>({})
  const [marks, setMarks] = useState<Marks>({})
  const [result, setResult] = useState<Q.CheckReply | null>(null)
  const [sol, setSol] = useState<Q.SolutionReply | null>(null)
  const [showSol, setShowSol] = useState(false)
  const [checked, setChecked] = useState(false)
  const [ask, setAsk] = useState<'reset' | 'solution' | null>(null)
  const [busy, setBusy] = useState(false)
  const [round, setRound] = useState(0)
  const dirty = useRef<Answers | null>(null)
  useEffect(() => {
    void Q.item(id).then((r) => {
      if (r.ok) { setD(r.data); setAnswers(r.data.answers); setChecked(Boolean(r.data.progress?.n)) }
      else setErr(r.data.message || (lang === 'en' ? 'No such task.' : 'Nie ma takiego zadania.'))
    })
  }, [id]) // eslint-disable-line react-hooks/exhaustive-deps
  // the draft is saved shortly after a change, and when the page is left
  const flush = useCallback(() => {
    const draft = dirty.current
    if (!draft) return
    dirty.current = null
    void Q.save(id, draft).then((r) => {
      if (!r.ok) {
        dirty.current ??= draft
        setErr(r.data.message || (lang === 'en' ? 'Could not save your draft.' : 'Nie udało się zapisać odpowiedzi.'))
      }
    })
  }, [id, lang])
  useEffect(() => { const t = window.setTimeout(flush, 500); return () => window.clearTimeout(t) }, [answers, flush])
  useEffect(() => {
    window.addEventListener('pagehide', flush)
    return () => { window.removeEventListener('pagehide', flush); flush() }
  }, [flush])
  const change = useCallback((panel: string, v: unknown, key?: string) => {
    setAnswers((a) => { const n = { ...a, [panel]: v }; dirty.current = n; return n })
    setMarks((m) => Object.fromEntries(Object.entries(m).filter(([k]) => (key === undefined ? !k.startsWith(panel + '/') : k !== `${panel}/${key}`))))
  }, [])
  if (!d) return err ? <div className="flex flex-col items-center gap-3 pt-16"><p className="text-sm text-muted-foreground">{err}</p><Button variant="outline" onClick={() => go(Q.PBQ_PATH)}>{T('Wszystkie zadania', 'All tasks')}</Button></div> : <Spinner />
  const s = d.scenario
  const fail = (r: { status: number; data: { message?: string; status?: string } }) => (setErr(r.data.message || T('Nie udało się. Spróbuj ponownie.', 'Something went wrong. Try again.')))
  const doCheck = async () => {
    setBusy(true); setErr(''); dirty.current = null
    const r = await Q.check(id, answers)
    setBusy(false)
    if (!r.ok) return fail(r)
    setResult(r.data); setChecked(true)
    setMarks(Object.fromEntries(r.data.checks.map((c) => [`${c.panel}/${c.key}`, c])))
    requestAnimationFrame(() => document.querySelector('[data-pbq-result]')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }))
  }
  const doSolution = async () => {
    setAsk(null); setBusy(true); setErr('')
    const r = await Q.solution(id, answers)
    setBusy(false)
    if (!r.ok) return fail(r)
    setSol(r.data); setShowSol(true)
  }
  const doReset = () => {
    setAsk(null); dirty.current = null
    void Q.save(id, null)
    setAnswers({}); setMarks({}); setResult(null); setSol(null); setShowSol(false); setRound((x) => x + 1)
  }
  return (
    <div className="flex flex-col gap-4 pb-20" data-pbq-run={id}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Button variant="ghost" size="sm" onClick={() => go(Q.PBQ_PATH)}><ArrowLeft />{T('Wszystkie zadania', 'All tasks')}</Button>
        <div className="flex flex-wrap items-center gap-1">
          <ExamButton id={id} label={T('W warunkach egzaminu', 'Under exam conditions')} />
          <LangSwitch pbq />
        </div>
      </div>
      <Card>
        <CardHeader>
          <CardTitle className="text-lg"><h1>{lang === 'en' ? s.title : s.titlePl}</h1></CardTitle>
          <CardDescription className="flex flex-wrap items-center gap-2 text-xs"><Clock className="size-3" />{T(`ok. ${s.minutes} min · SY0-801 cel ${s.objectives.join(', ')} · moduły ${s.modules.join(', ')}`, `approx. ${s.minutes} min · SY0-801 objective ${s.objectives.join(', ')} · modules ${s.modules.join(', ')}`)}</CardDescription>
        </CardHeader>
        <CardContent><Md text={s.brief[lang]} /></CardContent>
      </Card>
      {sol && (
        <div className="flex gap-1" role="group" aria-label={T('Widok', 'View')}>
          <Button size="sm" variant={showSol ? 'ghost' : 'secondary'} onClick={() => setShowSol(false)} data-pbq-mine="">{T('Moja odpowiedź', 'My answer')}</Button>
          <Button size="sm" variant={showSol ? 'secondary' : 'ghost'} onClick={() => setShowSol(true)}>{T('Rozwiązanie', 'Solution')}</Button>
        </div>
      )}
      <div className="grid gap-4 lg:grid-cols-2" key={round}>
        {s.panels.map((p) => {
          const solved = showSol && sol && p.type !== 'terminal'
          const own = Object.fromEntries(Object.entries(marks).filter(([k]) => k.startsWith(p.id + '/')).map(([k, v]) => [k.slice(p.id.length + 1), v]))
          const props = { lang, value: solved ? sol.answers[p.id] : answers[p.id], onChange: (v: unknown, key?: string) => change(p.id, v, key), marks: solved ? {} : own, locked: Boolean(solved) }
          return (
            <Card key={p.id} className={cn('min-w-0', p.wide && 'lg:col-span-2')} data-panel={p.id}>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">{p.type === 'terminal' && <TerminalSquare className="size-4" />}{tx(p.title, lang)}</CardTitle>
                {p.note && <CardDescription>{tx(p.note, lang)}</CardDescription>}
                {p.hint && <CardDescription>{tx(p.hint, lang)}</CardDescription>}
              </CardHeader>
              <CardContent className="min-w-0">
                <PanelBody p={p} {...props} />
              </CardContent>
            </Card>
          )
        })}
      </div>
      {result && !showSol && (
        <Card data-pbq-result="" className={cn('border', BAND_CLASS[band(result.score / result.max)])}>
          <CardHeader><CardTitle>{T(`Wynik: ${result.score} z ${result.max}`, `Score: ${result.score} of ${result.max}`)} ({Math.round((result.score / result.max) * 100)}%)</CardTitle>
            <CardDescription>{result.score === result.max ? T('Wszystko się zgadza. Zajrzyj do omówienia, żeby porównać tok myślenia.', 'Everything is correct. Open the explanation to compare your reasoning.') : T('Elementy zaznaczone na czerwono wymagają poprawy. Możesz je zmienić i sprawdzić jeszcze raz.', 'The items marked in red need fixing. You can change them and check again.')}</CardDescription>
          </CardHeader>
        </Card>
      )}
      {showSol && sol && (
        <Card data-pbq-solution="">
          <CardHeader><CardTitle className="flex items-center gap-2"><Lightbulb className="size-5" />{T('Omówienie', 'Explanation')}</CardTitle></CardHeader>
          <CardContent className="flex flex-col gap-4">
            <Md text={tx(sol.explain, lang)} />
            <CheckList checks={sol.checks} lang={lang} />
          </CardContent>
        </Card>
      )}
      {err && <p className="text-sm text-destructive" role="alert">{err}</p>}
      <div className="sticky bottom-0 z-20 -mx-4 flex flex-wrap items-center gap-2 border-t bg-background/95 px-4 py-3 backdrop-blur">
        <Button onClick={() => void doCheck()} disabled={busy || showSol} data-pbq-check="">{busy ? <Loader2 className="animate-spin" /> : <CheckCircle2 />}{T('Sprawdź', 'Check')}</Button>
        <Button variant="outline" disabled={busy || !checked} title={checked ? undefined : T('Najpierw sprawdź własne rozwiązanie', 'Check your own solution first')} onClick={() => (d.progress?.seen || sol || (result && result.score === result.max) ? void doSolution() : setAsk('solution'))} data-pbq-solve=""><Eye />{T('Pokaż rozwiązanie', 'Show solution')}</Button>
        <Button variant="ghost" onClick={() => setAsk('reset')} data-pbq-reset=""><RotateCcw />Reset</Button>
        {d.next && <Button variant="ghost" className="ml-auto" onClick={() => go(`${Q.PBQ_PATH}/${d.next}`)}>{T('Następne', 'Next')}<ArrowRight /></Button>}
      </div>
      <AlertDialog open={ask !== null} onOpenChange={(o) => !o && setAsk(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{ask === 'reset' ? T('Zacząć od nowa?', 'Start over?') : T('Pokazać rozwiązanie?', 'Show the solution?')}</AlertDialogTitle>
            <AlertDialogDescription>{ask === 'reset' ? T('Reset kasuje wszystkie odpowiedzi w tym zadaniu, także zmiany w terminalu.', 'Reset clears all your answers in this task, including the changes in the terminal.') : T('Twój najlepszy wynik zostanie taki, jaki jest teraz. Kolejne próby nie będą go już podnosić.', 'Your best score stays as it is now. Later attempts will no longer raise it.')}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter><AlertDialogCancel>{T('Anuluj', 'Cancel')}</AlertDialogCancel><AlertDialogAction data-pbq-confirm="" onClick={() => (ask === 'reset' ? doReset() : void doSolution())}>{ask === 'reset' ? T('Wyczyść', 'Clear') : T('Pokaż', 'Show')}</AlertDialogAction></AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}

const list = (x: Q.Check['want']) => (Array.isArray(x) ? x : x === undefined ? [] : [x])
/** Every element with the right answer and the reason; in an exam report also what the student chose. */
export function CheckList({ checks, lang, got }: { checks: Check[]; lang: Lang; got?: boolean }) {
  return (
    <ul className="flex flex-col divide-y">
      {checks.map((c) => {
        const want = list(c.want)
        const flows = want.some((w) => typeof w === 'string' && / (blocked|passes), should /.test(w)) // firewall: the traffic that goes wrong
        return (
          <li key={c.panel + c.key} className="flex gap-2 py-2.5 text-sm"><span className="pt-0.5"><Mark c={c} /></span>
            <div className="min-w-0">
              <p><span className="font-medium">{tx(c.label, lang)}{c.sub ? ` (${c.sub})` : ''}</span>{want.length > 0 && !flows && <span>: {want.map((w, i) => <code key={i} className="mr-1 rounded bg-muted px-1 py-0.5 font-mono text-xs break-words">{tx(w, lang)}</code>)}</span>}</p>
              {got && !c.ok && list(c.got).length > 0 && <p className="text-destructive">{lang === 'en' ? 'Your answer' : 'Twoja odpowiedź'}: {list(c.got).map((g) => tx(g, lang)).join(', ')}</p>}
              <p className="text-muted-foreground">{tx(c.why, lang)}</p>
              {flows && <ul className="mt-1 font-mono text-xs text-destructive">{want.map((w, i) => <li key={i}>{tx(w, lang)}</li>)}</ul>}
            </div>
          </li>
        )
      })}
    </ul>
  )
}

// ---------------------------------------------------------------- panels
type BodyProps = { p: Panel; lang: Lang; value: unknown; onChange: (v: unknown, key?: string) => void; marks: Marks; locked: boolean; only?: Q.ExamTab; exam?: boolean }
/** The content of one panel, whole (training) or only a part of it in a device window (exam view). */
export function PanelBody({ p, value, only, exam, ...rest }: BodyProps) {
  const x = { ...rest, value: (value ?? (p.type === 'rules' ? p.start : {})) as Answers }
  switch (p.type) {
    case 'doc': return <Md text={tx(p.body, rest.lang)} className="overflow-x-auto" />
    case 'logs': return <Logs p={only?.match ? { ...p, rows: p.rows.filter((r) => r.join(' ').includes(only.match!)) } : p} />
    case 'form': {
      const part = only?.group || only?.fields
      return <Form p={part ? { ...p, device: undefined, groups: undefined, fields: p.fields.filter((f) => (only.fields ? only.fields.includes(f.key) : f.group === only.group)) } : p} {...x} />
    }
    case 'grid': return <Grid p={only?.rows ? { ...p, rows: p.rows.filter((r) => only.rows!.includes(r.key)) } : p} {...x} />
    case 'order': return <Order p={p} {...x} />
    case 'place': return <Place p={p} {...x} />
    case 'rules': return <Rules p={p} {...x} tester={!exam} />
    case 'terminal': return <Terminals p={only?.host ? { ...p, hosts: p.hosts.filter((h) => h.id === only.host) } : p} {...x} />
  }
}

function Select({ label, options, value, onChange, locked, mark, name }: { label: string; options: Opt[]; value?: string; onChange: (v: string) => void; locked: boolean; mark?: Check; name: string }) {
  return (
    <select aria-label={label} data-field={name} className={cn(SELECT, tone(mark))} value={value ?? ''} disabled={locked} onChange={(e) => onChange(e.target.value)}>
      <option value="" disabled>Select...</option>
      {options.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
    </select>
  )
}

function Logs({ p }: { p: PanelOf<'logs'> }) {
  const [f, setF] = useState('')
  const rows = p.rows.filter((r) => r.join(' ').toLowerCase().includes(f.toLowerCase()))
  return (
    <div className="flex flex-col gap-2">
      {p.rows.length > 6 && <Input placeholder="Filter..." aria-label="Filter" value={f} onChange={(e) => setF(e.target.value)} className="max-w-xs" />}
      <div className="max-h-96 overflow-auto rounded-lg border">
        <table className="w-full font-mono text-xs"><thead className="sticky top-0 bg-muted text-left"><tr>{p.columns.map((c) => <th key={c} className="px-2 py-1.5 font-medium whitespace-nowrap">{c}</th>)}</tr></thead>
          <tbody>{rows.map((r, i) => <tr key={i} className="border-t align-top">{r.map((c, j) => <td key={j} className={cn('px-2 py-1.5', c.length > 40 ? 'min-w-64 break-all' : 'whitespace-nowrap')}>{c}</td>)}</tr>)}</tbody></table>
      </div>
    </div>
  )
}

function Form({ p, lang, value, onChange, marks, locked }: PanelProps<'form'>) {
  const field = (f: Q.Field) => {
    const v = value[f.key] ?? f.start, label = tx(f.label, lang), m = marks[f.key]
    const set = (x: unknown) => onChange({ ...value, [f.key]: x }, f.key)
    return (
      <div key={f.key} className="flex flex-col gap-1">
        <span className="flex items-center justify-between gap-2 text-sm">{label}<Mark c={m} /></span>
        {f.kind === 'select' ? <Select name={f.key} label={label} options={f.options!} value={v} onChange={set} locked={locked} mark={m} />
          : f.kind === 'text' ? <Input aria-label={label} data-field={f.key} value={v ?? ''} placeholder={f.placeholder} disabled={locked} className={cn('font-mono', tone(m))} autoComplete="off" spellCheck={false} onChange={(e) => set(e.target.value)} />
            : <div className={cn('flex flex-col gap-1 rounded-lg border p-2', tone(m))}>{f.options!.map((o) => {
              const on = ((v as string[]) ?? []).includes(o.id)
              return <label key={o.id} className="flex items-start gap-2 text-sm"><input type="checkbox" className="mt-1 accent-primary" data-field={`${f.key}.${o.id}`} checked={on} disabled={locked} onChange={() => set(on ? (v as string[]).filter((x) => x !== o.id) : [...((v as string[]) ?? []), o.id])} /><span className="min-w-0 break-words">{o.label}</span></label>
            })}</div>}
      </div>
    )
  }
  const body = p.groups
    ? <div className={cn('grid gap-5', p.groups.length === 3 ? 'md:grid-cols-3' : 'md:grid-cols-2')}>{p.groups.map((g) => <fieldset key={g.id} className="flex min-w-0 flex-col gap-3"><legend className="mb-3 w-full border-b pb-1 font-mono text-xs font-medium">{g.label}</legend>{p.fields.filter((f) => f.group === g.id).map(field)}</fieldset>)}</div>
    : <div className={cn('grid gap-3', p.wide && 'md:grid-cols-2')}>{p.fields.map(field)}</div>
  if (!p.device) return body
  return <div className="overflow-hidden rounded-lg border"><div className="flex items-center gap-2 border-b bg-muted px-3 py-1.5 font-mono text-xs"><Server className="size-3.5" />{p.device}</div><div className="p-4">{body}</div></div>
}

function Grid({ p, lang, value, onChange, marks, locked }: PanelProps<'grid'>) {
  return (
    <div className="overflow-x-auto"><table className="w-full text-sm"><thead><tr className="border-b text-left">{p.head.map((h, i) => <th key={i} className="py-2 pr-3 font-medium">{tx(h, lang)}</th>)}{p.cols.map((c) => <th key={c.key} className="py-2 pr-2 font-medium">{c.label}</th>)}</tr></thead>
      <tbody>{p.rows.map((r) => <tr key={r.key} className="border-b last:border-0">{r.cells.map((c, i) => <td key={i} className="py-2 pr-3">{tx(c, lang)}</td>)}
        {p.cols.map((c) => <td key={c.key} className="min-w-40 py-2 pr-2"><Select name={`${r.key}.${c.key}`} label={`${tx(r.cells[0], lang)}: ${c.label}`} options={c.options} value={value[r.key]?.[c.key]} locked={locked} mark={marks[`${r.key}.${c.key}`]} onChange={(v) => onChange({ ...value, [r.key]: { ...value[r.key], [c.key]: v } }, `${r.key}.${c.key}`)} /></td>)}</tr>)}</tbody></table></div>
  )
}

function Order({ p, lang, value, onChange, marks, locked }: PanelProps<'order'>) {
  const [drag, setDrag] = useState<number | null>(null)
  const started = Object.keys(value).length > 0
  const ids: string[] = started ? p.items.map((_, i) => value[String(i)]) : p.items.map((i) => i.id)
  const move = (a: number, b: number) => {
    if (b < 0 || b >= ids.length || a === b || locked) return
    const n = ids.slice()
    n.splice(b, 0, ...n.splice(a, 1))
    onChange(Object.fromEntries(n.map((x, i) => [String(i), x])))
  }
  return (
    <ol className="flex flex-col gap-1.5">{ids.map((x, i) => {
      const label = tx(p.items.find((y) => y.id === x)?.label, lang)
      return (
        <li key={x} data-order={x} draggable={!locked} onDragStart={(e) => { setDrag(i); e.dataTransfer.setData('text/plain', x) }} onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); if (drag !== null) move(drag, i); setDrag(null) }}
          className={cn('flex cursor-grab items-center gap-2 rounded-lg border bg-background px-2 py-1.5 text-sm', tone(marks[String(i)]), locked && 'cursor-default')}>
          <span className="w-5 text-center text-muted-foreground tabular-nums">{i + 1}</span><span className="flex-1">{label}</span><Mark c={marks[String(i)]} />
          {!locked && <><Button size="icon-xs" variant="ghost" aria-label={`${lang === "en" ? "Move up" : "Wyżej"}: ${label}`} data-up="" disabled={i === 0} onClick={() => move(i, i - 1)}><ArrowUp /></Button><Button size="icon-xs" variant="ghost" aria-label={`${lang === "en" ? "Move down" : "Niżej"}: ${label}`} disabled={i === ids.length - 1} onClick={() => move(i, i + 1)}><ArrowDown /></Button></>}
        </li>
      )
    })}</ol>
  )
}

const keyClick = (e: React.KeyboardEvent<HTMLElement>) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.currentTarget.click() } }

function Place({ p, lang, value, onChange, marks, locked }: PanelProps<'place'>) {
  const [held, setHeld] = useState<string | null>(null)
  const at = useMemo(() => new Map([...p.nodes, ...p.slots].map((n) => [n.id, n])), [p])
  const put = (slot: string, token: string | null) => {
    if (locked) return
    const n = Object.fromEntries(Object.entries(value).filter(([k, v]) => k !== slot && v !== token))
    if (token) n[slot] = token
    onChange(n, slot)
    setHeld(null)
  }
  const name = (t?: string) => p.tokens.find((x) => x.id === t)?.label
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap gap-2" onDragOver={(e) => e.preventDefault()}>{p.tokens.map((t) => {
        const used = Object.values(value).includes(t.id)
        return <div key={t.id} role="button" tabIndex={locked ? -1 : 0} onKeyDown={keyClick} data-token={t.id} aria-disabled={locked} draggable={!locked} aria-pressed={held === t.id} onDragStart={(e) => e.dataTransfer.setData('text/plain', t.id)} onClick={() => !locked && setHeld(held === t.id ? null : t.id)} className={cn('cursor-grab select-none rounded-lg border bg-background px-3 py-1.5 text-sm font-medium', held === t.id && 'ring-2 ring-primary', used && 'opacity-40')}>{t.label}</div>
      })}</div>
      <div className="overflow-x-auto rounded-lg border bg-muted/30"><div className="relative h-[34rem] min-w-[52rem]">
        {p.zones.map((z) => <div key={z.label} className="absolute rounded-lg border border-dashed border-foreground/25 bg-background/60 px-2 py-1 text-xs text-muted-foreground" style={{ left: `${z.x}%`, top: `${z.y}%`, width: `${z.w}%`, height: `${z.h}%` }}>{z.label}</div>)}
        <svg className="absolute inset-0 size-full text-foreground/40" aria-hidden="true">{p.links.map(([a, b, kind], i) => { const m = at.get(a)!, n = at.get(b)!; return <line key={i} x1={`${m.x}%`} y1={`${m.y}%`} x2={`${n.x}%`} y2={`${n.y}%`} stroke="currentColor" strokeWidth="1.5" strokeDasharray={kind ? '5 4' : undefined} /> })}</svg>
        {p.nodes.map((n) => <div key={n.id} className="absolute -translate-1/2 rounded-lg border bg-card px-2.5 py-1.5 text-center text-xs font-medium shadow-sm" style={{ left: `${n.x}%`, top: `${n.y}%` }}>{n.label}</div>)}
        {p.slots.map((s) => {
          const v = value[s.id] as string | undefined
          return <div key={s.id} role="button" tabIndex={locked ? -1 : 0} onKeyDown={keyClick} data-slot-id={s.id} aria-disabled={locked} draggable={Boolean(v) && !locked} onDragStart={(e) => { if (v) e.dataTransfer.setData('text/plain', v) }} onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); const t = e.dataTransfer.getData('text/plain'); if (name(t)) put(s.id, t) }} onClick={() => put(s.id, held)}
            className="absolute w-36 -translate-1/2 cursor-pointer rounded-lg bg-background text-center select-none" style={{ left: `${s.x}%`, top: `${s.y}%` }}><span className={cn('flex flex-col items-center gap-0.5 rounded-lg border-2 border-dashed border-primary/50 px-2 py-1.5 text-xs', v && 'border-solid', held && 'ring-2 ring-primary/40', tone(marks[s.id]))}>
            <span className="text-[11px] leading-tight text-muted-foreground">{tx(s.label, lang)}</span><span className="text-sm font-semibold">{name(v) ?? '?'}</span></span></div>
        })}
      </div></div>
    </div>
  )
}

function Rules({ p, lang, value, onChange, marks, locked, tester }: PanelProps<'rules'> & { tester: boolean }) {
  const rules = (Array.isArray(value) ? value : p.start) as Rule[]
  const [t, setT] = useState({ src: '198.51.100.77', dst: '172.16.10.10', svc: 'https' })
  const [hit, setHit] = useState<{ action: string; rule: number } | string | null>(null)
  const set = (n: Rule[]) => { onChange(n); setHit(null) }
  const edit = (i: number, k: keyof Rule, v: string) => set(rules.map((r, j) => (j === i ? { ...r, [k]: v } : r)))
  const swap = (i: number, j: number) => { const n = rules.slice(); [n[i], n[j]] = [n[j], n[i]]; set(n) }
  const objs = Object.entries(p.objects).map(([id, o]) => ({ id, label: o.label })), svcs = Object.entries(p.services).map(([id, o]) => ({ id, label: o.label }))
  const test = () => {
    const ok = (ip: string) => /^(\d{1,3}\.){3}\d{1,3}$/.test(ip) && ip.split('.').every((x) => Number(x) < 256)
    const s = p.services[t.svc]
    setHit(ok(t.src) && ok(t.dst) ? Q.evaluate(p, rules, { src: t.src, dst: t.dst, proto: s.proto!, port: s.port ?? s.ports?.[0] ?? 0 }) : lang === 'en' ? 'Enter valid IPv4 addresses.' : 'Wpisz poprawne adresy IPv4.')
  }
  return (
    <div className="flex flex-col gap-4">
      <div className="overflow-x-auto"><table className="w-full min-w-[46rem] text-sm"><thead><tr className="border-b text-left">{['#', '', 'Action', 'Source', 'Destination', 'Service'].map((h, i) => <th key={i} className="py-2 pr-2 font-medium">{h}</th>)}</tr></thead>
        <tbody>{rules.map((r, i) => <tr key={i} data-rule={i} className={cn('border-b', typeof hit === 'object' && hit?.rule === i && 'bg-sky-500/15')}><td className="w-8 text-muted-foreground">{i + 1}</td>
          <td className="whitespace-nowrap pr-1">{!locked && <><Button size="icon-sm" variant="ghost" aria-label={`Move rule ${i + 1} up`} disabled={i === 0} onClick={() => swap(i, i - 1)}><ArrowUp /></Button><Button size="icon-sm" variant="ghost" aria-label={`Move rule ${i + 1} down`} disabled={i === rules.length - 1} onClick={() => swap(i, i + 1)}><ArrowDown /></Button><Button size="icon-sm" variant="ghost" aria-label={`Delete rule ${i + 1}`} onClick={() => set(rules.filter((_, j) => j !== i))}><Trash2 /></Button></>}</td>
          {([['action', [{ id: 'allow', label: 'Allow' }, { id: 'deny', label: 'Deny' }]], ['src', objs], ['dst', objs], ['svc', svcs]] as [keyof Rule, Opt[]][]).map(([k, o]) => <td key={k} className="py-1.5 pr-2"><Select name={`${i}.${k}`} label={`Rule ${i + 1} ${k}`} options={o} value={r[k]} locked={locked} onChange={(v) => edit(i, k, v)} /></td>)}</tr>)}
          <tr className={cn('text-muted-foreground', typeof hit === 'object' && hit?.rule === -1 && 'bg-sky-500/15')}><td /><td /><td className="py-2" colSpan={4}>Implicit deny</td></tr></tbody></table></div>
      {!locked && <Button variant="outline" size="sm" className="w-fit" data-rule-add="" disabled={rules.length >= 20} onClick={() => set([...rules, { action: 'allow', src: '', dst: '', svc: '' }])}><Plus />Add rule</Button>}
      {tester && <div className="flex flex-wrap items-end gap-2 rounded-lg border p-3 text-sm">
        <label className="flex flex-col gap-1">Source IP<Input className="w-36 font-mono" value={t.src} onChange={(e) => setT({ ...t, src: e.target.value.trim() })} /></label>
        <label className="flex flex-col gap-1">Destination IP<Input className="w-36 font-mono" value={t.dst} onChange={(e) => setT({ ...t, dst: e.target.value.trim() })} /></label>
        <div className="flex w-40 flex-col gap-1">Service<Select name="test.svc" label="Test service" options={svcs.filter((s) => s.id !== 'any')} value={t.svc} locked={false} onChange={(svc) => setT({ ...t, svc })} /></div>
        <Button variant="secondary" onClick={test} data-rule-test="">Test a connection</Button>
        {hit && <span role="status" className="py-1.5">{typeof hit === 'string' ? hit : `${hit.action === 'allow' ? 'Allowed' : 'Blocked'} by ${hit.rule < 0 ? 'implicit deny' : `rule ${hit.rule + 1}`}`}</span>}
      </div>}
      <Tasks marks={marks} lang={lang} />
    </div>
  )
}
const Tasks = ({ marks, lang }: { marks: Marks; lang: Lang }) => Object.keys(marks).length > 0 && <ul className="grid gap-1 text-sm sm:grid-cols-2">{Object.values(marks).map((c) => <li key={c.key} className="flex items-center gap-2"><Mark c={c} />{tx(c.label, lang)}</li>)}</ul>

function Terminals({ p, lang, value, onChange, marks }: PanelProps<'terminal'>) {
  const [cur, setCur] = useState(p.hosts[0].id)
  const latest = useRef(value)
  useEffect(() => { latest.current = value }, [value])
  return (
    <div className="flex flex-col gap-3">
      {p.hosts.length > 1 && <div className="flex flex-wrap gap-2">{p.hosts.map((h) => <button key={h.id} type="button" data-host={h.id} aria-pressed={cur === h.id} onClick={() => setCur(h.id)} className={cn('flex items-center gap-2 rounded-lg border bg-background px-3 py-2 text-left text-sm', cur === h.id && 'ring-2 ring-primary')}><Server className="size-4 text-muted-foreground" /><span><span className="block font-medium">{h.name}</span><span className="block font-mono text-xs text-muted-foreground">{h.ip}</span></span></button>)}</div>}
      {p.hosts.map((h) => <Term key={h.id} host={h} hidden={h.id !== cur} delta={value[h.id]} onDelta={(d) => { const n = { ...latest.current, [h.id]: d }; latest.current = n; if (p.hasTasks) onChange(n) }} />)}
      <Tasks marks={marks} lang={lang} />
    </div>
  )
}

function Term({ host, hidden, delta, onDelta }: { host: Q.PanelOf<'terminal'>['hosts'][number]; hidden: boolean; delta?: Delta; onDelta: (d: Delta) => void }) {
  const [sh] = useState(() => new Shell(host, delta))
  const [out, setOut] = useState<string[]>([])
  const [line, setLine] = useState('')
  const [back, setBack] = useState(0)
  const box = useRef<HTMLDivElement>(null)
  const input = useRef<HTMLInputElement>(null)
  useEffect(() => { if (box.current) box.current.scrollTop = box.current.scrollHeight }, [out, hidden])
  const enter = () => {
    const prompt = sh.prompt, r = sh.run(line, onDelta)
    setOut((o) => (r === '\f' ? [] : [...o, prompt + line + (r ? '\n' + r : '')].slice(-200)))
    setLine(''); setBack(0)
  }
  return (
    <div ref={box} hidden={hidden} data-term={host.id} onClick={() => { if (!window.getSelection()?.toString()) input.current?.focus({ preventScroll: true }) }} className="h-96 cursor-text overflow-auto rounded-lg border border-zinc-700 bg-zinc-950 p-3 font-mono text-xs leading-5 text-zinc-200">
      <p className="text-zinc-500">{host.os === 'windows' ? 'Microsoft Windows [Version 10.0.22631]' : 'Ubuntu 24.04 LTS'} (simulation, type help)</p>
      {out.map((o, i) => <pre key={i} className="font-mono break-words whitespace-pre-wrap">{o}</pre>)}
      <div className="flex"><span className="shrink-0 whitespace-pre text-emerald-400">{sh.prompt}</span>
        <input ref={input} value={line} aria-label={`Terminal ${host.name}`} autoComplete="off" autoCapitalize="off" spellCheck={false} className="min-w-0 flex-1 bg-transparent outline-none" onChange={(e) => setLine(e.target.value)} onKeyDown={(e) => {
          if (e.key === 'Enter') enter()
          else if (e.key === 'Tab' && line) { e.preventDefault(); setLine(sh.complete(line)) }
          else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); const n = Math.max(0, Math.min(sh.history.length, back + (e.key === 'ArrowUp' ? 1 : -1))); setBack(n); setLine(n ? sh.history[sh.history.length - n] : '') }
          else if (e.key === 'l' && e.ctrlKey) { e.preventDefault(); setOut([]) }
        }} /></div>
    </div>
  )
}
