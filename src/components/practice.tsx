import { useCallback, useEffect, useRef, useState } from 'react'
import {
  ArrowLeft, ArrowRight, BarChart3, BookOpen, CheckCircle2, ChevronDown, ChevronRight, Clock, Dumbbell, Eye, Flag, GraduationCap, History,
  ListChecks, Loader2, Play, RotateCcw, Repeat, Target, TerminalSquare, Timer as TimerIcon, Trash2, XCircle, Zap,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card'
import { Progress } from '@/components/ui/progress'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { CheckList, Md, PbqView } from '@/components/pbq'
import { LangSwitch } from '@/components/lang-switch'
import { PbqExam } from '@/components/pbq-exam'
import { Choice, Justification, Option } from '@/components/question'
import { optState } from '@/lib/options'
import { cn } from '@/lib/utils'
import { go } from '@/lib/nav'
import * as P from '@/lib/practice'
import { tx, type Answers } from '@/lib/pbq'
import { useLang } from '@/lib/lang'
import type { FeedbackMode, Item, Mode, Report as ReportT, Session, Stats, Status } from '@/lib/practice'

const PATH = P.PRACTICE_PATH
const TICK_MS = 15_000
/** The UI language and a picker of the Polish or English text. */
const useT = () => {
  const lang = useLang()
  return { lang, T: (pl: string, en: string) => (lang === 'en' ? en : pl) }
}

/** /cwiczenia, /cwiczenia/sesja, /cwiczenia/raport/<id>, /cwiczenia/statystyki. */
export function PracticeView({ route }: { route: string }) {
  const sub = route.slice(PATH.length).replace(/^\//, '')
  const lang = useLang()
  useEffect(() => {
    document.title = lang === 'en' ? 'Practice' : 'Ćwiczenia'
  }, [sub, lang])
  if (sub === 'pbq' || sub.startsWith('pbq/')) return <PbqView sub={decodeURIComponent(sub.slice(4))} />
  if (sub === 'sesja') return <SessionPage />
  if (sub.startsWith('raport/')) return <ReportPage id={decodeURIComponent(sub.slice('raport/'.length))} />
  if (sub === 'statystyki') return <StatsPage />
  return <Home />
}

function Back({ to = PATH, label }: { to?: string; label?: string }) {
  const { T } = useT()
  return (
    <Button variant="ghost" size="sm" className="w-fit" onClick={() => go(to)}>
      <ArrowLeft />
      {label ?? T('Ćwiczenia', 'Practice')}
    </Button>
  )
}
function Spinner() {
  const { T } = useT()
  return (
    <div className="flex justify-center py-16">
      <Loader2 className="size-6 animate-spin text-muted-foreground" aria-label={T('Ładowanie', 'Loading')} />
    </div>
  )
}
function Notice({ title, text, action }: { title: string; text?: string; action?: React.ReactNode }) {
  return (
    <Card data-practice-notice="">
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        {text && <CardDescription>{text}</CardDescription>}
      </CardHeader>
      {action && <CardFooter>{action}</CardFooter>}
    </Card>
  )
}

/** A thin bar 0–100 % with an optional mark (the pass line). */
function Bar({ value, mark, tone }: { value: number | null; mark?: number; tone?: 'good' | 'bad' | 'mid' }) {
  const v = value == null ? 0 : Math.max(0, Math.min(1, value))
  const t = tone ?? (value == null ? 'mid' : value >= 0.8 ? 'good' : value < 0.6 ? 'bad' : 'mid')
  return (
    <div className="relative h-2 w-full overflow-hidden rounded-full bg-muted">
      <div className={cn('h-full rounded-full', t === 'good' ? 'bg-emerald-600' : t === 'bad' ? 'bg-destructive' : 'bg-amber-500')} style={{ width: `${v * 100}%` }} />
      {mark != null && <div className="absolute top-0 h-full w-0.5 bg-foreground/60" style={{ left: `${mark * 100}%` }} />}
    </div>
  )
}

// ---------------------------------------------------------------- home: modes
const MODES: { mode: Mode; icon: React.ReactNode; title: string; text: string; en: [string, string] }[] = [
  { mode: 'quick', icon: <Zap />, title: 'Szybka dziesiątka', text: '10 losowych pytań, najpierw te, których jeszcze nie było.', en: ['Quick ten', '10 random questions, the ones you have not seen yet come first.'] },
  { mode: 'custom', icon: <BookOpen />, title: 'Wg modułu / lekcji', text: 'Wybierz moduły albo lekcje i liczbę pytań.', en: ['By module / lesson', 'Choose modules or lessons and the number of questions.'] },
  { mode: 'exam', icon: <GraduationCap />, title: 'Symulacja egzaminu', text: '90 pytań, 90 minut, wagi domen jak na egzaminie, wynik 100–900 na końcu.', en: ['Exam simulation', '90 questions, 90 minutes, domain weights as on the exam, a 100–900 score at the end.'] },
  { mode: 'mistakes', icon: <RotateCcw />, title: 'Moje błędy', text: 'Tylko pytania, na które ostatnio odpowiedziałeś źle.', en: ['My mistakes', 'Only the questions you answered incorrectly last time.'] },
  { mode: 'review', icon: <Repeat />, title: 'Powtórki', text: 'Pytania wracają po 1, 3 i 7 dniach (system Leitnera) oraz oznaczone flagą.', en: ['Reviews', 'Questions come back after 1, 3 and 7 days (Leitner system), plus the ones you flagged.'] },
]

function Home() {
  const { lang, T } = useT()
  const [st, setSt] = useState<Status | null>(null)
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const [feedback, setFeedback] = useState<FeedbackMode>('learn')
  const [custom, setCustom] = useState(false)
  // "Wg modułu / lekcji": the picker is a dropdown under its button; outside click or Esc closes it
  const customRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!custom) return
    // bring the whole dropdown on screen (it opens near the bottom of the page)
    requestAnimationFrame(() => customRef.current?.querySelector('[data-practice-dropdown]')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }))
    const down = (e: MouseEvent) => customRef.current && !customRef.current.contains(e.target as Node) && setCustom(false)
    const key = (e: KeyboardEvent) => e.key === 'Escape' && setCustom(false)
    document.addEventListener('mousedown', down)
    document.addEventListener('keydown', key)
    return () => {
      document.removeEventListener('mousedown', down)
      document.removeEventListener('keydown', key)
    }
  }, [custom])
  const [confirm, setConfirm] = useState<P.StartOptions | null>(null)
  const load = useCallback(() => void P.status().then((r) => (r.ok && r.data ? setSt(r.data) : setErr(r.data?.message || (lang === 'en' ? 'Could not load the practice section.' : 'Nie udało się wczytać ćwiczeń.')))), [lang])
  useEffect(load, [load])
  const begin = async (o: P.StartOptions) => {
    setBusy(true)
    setErr('')
    const r = await P.start(o)
    setBusy(false)
    if (r.ok) return go(PATH + '/sesja')
    if (r.data.status === 'active') return setConfirm(o)
    setErr(r.data.message || T('Nie udało się rozpocząć.', 'Could not start the session.'))
  }
  if (!st) return err ? <Notice title={T('Ćwiczenia', 'Practice')} text={err} /> : <Spinner />
  const counts: Partial<Record<Mode, number>> = { mistakes: st.mistakes, review: st.due + st.flagged }
  return (
    <div className="practice-home flex flex-col gap-4" data-practice-home="">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h1 className="flex items-center gap-2 text-xl font-semibold">
            <Dumbbell className="size-5" />
            {T('Ćwiczenia', 'Practice')}
          </h1>
          <p className="text-sm text-muted-foreground">{T('Pytania w stylu egzaminu Security+ (SY0-801) do samodzielnej nauki. Wyniki zapisują się na tym komputerze.', 'Security+ (SY0-801) exam-style questions for self-study. Results are saved on this computer.')}</p>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <LangSwitch />
          <Button variant="outline" size="sm" onClick={() => go(PATH + '/statystyki')} data-practice-stats-link="">
            <BarChart3 />
            {T('Statystyki', 'Statistics')}
          </Button>
        </div>
      </div>
      <MyProgress />
      {st.active && (
        <Card className="border-primary/50" data-practice-active="">
          <CardHeader>
            <CardDescription>{T('Niedokończona sesja', 'Unfinished session')}</CardDescription>
            <CardTitle className="text-base">{st.active.title}</CardTitle>
            <CardDescription>
              {T('Odpowiedzi', 'Answered')}: {st.active.answered}/{st.active.total} · {T('czas', 'time')} {P.hms(st.active.elapsed)}
              {st.active.limit ? ` ${T('z', 'of')} ${P.hms(st.active.limit)}` : ''}
            </CardDescription>
          </CardHeader>
          <CardFooter className="gap-2">
            <Button onClick={() => go(PATH + '/sesja')} data-practice-resume="">
              <Play />
              {T('Wróć do sesji', 'Resume session')}
            </Button>
            <Button
              variant="ghost"
              onClick={async () => {
                await P.discard(st.active!.id)
                load()
              }}
            >
              <Trash2 />
              {T('Porzuć', 'Discard')}
            </Button>
          </CardFooter>
        </Card>
      )}
      <Card size="sm">
        <CardContent className="grid gap-3 sm:grid-cols-3">
          <div>
            <p className="text-xs text-muted-foreground">{T('Przerobione z puli', 'Covered from the pool')}</p>
            <p className="text-lg font-semibold" data-practice-coverage="">
              {st.seen}/{st.total}
            </p>
            <Bar value={st.total ? st.seen / st.total : 0} tone="mid" />
          </div>
          <div>
            <p className="text-xs text-muted-foreground">{T('Do poprawy', 'To improve')}</p>
            <p className="text-lg font-semibold">{st.mistakes}</p>
          </div>
          <div>
            <p className="text-xs text-muted-foreground">{T('Powtórki na dziś / oznaczone', 'Reviews due today / flagged')}</p>
            <p className="text-lg font-semibold">
              {st.due} / {st.flagged}
            </p>
          </div>
        </CardContent>
      </Card>
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span className="text-muted-foreground">{T('Odpowiedzi:', 'Answers:')}</span>
        <Choice
          name="feedback"
          value={feedback}
          onChange={(v) => setFeedback(v)}
          options={[
            { v: 'learn', label: T('Tryb nauki', 'Learning mode'), hint: T('od razu poprawna i uzasadnienie', 'correct answer and explanation right away') },
            { v: 'exam', label: T('Tryb egzaminu', 'Exam mode'), hint: T('wynik i odpowiedzi na końcu', 'score and answers at the end') },
          ]}
        />
      </div>
      {err && <p className="text-sm text-destructive">{err}</p>}
      <div className="grid gap-3 sm:grid-cols-2">
        {MODES.map((m) => {
          const n = counts[m.mode]
          const empty = n === 0
          const card = (
            <Card key={m.mode} className={cn('practice-mode h-full', m.mode === 'custom' && custom && 'ring-2 ring-primary')} data-mode={m.mode}>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base [&_svg]:size-4">
                  {m.icon}
                  {lang === 'en' ? m.en[0] : m.title}
                  {n != null && <Badge variant={n ? 'default' : 'secondary'}>{n}</Badge>}
                </CardTitle>
                <CardDescription>
                  {m.mode === 'exam'
                    ? T(
                        `${st.exam.questions} pytań, w tym ${st.exam.pbqs} zadania PBQ na początku, ${st.exam.minutes} minut, próg ${st.exam.pass}. Odpowiedzi i wynik dopiero na końcu.`,
                        `${st.exam.questions} questions, including ${st.exam.pbqs} PBQs at the start, ${st.exam.minutes} minutes, passing score ${st.exam.pass}. Answers and score only at the end.`,
                      )
                    : lang === 'en' ? m.en[1] : m.text}
                </CardDescription>
              </CardHeader>
              <CardFooter>
                <Button
                  disabled={busy || empty}
                  variant={m.mode === 'quick' ? 'default' : 'outline'}
                  data-start={m.mode}
                  aria-expanded={m.mode === 'custom' ? custom : undefined}
                  onClick={() => (m.mode === 'custom' ? setCustom(!custom) : void begin({ mode: m.mode, feedback }))}
                >
                  {m.mode === 'custom' ? custom ? <ChevronDown /> : <ChevronRight /> : <Play />}
                  {m.mode === 'custom' ? T('Wybierz', 'Choose') : empty ? T('Nic do zrobienia', 'Nothing to do') : 'Start'}
                </Button>
              </CardFooter>
            </Card>
          )
          if (m.mode !== 'custom') return card
          // the Card clips its content (overflow-hidden), so the dropdown hangs off a wrapper around it
          return (
            <div key={m.mode} ref={customRef} className={cn('relative', custom && 'z-30')}>
              {card}
              {custom && (
                <div className="absolute top-full right-0 left-0 z-30 mt-2 sm:left-auto sm:w-[min(44rem,calc(100vw-2rem))]" data-practice-dropdown="">
                  <CustomPicker st={st} busy={busy} onStart={(o) => void begin({ ...o, mode: 'custom', feedback })} />
                </div>
              )}
            </div>
          )
        })}
        <Card className="practice-mode h-full" data-mode="pbq">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base [&_svg]:size-4">
              <TerminalSquare />
              {T('Zadania praktyczne (PBQ)', 'Performance-based questions (PBQ)')}
            </CardTitle>
            <CardDescription>{T('Symulacje jak na egzaminie: terminal, reguły firewalla, konfiguracja urządzeń, analiza logów.', 'Exam-like simulations: terminal, firewall rules, device configuration, log analysis.')}</CardDescription>
          </CardHeader>
          <CardFooter>
            <Button variant="outline" data-start="pbq" onClick={() => go(PATH + '/pbq')}>
              <ChevronRight />
              {T('Wybierz zadanie', 'Choose a task')}
            </Button>
          </CardFooter>
        </Card>
      </div>
      <AlertDialog open={Boolean(confirm)} onOpenChange={(o) => !o && setConfirm(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{T('Masz niedokończoną sesję', 'You have an unfinished session')}</AlertDialogTitle>
            <AlertDialogDescription>{T('Nowa sesja zakończy poprzednią bez wyniku (odpowiedzi z trybu nauki zostają w statystykach).', 'A new session ends the previous one without a score (answers given in learning mode stay in your statistics).')}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => go(PATH + '/sesja')}>{T('Wróć do niej', 'Go back to it')}</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                const o = confirm!
                setConfirm(null)
                void begin({ ...o, discard: true })
              }}
            >
              {T('Zacznij nową', 'Start a new one')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}

function CustomPicker({ st, busy, onStart }: { st: Status; busy: boolean; onStart: (o: Omit<P.StartOptions, 'mode'>) => void }) {
  const { T } = useT()
  const [mods, setMods] = useState<string[]>([])
  const [lessons, setLessons] = useState<string[]>([])
  const [open, setOpen] = useState<string | null>(null)
  const [count, setCount] = useState<number>(20)
  const [onlyNew, setOnlyNew] = useState(false)
  const toggle = (list: string[], v: string) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v])
  const pool = st.modules.reduce((x, m) => x + (mods.includes(m.id) ? m.count : m.lessons.filter((l) => lessons.includes(l.id)).reduce((y, l) => y + l.count, 0)), 0)
  return (
    <Card data-practice-custom="" className="max-h-[min(75vh,44rem)] shadow-xl ring-foreground/20">
      <CardHeader>
        <CardTitle className="text-base">{T('Wybierz zakres', 'Choose the scope')}</CardTitle>
        <CardDescription>{T('Zaznacz cały moduł albo rozwiń go i wybierz lekcje.', 'Select a whole module, or expand it and choose lessons.')}</CardDescription>
      </CardHeader>
      <CardContent className="flex min-h-0 flex-col gap-3">
        <div className="flex min-h-0 flex-col divide-y overflow-y-auto rounded-lg border">
          {st.modules.map((m) => (
            <div key={m.id} className="px-3 py-2">
              <div className="flex items-center gap-2">
                <input type="checkbox" className="size-4 accent-primary" id={'pm-' + m.id} data-module={m.id} checked={mods.includes(m.id)} onChange={() => setMods(toggle(mods, m.id))} />
                <label htmlFor={'pm-' + m.id} className="min-w-0 flex-1 cursor-pointer text-sm">
                  <span className="font-medium">{P.modLabel(m.id)}</span> <span className="text-muted-foreground">· {m.title}</span>
                </label>
                <Badge variant="secondary">{m.count}</Badge>
                <Button variant="ghost" size="icon-sm" aria-label={T('Lekcje', 'Lessons')} onClick={() => setOpen(open === m.id ? null : m.id)}>
                  {open === m.id ? <ChevronDown /> : <ChevronRight />}
                </Button>
              </div>
              {open === m.id && (
                <div className="mt-2 ml-6 flex flex-col gap-1.5">
                  {m.lessons.map((l) => (
                    <label key={l.id} className="flex items-center gap-2 text-sm">
                      <input
                        type="checkbox"
                        className="size-4 accent-primary"
                        data-lesson={l.id}
                        disabled={mods.includes(m.id)}
                        checked={mods.includes(m.id) || lessons.includes(l.id)}
                        onChange={() => setLessons(toggle(lessons, l.id))}
                      />
                      <span>
                        {l.id} {l.title}
                      </span>
                      <span className="text-xs text-muted-foreground">({l.count})</span>
                    </label>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span className="w-24 text-muted-foreground">{T('Pytań', 'Questions')}</span>
          <Choice name="count" value={count} onChange={setCount} options={[10, 20, 30, 50, 200].map((v) => ({ v, label: v === 200 ? T('wszystkie', 'all') : String(v) }))} />
        </div>
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <label className="flex items-center gap-2">
            <input type="checkbox" className="size-4 accent-primary" checked={onlyNew} onChange={() => setOnlyNew(!onlyNew)} />
            {T('tylko nowe', 'only new')}
          </label>
        </div>
      </CardContent>
      <CardFooter className="justify-between gap-2">
        <span className="text-sm text-muted-foreground">{T(`W zakresie: ${pool} pytań`, `In scope: ${pool} questions`)}</span>
        <Button disabled={busy || !pool} data-start-custom="" onClick={() => onStart({ modules: mods, lessons, count, onlyNew })}>
          <Play />
          Start
        </Button>
      </CardFooter>
    </Card>
  )
}

// ---------------------------------------------------------------- the running session
function initialChoice(session: Session, index: number) {
  const item = session.items[index]
  return session.feedback === 'exam' && item.multi && item.choice ? item.choice : []
}
function SessionPage() {
  const { lang, T } = useT()
  const [s, setS] = useState<Session | null>(null)
  const [none, setNone] = useState(false)
  const [k, setK] = useState(0)
  const [picked, setPicked] = useState<number[]>([])
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [finishAsk, setFinishAsk] = useState(false)
  const [elapsed, setElapsed] = useState(0)
  const [showList, setShowList] = useState(false)
  const base = useRef({ at: 0, elapsed: 0 })
  const kRef = useRef(0)
  useEffect(() => {
    kRef.current = k
  }, [k])

  // loaded again when the language changes: the same session in the other language, on the same question
  const loaded = useRef(false)
  useEffect(() => {
    void P.session().then((r) => {
      const x = r.data?.session as Session | null
      if (!x) return setNone(true)
      if (x.finishedAt) return go(`${PATH}/raport/${x.id}`)
      setS(x)
      if (!loaded.current) {
        const pos = Math.min(x.pos || 0, x.items.length - 1)
        setK(pos)
        setPicked(initialChoice(x, pos))
      }
      loaded.current = true
      base.current = { at: Date.now(), elapsed: x.elapsed }
      setElapsed(x.elapsed)
    })
  }, [lang])
  // the clock on screen (between ticks) and the tick to the server every 15 s while the page is visible
  useEffect(() => {
    if (!s) return
    const id = window.setInterval(() => {
      if (document.visibilityState === 'visible') setElapsed(base.current.elapsed + Math.floor((Date.now() - base.current.at) / 1000))
    }, 1000)
    const tk = window.setInterval(() => {
      if (document.visibilityState !== 'visible') return
      void P.tick(s.id, kRef.current).then((r) => {
        if (!r.ok) return
        base.current = { at: Date.now(), elapsed: r.data.elapsed }
        if (r.data.finished) go(`${PATH}/raport/${s.id}`)
      })
    }, TICK_MS)
    const onVis = () => {
      if (document.visibilityState === 'visible') {
        // back from another tab: the server did not count the gap (> 45 s), so the clock continues from the last tick
        void P.tick(s.id, kRef.current).then((r) => r.ok && (base.current = { at: Date.now(), elapsed: r.data.elapsed }))
      }
    }
    document.addEventListener('visibilitychange', onVis)
    return () => {
      window.clearInterval(id)
      window.clearInterval(tk)
      document.removeEventListener('visibilitychange', onVis)
    }
  }, [s?.id]) // eslint-disable-line react-hooks/exhaustive-deps

  const item = s?.items[k]
  const learn = s?.feedback === 'learn'
  const locked = Boolean(learn && item?.choice)
  const send = async (choice: number[]) => {
    if (!s || !item) return
    setBusy(true)
    const r = await P.answer(s.id, k, choice)
    setBusy(false)
    if (!r.ok) {
      if (r.data.status === 'finished') return go(`${PATH}/raport/${s.id}`)
      return setErr(r.data.message || T('Nie udało się zapisać odpowiedzi.', 'Could not save the answer.'))
    }
    base.current = { at: Date.now(), elapsed: r.data.elapsed }
    setS({ ...s, items: s.items.map((x) => (x.k === k ? r.data.item : x)) })
  }
  const click = (i: number) => {
    if (!item || busy || locked) return
    if (item.multi) {
      const next = picked.includes(i) ? picked.filter((x) => x !== i) : [...picked, i].slice(-2)
      setPicked(next)
      if (!learn && next.length === 2) void send(next)
      if (!learn && next.length < 2 && item.choice) void send([])
      return
    }
    void send(!learn && item.choice && item.choice[0] === i ? [] : [i])
  }
  const toggleFlag = async () => {
    if (!s || !item) return
    const r = await P.flag(s.id, k, !item.flagged)
    if (r.ok) setS({ ...s, items: s.items.map((x) => (x.k === k ? { ...x, flagged: r.data.flagged } : x)) })
  }
  const move = (to: number) => {
    if (!s) return
    const n = Math.max(0, Math.min(s.items.length - 1, to))
    setK(n)
    setPicked(initialChoice(s, n))
    setErr('')
    setShowList(false)
    // the server keeps the position, so a resumed session opens on this question
    void P.tick(s.id, n).then((r) => r.ok && (base.current = { at: Date.now(), elapsed: r.data.elapsed }))
  }
  // ----- PBQ: the exam view saves by itself; the pending change goes out before the question is left or the exam ends -----
  const pbqFlush = useRef<(() => Promise<void>) | null>(null)
  const savePbq = async (at: number, answers: Answers | null) => {
    if (!s) return
    setS((x) => x && { ...x, items: x.items.map((q) => (q.k === at && q.pbq ? { ...q, choice: answers ? [] : null, pbq: { ...q.pbq, answers: answers ?? {} } } : q)) })
    const r = await P.pbqAnswer(s.id, at, answers)
    if (r.ok) { base.current = { at: Date.now(), elapsed: r.data.elapsed }; setErr('') }
    else if (r.data.status === 'finished') go(`${PATH}/raport/${s.id}`)
    else setErr('Not saved. Check the connection and change something again.')
  }
  const leavePbq = async (then: () => void) => {
    await pbqFlush.current?.()
    then()
  }
  const doFinish = async () => {
    if (!s) return
    setBusy(true)
    await pbqFlush.current?.()
    const r = await P.finish(s.id)
    setBusy(false)
    if (r.ok) go(`${PATH}/raport/${s.id}`)
    else setErr(r.data.message || T('Nie udało się zakończyć.', 'Could not finish the session.'))
  }
  // keys: 1–4 / A–D answer, arrows move, F flags
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if (!s || item?.pbq || e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || finishAsk) return
      if (e.ctrlKey || e.metaKey || e.altKey) return
      const key = e.key.toLowerCase()
      const n = '1234'.indexOf(key) >= 0 ? '1234'.indexOf(key) : 'abcd'.indexOf(key)
      if (n >= 0 && key.length === 1) click(n)
      else if (e.key === 'ArrowRight') move(k + 1)
      else if (e.key === 'ArrowLeft') move(k - 1)
      else if (key === 'f') void toggleFlag()
    }
    window.addEventListener('keydown', on)
    return () => window.removeEventListener('keydown', on)
  })

  if (none)
    return <Notice title={T('Nie masz otwartej sesji', 'You have no open session')} text={T('Zacznij nową na stronie ćwiczeń.', 'Start a new one on the practice page.')} action={<Button onClick={() => go(PATH)}>{T('Ćwiczenia', 'Practice')}</Button>} />
  if (!s || !item) return <Spinner />
  const answered = s.items.filter((x) => x.choice).length
  const left = s.limit ? Math.max(0, s.limit - elapsed) : null
  const reveal = learn && item.choice && item.correct
  const questionGrid = (
        <div className="grid grid-cols-8 gap-1.5 rounded-xl border p-2 sm:grid-cols-12" data-practice-grid="">
          {s.items.map((x) => (
            <button
              key={x.k}
              type="button"
              onClick={() => void leavePbq(() => move(x.k))}
              data-q={x.k + 1}
              data-answered={x.choice ? '1' : '0'}
              className={cn(
                'relative h-9 rounded-md border text-sm tabular-nums',
                x.k === k && 'ring-2 ring-primary',
                x.choice ? (x.ok === undefined ? 'bg-primary/15 border-primary/40' : x.ok ? 'bg-emerald-500/20 border-emerald-600/40' : 'bg-destructive/15 border-destructive/40') : 'bg-card',
              )}
            >
              {x.k + 1}
              {x.flagged && <span className="absolute -top-1 -right-1 size-2.5 rounded-full bg-amber-500" />}
            </button>
          ))}
        </div>
  )
  const finishDialog = (
      <AlertDialog open={finishAsk} onOpenChange={setFinishAsk}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{T('Zakończyć sesję?', 'Finish the session?')}</AlertDialogTitle>
            <AlertDialogDescription>
              {answered < s.items.length
                ? T(`Bez odpowiedzi: ${s.items.length - answered}. Liczą się jako błędne. `, `Unanswered: ${s.items.length - answered}. They count as incorrect. `)
                : T('Odpowiedziałeś na wszystkie pytania. ', 'You have answered all the questions. ')}
              {s.items.some((x) => x.flagged) ? T(`Oznaczone: ${s.items.filter((x) => x.flagged).length}. `, `Flagged: ${s.items.filter((x) => x.flagged).length}. `) : ''}
              {T('Potem zobaczysz raport.', 'The report comes next.')}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{T('Wróć', 'Go back')}</AlertDialogCancel>
            <AlertDialogAction onClick={() => void doFinish()} data-practice-finish-confirm="">
              {T('Zakończ i pokaż wynik', 'Finish and show the score')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
  )
  if (item.pbq)
    return (
      <div data-practice-session={s.id} data-feedback={s.feedback}>
        {item.pbq.scenario ? (
          <PbqExam key={item.qid} scenario={item.pbq.scenario} start={item.pbq.answers} n={k} total={s.items.length} left={left != null ? P.hms(left) : null} flagged={item.flagged} busy={busy} error={err}
            onSave={(a) => savePbq(k, a)} onFlag={() => void toggleFlag()} onMove={(by) => void leavePbq(() => move(k + by))} onFinish={() => setFinishAsk(true)}
            list={<div className="flex flex-col items-start gap-2">{questionGrid}<Button size="sm" variant="outline" onClick={() => setFinishAsk(true)} data-practice-end="">End exam</Button></div>} showList={showList} onList={() => setShowList(!showList)} flushRef={pbqFlush} />
        ) : (
          <Notice title={T('To zadanie zostało usunięte', 'This task has been removed')} action={<Button onClick={() => move(k + 1)}>{T('Następne', 'Next')}</Button>} />
        )}
        {finishDialog}
      </div>
    )
  return (
    <div className="practice-session flex flex-col gap-3" data-practice-session={s.id} data-feedback={s.feedback}>
      <div className="flex flex-wrap items-center gap-2">
        <Back />
        <span className="min-w-0 flex-1 truncate text-sm font-medium">{s.title}</span>
        <span
          data-practice-timer=""
          className={cn('inline-flex items-center gap-1 rounded-md px-2 py-0.5 font-mono text-sm tabular-nums', left != null && left <= 300 ? 'bg-destructive/15 text-destructive' : 'bg-muted')}
          title={left != null ? T('Pozostały czas', 'Time remaining') : T('Czas sesji', 'Session time')}
        >
          {left != null ? <TimerIcon className="size-3.5" /> : <Clock className="size-3.5" />}
          {P.hms(left ?? elapsed)}
        </span>
        <LangSwitch />
      </div>
      <div className="flex items-center gap-2">
        <Progress value={(answered / s.items.length) * 100} className="flex-1" aria-label={T('Postęp', 'Progress')} />
        <span className="text-xs text-muted-foreground tabular-nums">
          {answered}/{s.items.length}
        </span>
      </div>
      <div className="flex items-center justify-between gap-2">
        <Button variant="outline" size="sm" onClick={() => setShowList(!showList)} data-practice-list-toggle="">
          <ListChecks />
          {T('Pytanie', 'Question')} {k + 1} {T('z', 'of')} {s.items.length}
        </Button>
        <Button variant={item.flagged ? 'default' : 'outline'} size="sm" onClick={() => void toggleFlag()} data-practice-flag={item.flagged ? '1' : '0'} className={cn(item.flagged && 'bg-amber-500 text-white hover:bg-amber-600')}>
          <Flag />
          {item.flagged ? T('Oznaczone', 'Flagged') : T('Oznacz do powtórki', 'Flag for review')}
        </Button>
      </div>
      {showList && questionGrid}
      <Card data-practice-question={item.qid}>
        <CardHeader>
          {/* the real exam does not tell where a question comes from */}
          {s.mode !== 'exam' && (
            <CardDescription className="flex flex-wrap items-center gap-1.5">
              <Badge variant="secondary">{P.modLabel(item.module)}</Badge>
              <Badge variant="outline">{T('lekcja', 'Lesson')} {item.lesson}</Badge>
              <Badge variant="outline">{T('domena', 'Domain')} {item.domain}</Badge>
            </CardDescription>
          )}
          <CardTitle className="text-lg leading-snug font-medium" data-question-text="">
            {item.question}
          </CardTitle>
          {item.multi && <CardDescription>{learn ? T('Zaznacz dwie odpowiedzi, potem Zatwierdź.', 'Select TWO, then Submit.') : T('Zaznacz dwie odpowiedzi.', 'Select TWO.')}</CardDescription>}
        </CardHeader>
        <CardContent className="flex flex-col gap-2">
          {item.options.map((o, i) => (
            <Option
              key={i}
              letter={P.LETTERS[i]}
              text={o}
              state={reveal ? optState(i, item.choice, item.correct) : (item.multi && !item.choice) || (item.multi && !learn) ? (picked.includes(i) ? 'picked' : 'idle') : optState(i, item.choice, undefined)}
              disabled={busy || locked}
              onClick={() => click(i)}
            />
          ))}
          {learn && item.multi && !item.choice && (
            <Button className="w-fit" disabled={picked.length !== 2 || busy} onClick={() => void send(picked)} data-practice-submit="">
              {T('Zatwierdź', 'Submit')}
            </Button>
          )}
          {err && <p className="text-sm text-destructive">{err}</p>}
          {reveal && item.justification && (
            <Justification ok={item.ok} text={item.justification} multi={item.multi} lang={lang} />
          )}
        </CardContent>
        <CardFooter className="justify-between gap-2">
          <Button variant="outline" disabled={k === 0} onClick={() => move(k - 1)} data-practice-prev="">
            <ArrowLeft />
            {T('Poprzednie', 'Previous')}
          </Button>
          {k < s.items.length - 1 ? (
            <Button variant={item.choice ? 'default' : 'outline'} onClick={() => move(k + 1)} data-practice-next="">
              {T('Następne', 'Next')}
              <ArrowRight />
            </Button>
          ) : (
            <Button onClick={() => setFinishAsk(true)} data-practice-finish="">
              <CheckCircle2 />
              {T('Zakończ', 'Finish')}
            </Button>
          )}
        </CardFooter>
      </Card>
      {k < s.items.length - 1 && (
        <Button variant="ghost" size="sm" className="w-fit self-end" onClick={() => setFinishAsk(true)}>
          {T('Zakończ teraz', 'Finish now')}
        </Button>
      )}
      {finishDialog}
    </div>
  )
}

// ---------------------------------------------------------------- report
function ReportPage({ id }: { id: string }) {
  const { lang, T } = useT()
  const [r, setR] = useState<ReportT | null>(null)
  const [missing, setMissing] = useState(false)
  const [filter, setFilter] = useState<'all' | 'wrong' | 'flagged'>('all')
  useEffect(() => {
    void P.session(id).then((x) => {
      const s = x.data?.session as ReportT | null
      if (!x.ok || !s) return setMissing(true)
      if (!s.finishedAt) return go(PATH + '/sesja')
      setR(s)
    })
  }, [id, lang])
  if (missing) return <Notice title={T('Nie ma takiej sesji', 'Session not found')} action={<Button onClick={() => go(PATH)}>{T('Ćwiczenia', 'Practice')}</Button>} />
  if (!r) return <Spinner />
  const sc = r.score
  const exam = r.mode === 'exam'
  const items = r.items.filter((x) => (filter === 'wrong' ? !x.ok : filter === 'flagged' ? x.flagged : true))
  return (
    <div className="practice-report flex flex-col gap-4" data-practice-report={r.id}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Back />
        <div className="flex flex-wrap items-center gap-1.5">
          <LangSwitch />
          <Button variant="outline" size="sm" onClick={() => go(PATH + '/statystyki')}>
            <BarChart3 />
            {T('Statystyki', 'Statistics')}
          </Button>
        </div>
      </div>
      <Card>
        <CardHeader>
          <CardDescription>
            {r.title} · {P.dateTime(r.createdAt, lang)}
            {r.timedOut ? T(' · czas minął', ' · time ran out') : ''}
          </CardDescription>
          <CardTitle className="flex flex-wrap items-baseline gap-x-3 gap-y-1 text-3xl">
            <span data-score="">
              {sc.pbqs ? `${P.pts(sc.points, lang)}/${sc.maxPoints} ${T('pkt', 'pts')}` : `${sc.correct}/${sc.total}`}
            </span>
            <span className="text-xl text-muted-foreground">{P.pct(sc.pct)}</span>
            {exam && (
              <Badge className={cn('text-sm', sc.pass ? 'bg-emerald-600 text-white' : '')} variant={sc.pass ? 'default' : 'destructive'} data-scaled={sc.scaled}>
                {sc.scaled} / 900 · {sc.pass ? T('zdane', 'pass') : T('poniżej progu', 'below the passing score')}
              </Badge>
            )}
          </CardTitle>
          <CardDescription>
            {T('Czas', 'Time')}: {P.hms(r.elapsed)}
            {r.limit ? ` ${T('z', 'of')} ${P.hms(r.limit)}` : ''} · {T('bez odpowiedzi', 'unanswered')}: {sc.total - sc.answered}
            {exam ? T(` · próg ${r.passScaled} w skali 100–900 (orientacyjnie, CompTIA nie publikuje przeliczenia)`, ` · passing score ${r.passScaled} on a 100–900 scale (approximate, CompTIA does not publish the conversion)`) : ''}
            {sc.pbqs
              ? T(
                  ` · zadanie PBQ liczymy za ${sc.pbqs && r.items.find((x) => x.pbq)?.pbq?.max} pkt z punktami częściowymi, zwykłe pytanie za 1 (nasz wybór, CompTIA nie podaje punktacji)`,
                  ` · a PBQ counts for ${sc.pbqs && r.items.find((x) => x.pbq)?.pbq?.max} points with partial credit, a regular question for 1 (our choice, CompTIA does not publish the scoring)`,
                )
              : ''}
          </CardDescription>
        </CardHeader>
      </Card>
      <div className="grid gap-3 md:grid-cols-2">
        <Breakdown title={T('Wynik per domena', 'Score by domain')} rows={Object.entries(sc.domains).sort(([a], [b]) => Number(a) - Number(b)).map(([d, t]) => ({ label: `${d}. ${r.domainNames[d] ?? ''}`, ...t }))} />
        <Breakdown title={T('Wynik per moduł', 'Score by module')} rows={Object.entries(sc.modules).sort(([a], [b]) => a.localeCompare(b)).map(([m, t]) => ({ label: `${P.modLabel(m)} · ${r.moduleNames[m] ?? ''}`, ...t }))} />
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-semibold">{T('Pytania i odpowiedzi', 'Questions and answers')}</h2>
        <Choice
          name="filter"
          value={filter}
          onChange={setFilter}
          options={[
            { v: 'all', label: `${T('Wszystkie', 'All')} (${r.items.length})` },
            { v: 'wrong', label: `${T('Błędne', 'Incorrect')} (${r.items.filter((x) => !x.ok).length})` },
            { v: 'flagged', label: `${T('Oznaczone', 'Flagged')} (${r.items.filter((x) => x.flagged).length})` },
          ]}
        />
      </div>
      {items.map((q) => (
        q.pbq ? <PbqReport key={q.k} q={q} /> : <ReportItem key={q.k} q={q} />
      ))}
    </div>
  )
}
function Breakdown({ title, rows }: { title: string; rows: { label: string; total: number; correct: number }[] }) {
  return (
    <Card size="sm">
      <CardHeader>
        <CardTitle className="text-sm">{title}</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-2">
        {rows.map((x) => (
          <div key={x.label} className="flex flex-col gap-1 text-sm">
            <div className="flex justify-between gap-2">
              <span className="truncate">{x.label}</span>
              <span className="text-muted-foreground tabular-nums">
                {P.pts(x.correct)}/{x.total}
              </span>
            </div>
            <Bar value={x.total ? x.correct / x.total : null} mark={0.8125} />
          </div>
        ))}
      </CardContent>
    </Card>
  )
}
function PbqReport({ q }: { q: Item }) {
  const { lang, T } = useT()
  const p = q.pbq!
  return (
    <Card className="report-item" data-ok={q.ok ? '1' : '0'} data-qid={q.qid} data-pbq-report={p.id}>
      <CardHeader>
        <CardDescription className="flex flex-wrap items-center gap-2">
          {q.ok ? <CheckCircle2 className="size-4 text-emerald-600" /> : <XCircle className="size-4 text-destructive" />}
          {T(`Pytanie ${q.k + 1} · zadanie PBQ · cel ${q.objective}`, `Question ${q.k + 1} · PBQ · objective ${q.objective}`)}
          <Badge variant="outline">{P.pts(p.points ?? 0, lang)}/{p.max} {T('pkt', 'pts')}</Badge>
          {!q.choice && <Badge variant="secondary">{T('bez odpowiedzi', 'unanswered')}</Badge>}
          {q.flagged && <Badge className="bg-amber-500 text-white"><Flag className="size-3" />{T('oznaczone', 'flagged')}</Badge>}
        </CardDescription>
        <CardTitle className="text-base leading-snug font-medium">{q.question}</CardTitle>
        <CardDescription>{T('Elementy, które były dobre od początku, nie dają punktów, a ich zepsucie odejmuje punkty.', 'Items that were already correct at the start earn no points, and breaking them costs points.')}</CardDescription>
      </CardHeader>
      <CardContent>
        <details>
          <summary className="cursor-pointer text-sm font-medium">{T('Rozwiązanie i Twoje odpowiedzi', 'Solution and your answers')}</summary>
          {p.explain && <Md text={tx(p.explain, lang)} className="mt-2" />}
          {p.checks && <CheckList checks={p.checks} lang={lang} got />}
        </details>
      </CardContent>
    </Card>
  )
}
function ReportItem({ q }: { q: Item }) {
  const { lang, T } = useT()
  return (
    <Card className="report-item" data-ok={q.ok ? '1' : '0'} data-qid={q.qid}>
      <CardHeader>
        <CardDescription className="flex flex-wrap items-center gap-2">
          {q.ok ? <CheckCircle2 className="size-4 text-emerald-600" /> : <XCircle className="size-4 text-destructive" />}
          {T('Pytanie', 'Question')} {q.k + 1} · {P.modLabel(q.module, lang)} · {T('lekcja', 'Lesson')} {q.lesson}
          {q.objective && <span>· {T('cel', 'objective')} {q.objective}</span>}
          {!q.choice && <Badge variant="secondary">{T('bez odpowiedzi', 'unanswered')}</Badge>}
          {q.flagged && (
            <Badge className="bg-amber-500 text-white">
              <Flag className="size-3" />
              {T('oznaczone', 'flagged')}
            </Badge>
          )}
        </CardDescription>
        <CardTitle className="text-base leading-snug font-medium">{q.question}</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-2">
        {q.options.map((o, i) => (
          <Option key={i} letter={P.LETTERS[i]} text={o} state={optState(i, q.choice, q.correct)} disabled />
        ))}
        {q.justification && <Justification text={q.justification} lang={lang} />}
      </CardContent>
    </Card>
  )
}

// ---------------------------------------------------------------- statistics
function ProgressChart({ rows }: { rows: P.HistoryRow[] }) {
  const { lang, T } = useT()
  const pts = rows.slice().reverse()
  if (pts.length < 2) return <p className="text-sm text-muted-foreground">{T('Wykres pojawi się po co najmniej dwóch zakończonych sesjach.', 'The chart appears after at least two finished sessions.')}</p>
  const W = 640, H = 180, pad = 28
  const x = (i: number) => pad + (i * (W - pad * 2)) / (pts.length - 1)
  const y = (v: number) => H - pad - v * (H - pad * 2)
  const line = pts.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p.pct).toFixed(1)}`).join(' ')
  // moving average of the last 3 sessions: the trend
  const avg = pts.map((_, i) => {
    const w = pts.slice(Math.max(0, i - 2), i + 1)
    return w.reduce((s, p) => s + p.pct, 0) / w.length
  })
  const trend = avg.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ')
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label={T('Wynik kolejnych sesji', 'Score of each session')} data-practice-chart="">
      {[0, 0.5, 0.8125, 1].map((v) => (
        <g key={v}>
          <line x1={pad} x2={W - pad} y1={y(v)} y2={y(v)} className={v === 0.8125 ? 'stroke-emerald-600' : 'stroke-border'} strokeDasharray={v === 0.8125 ? '4 4' : undefined} />
          <text x={2} y={y(v) + 4} className="fill-muted-foreground text-[10px]">
            {Math.round(v * 100)}%
          </text>
        </g>
      ))}
      <path d={trend} className="fill-none stroke-muted-foreground/60" strokeWidth={2} />
      <path d={line} className="fill-none stroke-primary" strokeWidth={2.5} />
      {pts.map((p, i) => (
        <circle key={p.id} cx={x(i)} cy={y(p.pct)} r={p.mode === 'exam' ? 5 : 3.5} className={p.mode === 'exam' ? 'fill-amber-500' : 'fill-primary'}>
          <title>{`${p.title}: ${Math.round(p.pct * 100)}% (${P.date(p.createdAt, lang)})`}</title>
        </circle>
      ))}
    </svg>
  )
}

function KnowledgeBlocks({ k }: { k: P.Knowledge }) {
  const { lang, T } = useT()
  const [lessonsOpen, setLessonsOpen] = useState(false)
  const lessons = Object.entries(k.perLesson).filter(([, g]) => g.seen).sort(([a], [b]) => {
    const [x1, y1] = a.split('.').map(Number)
    const [x2, y2] = b.split('.').map(Number)
    return x1 - x2 || y1 - y2
  })
  const weakest = lessons.slice().filter(([, g]) => g.seen >= 2 && (g.accuracy ?? 1) < 0.8).sort(([, a], [, b]) => (a.accuracy ?? 0) - (b.accuracy ?? 0)).slice(0, 5)
  return (
    <>
      <div className="grid gap-3 md:grid-cols-2">
        <Card size="sm">
          <CardHeader>
            <CardTitle className="text-sm">{T('Domeny egzaminu', 'Exam domains')}</CardTitle>
            <CardDescription>{T('Ile pytań z tych, które już widziałeś, umiesz teraz (ostatnia odpowiedź).', 'How many of the questions you have seen you now answer correctly (latest answer).')}</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-2">
            {k.domains.map((d) => {
              const g = k.perDomain[String(d.id)]
              return (
                <div key={d.id} className="flex flex-col gap-1 text-sm" data-domain={d.id}>
                  <div className="flex justify-between gap-2">
                    <span className="truncate">
                      {d.id}. {lang === 'en' ? d.name : d.pl} <span className="text-xs text-muted-foreground">({Math.round(d.weight * 100)}%)</span>
                    </span>
                    <span className="text-muted-foreground tabular-nums">{g && g.seen ? `${P.pct(g.accuracy)} · ${g.seen}/${g.total}` : '–'}</span>
                  </div>
                  <Bar value={g && g.seen ? g.accuracy : null} mark={0.8125} />
                </div>
              )
            })}
          </CardContent>
        </Card>
        <Card size="sm">
          <CardHeader>
            <CardTitle className="text-sm">{T('Moduły', 'Modules')}</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-2">
            {Object.entries(k.perModule).sort(([a], [b]) => a.localeCompare(b)).map(([m, g]) => (
              <div key={m} className="flex flex-col gap-1 text-sm" data-module-stat={m}>
                <div className="flex justify-between gap-2">
                  <span className="truncate">
                    {P.modLabel(m, lang)} <span className="text-xs text-muted-foreground">· {k.moduleNames[m]}</span>
                  </span>
                  <span className="text-muted-foreground tabular-nums">{g.seen ? `${P.pct(g.accuracy)} · ${g.seen}/${g.total}` : `0/${g.total}`}</span>
                </div>
                <Bar value={g.seen ? g.accuracy : null} mark={0.8125} />
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
      <div className="grid gap-3 md:grid-cols-2">
        <Card size="sm">
          <CardHeader>
            <CardTitle className="flex items-center gap-1.5 text-sm">
              <Target className="size-4 text-destructive" />
              {T('Słabe tematy', 'Weak topics')}
            </CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-2 text-sm">
            {weakest.length === 0 && k.weakTags.length === 0 && <p className="text-muted-foreground">{T('Za mało odpowiedzi.', 'Not enough answers yet.')}</p>}
            {weakest.map(([l, g]) => (
              <div key={l} className="flex justify-between gap-2">
                <span className="truncate">
                  {T('Lekcja', 'Lesson')} {l} {k.lessonNames[l]}
                </span>
                <span className="text-destructive tabular-nums">{P.pct(g.accuracy)}</span>
              </div>
            ))}
            <div className="flex flex-wrap gap-1.5" data-weak-tags="">
              {k.weakTags.map((t) => (
                <Badge key={t.tag} variant="outline" className="border-destructive/40">
                  {t.tag} · {P.pct(t.accuracy)}
                </Badge>
              ))}
            </div>
          </CardContent>
        </Card>
        <Card size="sm">
          <CardHeader>
            <CardTitle className="flex items-center gap-1.5 text-sm">
              <CheckCircle2 className="size-4 text-emerald-600" />
              {T('Mocne tematy', 'Strong topics')}
            </CardTitle>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-1.5 text-sm">
            {k.strongTags.length === 0 && <p className="text-muted-foreground">{T('Jeszcze nic pewnego.', 'Nothing certain yet.')}</p>}
            {k.strongTags.map((t) => (
              <Badge key={t.tag} variant="outline" className="border-emerald-600/40">
                {t.tag} · {P.pct(t.accuracy)}
              </Badge>
            ))}
          </CardContent>
        </Card>
      </div>
      {lessons.length > 0 && (
        <Card size="sm">
          <CardHeader>
            <CardTitle className="text-sm">
              <button type="button" className="flex items-center gap-1" onClick={() => setLessonsOpen(!lessonsOpen)}>
                {lessonsOpen ? <ChevronDown className="size-4" /> : <ChevronRight className="size-4" />}
                {T('Lekcje', 'Lessons')} ({lessons.length})
              </button>
            </CardTitle>
          </CardHeader>
          {lessonsOpen && (
            <CardContent className="flex flex-col gap-2">
              {lessons.map(([l, g]) => (
                <div key={l} className="flex flex-col gap-1 text-sm">
                  <div className="flex justify-between gap-2">
                    <span className="truncate">
                      {l} {k.lessonNames[l]}
                    </span>
                    <span className="text-muted-foreground tabular-nums">
                      {P.pct(g.accuracy)} · {g.seen}/{g.total}
                    </span>
                  </div>
                  <Bar value={g.accuracy} mark={0.8125} />
                </div>
              ))}
            </CardContent>
          )}
        </Card>
      )}
    </>
  )
}

/** Home page card: my average of the last 7 days (coloured band) and my latest sessions. Only my own data. */
function MyProgress() {
  const { lang, T } = useT()
  const [s, setS] = useState<Stats | null>(null)
  useEffect(() => {
    void P.stats().then((r) => r.ok && r.data && setS(r.data))
  }, [lang])
  if (!s) return null
  const { avg, count } = P.recentAverage(s.history)
  const b = avg == null ? null : P.band(avg)
  return (
    <Card data-practice-progress="">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <History className="size-4" />
          {T('Jak Ci idzie', 'How you are doing')}
        </CardTitle>
        <CardDescription>
          {T(
            `Średni wynik Twoich sesji z ostatnich ${P.RECENT_DAYS} dni. Zielony od 80%, żółty od 70%, poniżej czerwony.`,
            `Average score of your sessions in the last ${P.RECENT_DAYS} days. Green from 80%, yellow from 70%, red below that.`,
          )}
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <span
            className={cn('rounded-xl border px-4 py-2 text-3xl font-semibold tabular-nums', b ? P.BAND_CLASS[b] : 'text-muted-foreground')}
            data-practice-avg={avg == null ? '' : avg.toFixed(4)}
            data-band={b ?? 'none'}
          >
            {P.pctBand(avg, lang)}
          </span>
          <span className="text-sm text-muted-foreground">
            {count
              ? T(`z ${count} sesji w ostatnich ${P.RECENT_DAYS} dniach`, `from ${count} ${count === 1 ? 'session' : 'sessions'} in the last ${P.RECENT_DAYS} days`)
              : T(`Brak ukończonych sesji w ostatnich ${P.RECENT_DAYS} dniach.`, `No finished sessions in the last ${P.RECENT_DAYS} days.`)}
          </span>
        </div>
        {s.history.length > 0 && (
          <div className="flex flex-col gap-1.5" data-practice-recent="">
            <p className="text-sm font-medium">{T('Historia', 'History')}</p>
            {s.history.slice(0, 5).map((h) => (
              <button
                key={h.id}
                type="button"
                data-practice-history={h.id}
                onClick={() => go(`${PATH}/raport/${h.id}`)}
                className="flex items-center justify-between gap-3 rounded-lg border px-3 py-2 text-left text-sm hover:bg-muted"
              >
                <span className="min-w-0">
                  <span className="block truncate font-medium">{h.title}</span>
                  <span className="text-xs text-muted-foreground">{P.dateTime(h.finishedAt, lang)}</span>
                </span>
                <span className={cn('shrink-0 rounded-md border px-2 py-0.5 text-xs font-medium tabular-nums', P.BAND_CLASS[P.band(h.pct)])} data-band={P.band(h.pct)}>
                  {P.pts(h.correct, lang)}/{h.total} · {P.pctBand(h.pct, lang)}
                </span>
              </button>
            ))}
          </div>
        )}
      </CardContent>
      <CardFooter>
        <Button variant="outline" size="sm" onClick={() => go(PATH + '/statystyki')} data-practice-history-all="">
          <BarChart3 />
          {T('Pełna historia i statystyki', 'Full history and statistics')}
        </Button>
      </CardFooter>
    </Card>
  )
}

function StatsPage() {
  const { lang, T } = useT()
  const [s, setS] = useState<Stats | null>(null)
  useEffect(() => {
    void P.stats().then((r) => r.ok && r.data && setS(r.data))
  }, [lang])
  if (!s) return <Spinner />
  const rd = s.readiness
  return (
    <div className="practice-stats flex flex-col gap-4" data-practice-statspage="">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Back />
        <LangSwitch />
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        <Card size="sm">
          <CardHeader>
            <CardDescription>{T('Szacowana gotowość do egzaminu', 'Estimated exam readiness')}</CardDescription>
            <CardTitle className="text-2xl" data-readiness={rd.scaled}>
              {rd.enough ? `~${rd.scaled}` : '–'}
              <span className="text-sm font-normal text-muted-foreground"> / 900</span>
            </CardTitle>
            <CardDescription>
              {rd.enough
                ? rd.scaled >= rd.pass
                  ? T('Powyżej progu 750. Tak trzymaj.', 'Above the 750 passing score. Keep it up.')
                  : T(`Próg to ${rd.pass}.`, `The passing score is ${rd.pass}.`)
                : T('Odpowiedz na co najmniej 30 różnych pytań.', 'Answer at least 30 different questions.')}{' '}
              {T('Szacunek z wag domen, skuteczności i pokrycia puli.', 'Estimated from domain weights, accuracy and pool coverage.')}
            </CardDescription>
          </CardHeader>
        </Card>
        <Card size="sm">
          <CardHeader>
            <CardDescription>{T('Przerobione z całej puli', 'Covered from the whole pool')}</CardDescription>
            <CardTitle className="text-2xl">
              {s.seen}
              <span className="text-sm font-normal text-muted-foreground"> / {s.total}</span>
            </CardTitle>
            <Bar value={s.total ? s.seen / s.total : 0} tone="mid" />
          </CardHeader>
        </Card>
        <Card size="sm">
          <CardHeader>
            <CardDescription>{T('Sesje / czas', 'Sessions / time')}</CardDescription>
            <CardTitle className="text-2xl">{s.history.length}</CardTitle>
            <CardDescription>{T('razem', 'total')} {P.hms(s.history.reduce((x, h) => x + h.elapsed, 0))}</CardDescription>
          </CardHeader>
        </Card>
      </div>
      <Card size="sm">
        <CardHeader>
          <CardTitle className="text-sm">{T('Postęp w czasie', 'Progress over time')}</CardTitle>
          <CardDescription>
            {T(
              'Wynik każdej sesji (pomarańczowe = symulacja egzaminu), szara linia = średnia z 3 ostatnich, przerywana = próg.',
              'Score of each session (orange = exam simulation), grey line = average of the last 3, dashed line = passing score.',
            )}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <ProgressChart rows={s.history} />
        </CardContent>
      </Card>
      <KnowledgeBlocks k={s} />
      <Card size="sm">
        <CardHeader>
          <CardTitle className="flex items-center gap-1.5 text-sm">
            <History className="size-4" />
            {T('Historia sesji', 'Session history')}
          </CardTitle>
        </CardHeader>
        <CardContent>
          {s.history.length === 0 ? (
            <p className="text-sm text-muted-foreground">{T('Brak zakończonych sesji.', 'No finished sessions.')}</p>
          ) : (
            <Table data-practice-history="">
              <TableHeader>
                <TableRow>
                  <TableHead>{T('Kiedy', 'When')}</TableHead>
                  <TableHead>{T('Tryb', 'Mode')}</TableHead>
                  <TableHead className="text-right">{T('Wynik', 'Score')}</TableHead>
                  <TableHead className="hidden text-right sm:table-cell">{T('Czas', 'Time')}</TableHead>
                  <TableHead />
                </TableRow>
              </TableHeader>
              <TableBody>
                {s.history.map((h) => (
                  <TableRow key={h.id}>
                    <TableCell className="whitespace-nowrap">{P.dateTime(h.createdAt, lang)}</TableCell>
                    <TableCell className="max-w-48 truncate">{h.title}</TableCell>
                    <TableCell className="text-right tabular-nums">
                      {P.pts(h.correct, lang)}/{h.total} · {P.pct(h.pct)}
                      {h.scaled != null && <span className="text-muted-foreground"> · {h.scaled}</span>}
                    </TableCell>
                    <TableCell className="hidden text-right tabular-nums sm:table-cell">{P.hms(h.elapsed)}</TableCell>
                    <TableCell className="text-right">
                      <Button variant="ghost" size="icon-sm" aria-label={T('Raport', 'Report')} onClick={() => go(`${PATH}/raport/${h.id}`)}>
                        <Eye />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
