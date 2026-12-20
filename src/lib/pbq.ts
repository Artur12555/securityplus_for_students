// PBQ (performance-based questions), part of Ćwiczenia: /cwiczenia/pbq and /cwiczenia/pbq/<id>. Server: server/pbq.mjs.
import { getLang, withLang, type Lang } from '@/lib/lang'
import type { PostResult } from '@/lib/practice'
import type { Delta, Host } from '@/lib/shell'

export const PBQ_PATH = '/cwiczenia/pbq'
export type { Lang }
export type Text = string | { en: string; pl: string }
export type Opt = { id: string; label: string }
export type Field = { key: string; label: Text; kind: 'select' | 'multi' | 'text'; options?: Opt[]; group?: string; placeholder?: string; start?: string | string[] }
export type Rule = { action: string; src: string; dst: string; svc: string }
export type NetObject = { label: string; nets?: string[]; internet?: boolean }
export type Service = { label: string; proto?: string; port?: number; ports?: [number, number] }
type Base = { id: string; title: Text; note?: Text; hint?: Text; wide?: boolean }
export type Panel = Base & (
  | { type: 'doc'; body: Text }
  | { type: 'logs'; columns: string[]; rows: string[][] }
  | { type: 'form'; device?: string; groups?: Opt[]; fields: Field[] }
  | { type: 'grid'; head: Text[]; cols: { key: string; label: string; options: Opt[] }[]; rows: { key: string; cells: Text[] }[] }
  | { type: 'order'; items: { id: string; label: Text }[] }
  | { type: 'place'; tokens: Opt[]; zones: { label: string; x: number; y: number; w: number; h: number }[]; nodes: { id: string; label: string; x: number; y: number }[]; links: string[][]; slots: { id: string; label: Text; x: number; y: number }[] }
  | { type: 'rules'; objects: Record<string, NetObject>; services: Record<string, Service>; start: Rule[] }
  | { type: 'terminal'; hosts: Host[]; hasTasks: boolean }
)
export type PanelOf<T extends Panel['type']> = Extract<Panel, { type: T }>
export type Meta = { id: string; title: string; titlePl: string; day: number; modules: number[]; objectives: string[]; domain: number; minutes: number; difficulty: number }
export type Scenario = Meta & { brief: { en: string; pl: string }; panels: Panel[] }
/** A part of a panel: one group or some fields of a form, one terminal, the log rows that contain a text. */
export type ExamTab = { label: string; panel: string; group?: string; fields?: string[]; rows?: string[]; host?: string; match?: string }
export type ExamLayout = { title: string; zones: { label: string; x: number; y: number; w: number; h: number }[]; nodes: { id: string; label: string; icon: string; x: number; y: number; tabs?: ExamTab[] }[]; links: string[][]; tools?: ExamTab[]; stage?: string }
export type ExamScenario = { id: string; title: string; story: string; instructions: string; exam: ExamLayout | null; panels: Panel[] }
export type Progress = { n: number; best: number | null; last: number | null; max: number | null; at: string | null; draft: boolean; seen: boolean } | null
export type Check = { panel: string; key: string; label: Text; sub?: string; ok: boolean; want?: Text | Text[]; got?: Text | Text[]; why?: Text }
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Answers = Record<string, any>
export type TerminalAnswer = Record<string, Delta>
export type ItemReply = { scenario: Scenario; answers: Answers; progress: Progress; prev: string | null; next: string | null; message?: string; status?: string }
export type CheckReply = { score: number; max: number; checks: Check[]; progress: Progress }
export type SolutionReply = { answers: Answers; checks: Check[]; explain: Text; progress: Progress }

export const tx = (t: Text | undefined, lang: Lang) => (t === undefined ? '' : typeof t === 'string' ? t : t[lang] ?? t.en ?? t.pl)

async function call<T>(path: string, body?: unknown): Promise<PostResult<T>> {
  try {
    const payload = JSON.stringify(body)
    const r = await fetch(withLang('/api/practice/' + path), { ...(body === undefined ? {} : { method: 'POST', keepalive: new Blob([payload]).size < 60000, headers: { 'Content-Type': 'application/json' }, body: payload }) })
    return { ok: r.ok, status: r.status, data: (await r.json().catch(() => ({}))) as T & { message?: string } }
  } catch {
    return { ok: false, status: 0, data: { message: getLang() === 'en' ? 'No connection to the server.' : 'Brak połączenia z serwerem.' } as T & { message?: string } }
  }
}
export const list = () => call<{ items: (Meta & { progress: Progress })[]; intro: string }>('pbq')
export const item = (id: string) => call<ItemReply>('pbq/' + encodeURIComponent(id))
export const save = (id: string, answers: Answers | null) => call<{ status: string }>('pbq/save', { id, answers })
export const check = (id: string, answers: Answers) => call<CheckReply>('pbq/check', { id, answers })
export const solution = (id: string, answers: Answers) => call<SolutionReply>('pbq/solution', { id, answers })

// ---------- firewall: the same logic as server/pbq-grade.mjs, for "Test a connection" ----------
const ipNum = (ip: string) => ip.split('.').reduce((n, x) => n * 256 + Number(x), 0)
const inNet = (ip: string, cidr: string) => {
  const [net, bits = '32'] = cidr.split('/')
  const size = 2 ** (32 - Number(bits))
  return Math.floor(ipNum(ip) / size) === Math.floor(ipNum(net) / size)
}
const matches = (o: NetObject | undefined, ip: string) => !!o && (o.internet ? !['10.0.0.0/8', '172.16.0.0/12', '192.168.0.0/16'].some((n) => inNet(ip, n)) : (o.nets ?? []).some((n) => inNet(ip, n)))
export function evaluate(p: PanelOf<'rules'>, rules: Rule[], f: { src: string; dst: string; proto: string; port: number }) {
  const i = rules.findIndex((r) => {
    const s = p.services[r.svc]
    return s && (!s.proto || (s.proto === f.proto && (s.ports ? f.port >= s.ports[0] && f.port <= s.ports[1] : s.port === f.port))) && matches(p.objects[r.src], f.src) && matches(p.objects[r.dst], f.dst)
  })
  return { action: i < 0 ? 'deny' : rules[i].action, rule: i }
}
