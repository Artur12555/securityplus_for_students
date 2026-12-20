// The exam view of a PBQ: a full window with a movable question window, a diagram whose devices open windows, Reset, flag,
// Previous / Next. English only, no marks and no hints.
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Archive, ArrowLeft, ArrowRight, Bell, Bot, BrickWall, Briefcase, Building2, Car, ClipboardList, Factory, Fence, Globe, HardDrive, KeyRound, Mail, Scale, ScrollText, Smartphone, Truck, CheckCircle2, Cloud, Database, FileText, Flag, GripHorizontal, Laptop, ListChecks, Monitor, Network, Printer, RotateCcw, Router, Server, SlidersHorizontal, Timer, Users, Wifi, X, type LucideIcon } from 'lucide-react'
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { Md, PanelBody } from '@/components/pbq'
import { cn } from '@/lib/utils'
import type { Answers, ExamScenario, ExamTab, Panel } from '@/lib/pbq'

const ICON: Record<string, LucideIcon> = { cloud: Cloud, firewall: BrickWall, server: Server, db: Database, pc: Monitor, laptop: Laptop, switch: Network, router: Router, ap: Wifi, controller: SlidersHorizontal, printer: Printer, users: Users, doc: FileText,
  fence: Fence, car: Car, mail: Mail, building: Building2, globe: Globe, legal: Scale, vendor: Briefcase, disk: HardDrive, key: KeyRound, log: ScrollText, alert: Bell, phone: Smartphone, bot: Bot, archive: Archive, truck: Truck, factory: Factory, checklist: ClipboardList }

/** A window on the stage: drag by the title bar, resize by the corner, click to bring to the front. */
function Win({ id, title, z, at, right, size, hidden, onFront, onClose, children }: { id: string; title: string; z: number; at: [number, number]; right?: boolean; size: string; hidden: boolean; onFront: () => void; onClose: () => void; children: React.ReactNode }) {
  const [pos, setPos] = useState(at)
  const box = useRef<HTMLElement>(null)
  // on opening, try a grid of places and take the cheapest: covering another clickable device costs most, then the
  // device that opened this window, then other open windows, then the question window (it can be moved or closed)
  useLayoutEffect(() => {
    const el = box.current, stage = el?.parentElement
    if (!el || !stage || right === undefined) return // the question window keeps its place
    const s = stage.getBoundingClientRect(), w = el.offsetWidth, h = el.offsetHeight
    const maxX = Math.max(8, stage.clientWidth - w - 8), maxY = Math.max(8, stage.clientHeight - h - 8)
    const devs = [...stage.querySelectorAll<HTMLElement>('[data-device]')].map((d) => ({ own: d.dataset.device === id, r: d.getBoundingClientRect() }))
    const open = [...stage.querySelectorAll<HTMLElement>('[data-win]')].filter((x) => x !== el && !x.hidden).map((x) => ({ q: x.dataset.win === 'question', r: x.getBoundingClientRect() }))
    const area = (r: DOMRect, x: number, y: number) => Math.max(0, Math.min(r.right, s.left + x + w) - Math.max(r.left, s.left + x)) * Math.max(0, Math.min(r.bottom, s.top + y + h) - Math.max(r.top, s.top + y))
    let best: [number, number] = [right ? maxX : 336, at[1]], cost = Infinity
    for (let i = 0; i <= 10; i++) for (let j = 0; j <= 4; j++) {
      const x = right ? maxX - ((maxX - 8) * i) / 10 : 8 + ((maxX - 8) * i) / 10, y = 8 + ((maxY - 8) * j) / 4
      const c = devs.reduce((n, d) => n + (area(d.r, x, y) > 0 ? (d.own ? 1e6 : 1e8) : 0), 0) + open.reduce((n, o) => n + area(o.r, x, y) * (o.q ? 0.3 : 1), 0) + i + j
      if (c < cost) { cost = c; best = [Math.round(x), Math.round(y)] }
    }
    setPos(best)
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  const from = useRef<[number, number] | null>(null)
  const move = (e: React.PointerEvent) => {
    const stage = box.current?.parentElement
    if (!from.current || !stage || !box.current) return
    const x = e.clientX - from.current[0], y = e.clientY - from.current[1]
    setPos([Math.max(60 - box.current.offsetWidth, Math.min(stage.clientWidth - 60, x)), Math.max(0, Math.min(stage.clientHeight - 40, y))])
  }
  return (
    <section ref={box} role="dialog" aria-label={title} data-win={id} hidden={hidden} onPointerDown={onFront} style={{ left: pos[0], top: pos[1], zIndex: z }}
      className={cn('absolute max-h-full max-w-full resize flex-col overflow-hidden rounded-lg border-2 border-primary/60 bg-background shadow-xl', size, hidden ? 'hidden' : 'flex')}>
      <header className="flex shrink-0 cursor-move touch-none items-center gap-2 bg-primary px-3 py-1.5 text-primary-foreground select-none" data-win-bar=""
        onPointerDown={(e) => { if ((e.target as Element).closest('button')) return; from.current = [e.clientX - pos[0], e.clientY - pos[1]]; e.currentTarget.setPointerCapture(e.pointerId) }} onPointerMove={move} onPointerUp={() => (from.current = null)}>
        <GripHorizontal className="size-4 opacity-60" /><span className="flex-1 truncate text-sm font-semibold">{title}</span>
        <Button size="icon-xs" variant="ghost" aria-label={`Close ${title}`} data-win-close="" onClick={onClose}><X /></Button>
      </header>
      {children}
    </section>
  )
}

type Entry = { id: string; title: string; tabs: ExamTab[] }
function Tabs({ entry, render }: { entry: Entry; render: (t: ExamTab) => React.ReactNode }) {
  const [cur, setCur] = useState(0)
  return (
    <>
      {entry.tabs.length > 1 && <div role="tablist" className="flex shrink-0 gap-1 border-b px-2 pt-1.5">{entry.tabs.map((t, i) => <button key={t.label} type="button" role="tab" aria-selected={i === cur} data-tab={t.label} onClick={() => setCur(i)} className={cn('-mb-px rounded-t-md border px-3 py-1.5 text-sm', i === cur ? 'border-b-background bg-background font-medium' : 'border-transparent text-muted-foreground')}>{t.label}</button>)}</div>}
      {entry.tabs.map((t, i) => <div key={t.label} hidden={i !== cur} className="min-h-0 flex-1 overflow-auto p-3">{render(t)}</div>)}
    </>
  )
}

export function PbqExam({ scenario: s, start, n, total, left, flagged, busy, error, onSave, onFlag, onMove, onFinish, list, showList, onList, flushRef }: {
  scenario: ExamScenario; start: Answers; n: number; total: number; left: string | null; flagged: boolean; busy: boolean; error: string
  onSave: (a: Answers | null) => Promise<void>; onFlag: () => void; onMove: (by: number) => void; onFinish: () => void
  list: React.ReactNode; showList: boolean; onList: () => void; flushRef: React.RefObject<(() => Promise<void>) | null>
}) {
  const [answers, setAnswers] = useState<Answers>(start)
  const [round, setRound] = useState(0)
  const [question, setQuestion] = useState(true)
  const [ask, setAsk] = useState(false)
  const [wins, setWins] = useState<Record<string, { open: boolean; z: number; slot: number }>>({})
  const top = useRef(10)
  const [qz, setQz] = useState(10)
  // ----- the state is saved shortly after every change and before leaving the question -----
  const dirty = useRef<{ a: Answers | null } | null>(null)
  const save = useRef(onSave)
  useEffect(() => { save.current = onSave })
  const flush = useCallback(async () => { const d = dirty.current; if (d) { dirty.current = null; await save.current(d.a) } }, [])
  useEffect(() => { const t = window.setTimeout(() => void flush(), 800); return () => window.clearTimeout(t) }, [answers, flush])
  useEffect(() => {
    flushRef.current = flush
    window.addEventListener('pagehide', flush)
    return () => {
      flushRef.current = null
      window.removeEventListener('pagehide', flush)
      void flush()
    }
  }, [flush, flushRef])
  const change = (panel: string, v: unknown) => setAnswers((a) => { const x = { ...a, [panel]: v }; dirty.current = { a: x }; return x })
  const reset = () => { setAsk(false); dirty.current = { a: null }; setAnswers({}); setWins({}); setQuestion(true); setRound((x) => x + 1) }

  const front = () => ++top.current
  const open = (id: string) => setWins((w) => ({ ...w, [id]: { open: true, z: front(), slot: w[id]?.slot ?? Object.keys(w).length } }))
  const panel = (id: string) => s.panels.find((p) => p.id === id)!
  const body = (p: Panel, t?: ExamTab) => <PanelBody p={p} only={t} exam lang="en" value={answers[p.id]} onChange={(v) => change(p.id, v)} marks={{}} locked={false} />
  const withNote = (p: Panel, t?: ExamTab) => <>{p.note && <p className="mb-3 text-sm text-muted-foreground">{p.note as string}</p>}{body(p, t)}</>
  const ex = s.exam
  const docs = ex ? [] : s.panels.filter((p) => p.type === 'doc' || p.type === 'logs')
  const stage = ex ? [] : s.panels.filter((p) => p.type !== 'doc' && p.type !== 'logs')
  const tools: Entry[] = ex ? (ex.tools ?? []).map((t) => ({ id: 'tool-' + t.panel, title: t.label, tabs: [t] })) : docs.map((p) => ({ id: 'doc-' + p.id, title: p.title as string, tabs: [{ label: p.title as string, panel: p.id }] }))
  const devices: Entry[] = (ex?.nodes ?? []).filter((x) => x.tabs).map((x) => ({ id: x.id, title: x.label, tabs: x.tabs! }))
  const at = new Map((ex?.nodes ?? []).map((x) => [x.id, x]))
  // a device window opens on the other side of the stage than its device, tool windows on the right, each next one a little lower
  const place = (id: string, slot: number): { at: [number, number]; right: boolean } => {
    const node = at.get(id), step = (slot % 4) * 32
    return { at: [12 + step, 12 + step], right: !node || node.x < 50 }
  }
  return (
    <div className="fixed inset-0 z-40 flex flex-col bg-background" data-pbq-exam={s.id} lang="en">
      <div className="flex flex-wrap items-center gap-2 border-b bg-muted/50 px-3 py-2 text-sm">
        <span className="font-semibold">Question {n + 1} of {total}</span>
        <Button size="sm" variant="outline" onClick={onList} aria-expanded={showList} data-practice-list-toggle=""><ListChecks />All questions</Button>
        <span className="flex-1" />
        {left && <span className="inline-flex items-center gap-1 font-mono tabular-nums" data-practice-timer=""><Timer className="size-4" />{left}</span>}
        <Button size="sm" variant={flagged ? 'default' : 'outline'} aria-pressed={flagged} onClick={onFlag} data-practice-flag={flagged ? '1' : '0'}><Flag />{flagged ? 'Flagged' : 'Flag for review'}</Button>
      </div>
      {showList && <div className="max-h-52 overflow-auto border-b p-2">{list}</div>}
      <div className="min-h-0 flex-1 overflow-auto">
        <div className="relative flex h-full min-h-[36rem] min-w-[60rem] flex-col overflow-hidden" key={round}>
          <div className="flex items-center gap-2 border-b px-3 py-1.5">
            <h1 className="mr-auto text-sm font-semibold">{ex?.title ?? s.title}</h1>
            {tools.map((t) => <Button key={t.id} size="sm" variant="secondary" data-tool={t.title} onClick={() => open(t.id)}><FileText />{t.title}</Button>)}
            <Button size="sm" variant="outline" disabled={question} data-show-question="" onClick={() => { setQuestion(true); setQz(front()) }}>Show question</Button>
            <Button size="sm" variant="outline" data-pbq-reset="" onClick={() => setAsk(true)}><RotateCcw />Reset</Button>
          </div>
          <div className="relative min-h-0 flex-1">
            {ex?.stage ? (
              <div className="absolute inset-y-3 right-3 left-[21rem] overflow-auto" data-stage="" data-panel={ex.stage}>{withNote(panel(ex.stage))}</div>
            ) : ex ? (
              <div className="absolute inset-y-3 right-3 left-[21rem]" data-diagram="">
                {ex.zones.map((z) => <div key={z.label} className="absolute rounded-lg border-2 border-dashed border-foreground/20 bg-sky-500/10 px-2 py-1 text-xs text-muted-foreground" style={{ left: `${z.x}%`, top: `${z.y}%`, width: `${z.w}%`, height: `${z.h}%` }}>{z.label}</div>)}
                <svg className="absolute inset-0 size-full text-sky-600" aria-hidden="true">{ex.links.map(([a, b], i) => <line key={i} x1={`${at.get(a)!.x}%`} y1={`${at.get(a)!.y}%`} x2={`${at.get(b)!.x}%`} y2={`${at.get(b)!.y}%`} stroke="currentColor" strokeWidth="2" />)}</svg>
                {ex.nodes.map((x) => {
                  const Icon = ICON[x.icon] ?? Server
                  const look = 'absolute flex -translate-1/2 flex-col items-center gap-1 rounded-lg px-3 py-2 text-xs font-medium'
                  const inner = <><Icon className="size-8" strokeWidth={1.5} /><span className="whitespace-nowrap">{x.label}</span></>
                  return x.tabs ? <button key={x.id} type="button" data-device={x.id} onClick={() => open(x.id)} style={{ left: `${x.x}%`, top: `${x.y}%` }} className={cn(look, 'cursor-pointer border bg-card shadow-md hover:ring-2 hover:ring-primary focus-visible:ring-2 focus-visible:ring-primary')}>{inner}</button>
                    : <div key={x.id} style={{ left: `${x.x}%`, top: `${x.y}%` }} className={cn(look, 'bg-background/80 text-muted-foreground')}>{inner}</div>
                })}
              </div>
            ) : (
              <div className="absolute inset-0 overflow-auto p-4 pl-[21rem]" data-stage=""><div className="flex flex-col gap-6">{stage.map((p) => <section key={p.id} data-panel={p.id}><h2 className="mb-2 text-sm font-semibold">{p.title as string}</h2>{withNote(p)}</section>)}</div></div>
            )}
            {[...tools, ...devices].filter((e) => wins[e.id]).map((e) => {
              const w = wins[e.id]
              return (
                <Win key={e.id} id={e.id} title={e.title} z={w.z} hidden={!w.open} {...place(e.id, w.slot)} size={e.tabs.some((t) => panel(t.panel).type === 'rules') ? 'w-[58rem] max-h-[85%]' : e.tabs.some((t) => ['terminal', 'grid', 'logs'].includes(panel(t.panel).type)) ? 'w-[46rem] max-h-[85%]' : 'w-[34rem] max-h-[85%]'}
                  onFront={() => w.z !== top.current && setWins((x) => ({ ...x, [e.id]: { ...x[e.id], z: front() } }))} onClose={() => setWins((x) => ({ ...x, [e.id]: { ...x[e.id], open: false } }))}>
                  <Tabs entry={e} render={(t) => withNote(panel(t.panel), t)} />
                </Win>
              )
            })}
            <Win id="question" title="Question" z={qz} hidden={!question} at={[8, 8]} size="h-[calc(100%-1rem)] w-80" onFront={() => qz !== top.current && setQz(front())} onClose={() => setQuestion(false)}>
              <div className="min-h-0 flex-1 overflow-auto text-sm" data-question-text="">
                <Md text={s.story} className="p-3" />
                {s.instructions && <div className="border-t bg-sky-500/10 p-3"><h2 className="font-semibold">INSTRUCTIONS</h2><Md text={s.instructions} /><p className="mt-3 text-xs text-muted-foreground italic">To return to the starting state of this question, select Reset.</p></div>}
              </div>
            </Win>
          </div>
        </div>
      </div>
      <div className="flex items-center justify-end gap-2 border-t bg-muted/50 px-3 py-2">
        {error && <p className="mr-auto text-sm text-destructive" role="alert">{error}</p>}
        <Button variant="outline" disabled={n === 0 || busy} onClick={() => onMove(-1)} data-practice-prev=""><ArrowLeft />Previous</Button>
        {n < total - 1 ? <Button disabled={busy} onClick={() => onMove(1)} data-practice-next="">Next<ArrowRight /></Button> : <Button disabled={busy} onClick={onFinish} data-practice-finish=""><CheckCircle2 />End exam</Button>}
      </div>
      <AlertDialog open={ask} onOpenChange={setAsk}>
        <AlertDialogContent>
          <AlertDialogHeader><AlertDialogTitle>Reset this question?</AlertDialogTitle><AlertDialogDescription>All your work in this question will be removed. Other questions stay as they are.</AlertDialogDescription></AlertDialogHeader>
          <AlertDialogFooter><AlertDialogCancel>No</AlertDialogCancel><AlertDialogAction data-pbq-confirm="" onClick={reset}>Yes</AlertDialogAction></AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
