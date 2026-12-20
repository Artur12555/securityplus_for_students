// Simulated command line of the PBQs (Ćwiczenia > Zadania praktyczne). Everything happens in this file, in the browser:
// a virtual file system, processes, sockets and a small set of commands with pipes. No command leaves the page.
// A host comes from content/pbq/*.mjs; what the student changes is kept as a Delta on top of it (saved and graded).
export type Cert = { subject: string; issuer: string; notBefore: string; notAfter: string; san?: string; key: string; sig: string; serial: string; verify: string }
export type FileDef = string | { c?: string; m?: string; o?: string; g?: string; t?: string; s?: number; cert?: Cert }
export type Proc = { pid: number; ppid?: number; user: string; cmd: string; cpu?: string; mem?: string; start?: string; name?: string; unit?: string }
export type Conn = { proto: string; local: string; remote: string; state: string; pid: number }
export type Host = {
  id: string; name: string; os: 'linux' | 'windows'; user: string; ip: string; cwd: string; role?: string; mac?: string
  files: Record<string, FileDef>; procs: Proc[]; conns: Conn[]; crontabs?: Record<string, string>; canned?: { re: string; out: string }[]; date?: string
  /** Shown first by help: [ready-to-type example with this task's file names, what it does]. A security task never needs a command that is not here. */
  guide?: [string, string][]
}
export type Delta = { killed?: string[]; locked?: string[]; deny?: string[]; late?: string[]; fs?: Record<string, null | { c: string; m?: string; o?: string; g?: string; t?: string }> }
type F = { c: string; m: string; o: string; g: string; t: string; s: number; cert?: Cert }

// ---------- SHA-256 (synchronous, for sha256sum / certutil) ----------
const K = (() => {
  const out: number[] = []
  for (let n = 2; out.length < 64; n++) {
    let prime = true
    for (let i = 2; i * i <= n; i++) if (n % i === 0) { prime = false; break }
    if (prime) out.push(((Math.cbrt(n) % 1) * 2 ** 32) | 0)
  }
  return out
})()
export function sha256(text: string): string {
  const src = new TextEncoder().encode(text)
  const len = ((src.length + 8) >> 6) * 64 + 64
  const b = new Uint8Array(len)
  b.set(src)
  b[src.length] = 0x80
  const dv = new DataView(b.buffer)
  dv.setUint32(len - 4, src.length * 8)
  const h = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19]
  const w = new Int32Array(64)
  const rot = (x: number, n: number) => (x >>> n) | (x << (32 - n))
  for (let o = 0; o < len; o += 64) {
    for (let i = 0; i < 16; i++) w[i] = dv.getInt32(o + i * 4)
    for (let i = 16; i < 64; i++) {
      const a = w[i - 15], c = w[i - 2]
      w[i] = (w[i - 16] + (rot(a, 7) ^ rot(a, 18) ^ (a >>> 3)) + w[i - 7] + (rot(c, 17) ^ rot(c, 19) ^ (c >>> 10))) | 0
    }
    const v = h.slice()
    for (let i = 0; i < 64; i++) {
      const t1 = (v[7] + (rot(v[4], 6) ^ rot(v[4], 11) ^ rot(v[4], 25)) + ((v[4] & v[5]) ^ (~v[4] & v[6])) + K[i] + w[i]) | 0
      const t2 = ((rot(v[0], 2) ^ rot(v[0], 13) ^ rot(v[0], 22)) + ((v[0] & v[1]) ^ (v[0] & v[2]) ^ (v[1] & v[2]))) | 0
      v.pop()
      v.unshift((t1 + t2) | 0)
      v[4] = (v[4] + t1) | 0
    }
    for (let i = 0; i < 8; i++) h[i] = (h[i] + v[i]) | 0
  }
  return h.map((x) => (x >>> 0).toString(16).padStart(8, '0')).join('')
}

/** A certificate in the plain form of "openssl x509 -noout -text". cat, less, grep and openssl all show this. */
export function certText(c: Cert): string {
  return `Certificate:\n    Data:\n        Version: 3 (0x2)\n        Serial Number: ${c.serial}\n        Signature Algorithm: ${c.sig}\n        Issuer: ${c.issuer}\n        Validity\n            Not Before: ${c.notBefore}\n            Not After : ${c.notAfter}\n        Subject: ${c.subject}\n        Subject Public Key Info:\n            ${c.key}` + (c.san ? `\n        X509v3 extensions:\n            X509v3 Subject Alternative Name:\n                ${c.san}` : '')
}

const LINUX_HELP = `Commands of this simulation (pipes |, > and >>, ; and && work):
  files      ls  cd  pwd  cat  head  tail  grep  find (-name -user -mtime -newer)  stat  file  diff  wc  sort  uniq  cut  awk '{print $N}'  sha256sum
             cp  mv  rm  mkdir  touch  echo  chmod  chown
  system     ps  kill  pkill  ss  netstat  crontab  id  date  hostname  uname  history
  services   systemctl list-units | list-unit-files | status UNIT | cat UNIT | stop UNIT | disable UNIT
  accounts   passwd -l USER   usermod -L USER
  firewall   ufw [insert N] deny from IP   ufw status   iptables -A INPUT -s IP -j DROP   iptables -L
  network    ip a   ping
  certs      cat FILE.crt (shown decoded)   openssl x509 -in FILE -noout -text (-subject -issuer -dates -ext subjectAltName)
             openssl verify -CAfile CA FILE   openssl crl -in FILE -noout -text   cat FILE.crl
Use "sudo" where you would on a real system. Arrow up and down recall commands, Tab completes file names.`
const WINDOWS_HELP = `Commands of this simulation (the pipe | works):
  ipconfig [/all]  arp -a  netstat -ano  tasklist  taskkill /PID n /F  dir [PATH]  dir C:\\ /s  cd  type FILE  findstr TEXT [FILE]
  certutil -hashfile FILE SHA256  schtasks /query  net user  whoami  hostname  date  cls
Arrow up and down recall commands, Tab completes file names.`

const words = (s: string): string[] => (s.match(/"(?:\\.|[^"\\])*"|'[^']*'|[^\s"']+(?:"[^"]*"|'[^']*'|[^\s"']+)*/g) ?? []).map((w) => w.replace(/"((?:\\.|[^"\\])*)"|'([^']*)'/g, (_, a, b) => (a !== undefined ? a.replace(/\\(["\\$])/g, '$1') : b)))
/** Splits on an operator outside quotes. */
function splitOn(s: string, re: RegExp): string[] {
  const out: string[] = []
  let cur = '', q = ''
  for (let i = 0; i < s.length; i++) {
    const ch = s[i]
    if (q) { if (ch === q) q = ''; cur += ch; continue }
    if (ch === '"' || ch === "'") { q = ch; cur += ch; continue }
    const m = re.exec(s.slice(i))
    if (m && m.index === 0) { out.push(cur); cur = ''; i += m[0].length - 1; continue }
    cur += ch
  }
  out.push(cur)
  return out
}
const pad = (s: string | number, n: number) => String(s).padEnd(n)
const lpad = (s: string | number, n: number) => String(s).padStart(n)
const lines = (s: string) => (s === '' ? [] : s.replace(/\n$/, '').split('\n'))
const glob = (g: string) => new RegExp('^' + g.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.') + '$')

export class Shell {
  host: Host
  delta: Delta
  cwd: string
  history: string[] = []
  private onChange?: (d: Delta) => void
  constructor(host: Host, delta?: Delta) {
    this.host = host
    this.delta = { killed: [...(delta?.killed ?? [])], locked: [...(delta?.locked ?? [])], deny: [...(delta?.deny ?? [])], late: [...(delta?.late ?? [])], fs: { ...(delta?.fs ?? {}) } }
    this.cwd = host.cwd
  }
  get win() { return this.host.os === 'windows' }
  get prompt() {
    if (this.win) return `${this.cwd}>`
    const home = '/home/' + this.host.user
    return `${this.host.user}@${this.host.name}:${this.cwd === home ? '~' : this.cwd}$ `
  }
  private changed() { this.onChange?.({ ...this.delta, fs: { ...this.delta.fs } }) }

  // ----- files -----
  private file(path: string): F | null {
    const d = this.delta.fs!
    const raw = this.host.files[path]
    const base = raw === undefined ? null : typeof raw === 'string' ? { c: raw } : raw
    if (Object.hasOwn(d, path) && d[path] === null) return null
    const ch = Object.hasOwn(d, path) ? d[path] : null
    if (!base && !ch) return null
    const x = { ...(base ?? {}), ...(ch ?? {}) } as { c?: string; m?: string; o?: string; g?: string; t?: string; s?: number; cert?: Cert }
    const c = x.c ?? ''
    return { c, m: x.m ?? '-rw-r--r--', o: x.o ?? 'root', g: x.g ?? x.o ?? 'root', t: x.t ?? 'Dec 01 09:00', s: ch && 'c' in ch && !base?.s ? c.length : (x.s ?? c.length), cert: x.cert }
  }
  private all(): string[] {
    return [...new Set([...Object.keys(this.host.files), ...Object.keys(this.delta.fs!)])].filter((p) => this.file(p)).sort()
  }
  private sep() { return this.win ? '\\' : '/' }
  private isDir(p: string) {
    if (p === '/' || /^[A-Z]:\\?$/i.test(p)) return true
    const pre = (p + this.sep()).toLowerCase()
    return this.all().some((f) => (this.win ? f.toLowerCase() : f).startsWith(this.win ? pre : p + '/'))
  }
  private abs(p: string): string {
    if (this.win) {
      let x = p.replace(/\//g, '\\')
      if (!/^[A-Z]:/i.test(x)) x = x.startsWith('\\') ? 'C:' + x : this.cwd.replace(/\\$/, '') + '\\' + x
      const out: string[] = []
      for (const s of x.split('\\')) { if (s === '..') { if (out.length > 1) out.pop() } else if (s && s !== '.') out.push(s) }
      const full = out.length === 1 ? out[0] + '\\' : out.join('\\')
      // Windows paths ignore case: use the spelling of the simulated disk
      return this.all().find((f) => f.toLowerCase() === full.toLowerCase()) ?? full
    }
    const x = p === '~' || p.startsWith('~/') ? '/home/' + this.host.user + p.slice(1) : p.startsWith('/') ? p : this.cwd + '/' + p
    const out: string[] = []
    for (const s of x.split('/')) { if (s === '..') out.pop(); else if (s && s !== '.') out.push(s) }
    return '/' + out.join('/')
  }
  /** Names directly inside a directory. */
  private children(dir: string): string[] {
    const pre = dir.endsWith(this.sep()) ? dir : dir + this.sep()
    const low = pre.toLowerCase()
    const set = new Set<string>()
    for (const f of this.all()) if (this.win ? f.toLowerCase().startsWith(low) : f.startsWith(pre)) set.add(f.slice(pre.length).split(this.sep())[0])
    return [...set].filter((x) => x && x !== '.keep').sort() // .keep only holds an empty directory in place
  }
  private expand(arg: string): string[] {
    if (!/[*?]/.test(arg)) return [arg]
    const i = arg.lastIndexOf(this.sep())
    const dir = i < 0 ? '' : arg.slice(0, i + 1)
    const re = glob(arg.slice(i + 1))
    const hits = this.children(this.abs(dir || '.')).filter((n) => re.test(n) && (!n.startsWith('.') || arg.slice(i + 1).startsWith('.'))).map((n) => dir + n)
    return hits.length ? hits : [arg]
  }
  private write(path: string, c: string, append = false) {
    const f = this.file(path)
    this.delta.fs![path] = { c: append && f ? f.c + c : c, m: f?.m ?? '-rw-r--r--', o: f?.o ?? this.host.user, g: f?.g ?? this.host.user, t: this.host.date?.slice(4, 16) ?? 'Dec 15 10:00' }
    this.changed()
  }
  private drop(path: string) {
    if (path in this.host.files) this.delta.fs![path] = null
    else delete this.delta.fs![path]
    this.changed()
  }
  complete(line: string): string {
    const m = /(\S*)$/.exec(line)!
    const w = m[1], i = w.lastIndexOf(this.sep())
    const dir = i < 0 ? '' : w.slice(0, i + 1), part = w.slice(i + 1)
    const hits = this.children(this.abs(dir || '.')).filter((n) => (this.win ? n.toLowerCase().startsWith(part.toLowerCase()) : n.startsWith(part)))
    if (!hits.length) return line
    let common = hits[0]
    for (const h of hits) while (!h.startsWith(common)) common = common.slice(0, -1)
    if (common.length < part.length) return line
    const end = hits.length === 1 && this.isDir(this.abs(dir + common)) ? this.sep() : hits.length === 1 ? ' ' : ''
    return line.slice(0, line.length - w.length) + dir + common + end
  }

  private procs() { return this.host.procs.filter((p) => !this.delta.killed!.includes(String(p.pid))) }
  private conns() {
    const alive = new Set(this.procs().map((p) => p.pid))
    return this.host.conns.filter((c) => alive.has(c.pid) && !this.delta.deny!.includes(c.remote.split(':')[0]))
  }
  private kill(pid: string): string {
    if (!this.procs().some((p) => String(p.pid) === pid)) return this.win ? `ERROR: The process "${pid}" not found.` : `kill: (${pid}) - No such process`
    this.delta.killed!.push(pid)
    this.changed()
    return this.win ? `SUCCESS: The process with PID ${pid} has been terminated.` : ''
  }

  /** Runs one line and returns what the terminal prints ('\f' = clear the screen). */
  run(line: string, onChange: (d: Delta) => void): string {
    this.onChange = onChange
    const text = line.trim()
    if (!text) return ''
    this.history.push(text)
    if (this.win) return this.pipeline(text)
    const out: string[] = []
    for (const part of splitOn(text, /^(;|&&)/)) if (part.trim()) out.push(this.pipeline(part.trim()))
    return out.filter(Boolean).join('\n')
  }
  private pipeline(text: string): string {
    let target = '', append = false
    const clean = text.replace(/\s*2>\s*(&1|\/dev\/null|nul)/gi, '')
    const parts = splitOn(clean, /^>>?/)
    if (parts.length > 1) { append = clean.includes('>>'); target = words(parts[1])[0] ?? '' }
    let input: string | null = null
    for (const stage of splitOn(parts[0], /^\|/)) {
      const r: string = this.stage(stage.trim(), input)
      input = r
    }
    const out = (input ?? '').replace(/\n$/, '')
    if (target) { this.write(this.abs(target), out + '\n', append); return '' }
    return out
  }
  private stage(text: string, input: string | null): string {
    const bare = text.replace(/^sudo\s+(-\S+\s+)*/, '')
    for (const c of this.host.canned ?? []) if (new RegExp(c.re, 'i').test(bare)) return c.out.replace(/^\n/, '')
    const w = words(bare)
    const cmd = (w.shift() ?? '').toLowerCase()
    if (!cmd) return ''
    return this.win ? this.windows(cmd.replace(/\.exe$/, ''), w, input) : this.linux(cmd.replace(/^\/(usr\/)?s?bin\//, ''), w, input)
  }
  /** Text of the files named in args, or the piped input. */
  private read(cmd: string, files: string[], input: string | null): { name: string; text: string; err?: string }[] {
    if (!files.length) return [{ name: '', text: input ?? '', err: input === null ? this.usage(cmd) : undefined }]
    return files.flatMap((a) => this.expand(a)).map((name) => {
      const p = this.abs(name), f = this.file(p)
      if (f) return { name, text: f.cert ? certText(f.cert) + '\n' : f.c }
      return { name, text: '', err: this.isDir(p) ? `${cmd}: ${name}: Is a directory` : `${cmd}: ${name}: No such file or directory` }
    })
  }
  private filterText(cmd: string, files: string[], input: string | null, fn: (l: string[]) => string[]): string {
    const r = this.read(cmd, files, input)
    return [...r.filter((x) => x.err).map((x) => x.err!), ...fn(r.flatMap((x) => lines(x.text)))].join('\n')
  }
  private ls(args: string[]): string {
    const flags = args.filter((a) => a.startsWith('-')).join('')
    const names = args.filter((a) => !a.startsWith('-')).flatMap((a) => this.expand(a))
    const long = flags.includes('l'), all = flags.includes('a') || flags.includes('A')
    const row = (path: string, label: string) => {
      const f = this.file(path)
      if (!long) return label
      if (!f) return `drwxr-xr-x ${pad('root', 9)}${pad('root', 9)}${lpad(4096, 8)} Dec 01 09:00 ${label}`
      return `${f.m} ${pad(f.o, 9)}${pad(f.g, 9)}${lpad(f.s, 8)} ${f.t} ${label}`
    }
    const out: string[] = []
    for (const n of names.length ? names : ['.']) {
      const p = this.abs(n)
      if (this.file(p)) { out.push(row(p, n)); continue }
      if (!this.isDir(p)) { out.push(`ls: cannot access '${n}': No such file or directory`); continue }
      if (names.length > 1) out.push(`${n}:`)
      const kids = this.children(p).filter((x) => all || !x.startsWith('.'))
      if (long) out.push(...kids.map((k) => row(p === '/' ? '/' + k : p + '/' + k, k)))
      else if (kids.length) out.push(kids.join('  '))
    }
    return out.join('\n')
  }
  private grep(args: string[], input: string | null): string {
    let flags = '', pattern: string | null = null, after = 0
    const files: string[] = []
    for (let i = 0; i < args.length; i++) {
      const a = args[i]
      if (/^-[AC]$/.test(a)) after = Number(args[++i]) || 0
      else if (a === '-e') pattern = args[++i] ?? ''
      else if (/^-[a-zA-Z]+$/.test(a)) flags += a.slice(1)
      else if (pattern === null) pattern = a
      else files.push(a)
    }
    if (pattern === null) return 'usage: grep [-ivcnorE] PATTERN [FILE]...\nexample: ' + this.ex('grep ', 'grep -i failed /var/log/auth.log')
    let re: RegExp
    try { re = new RegExp(flags.includes('F') ? pattern.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') : pattern.replace(/\\\|/g, '|'), flags.includes('i') ? 'gi' : 'g') } catch { return `grep: invalid pattern: ${pattern}` }
    const rec = /r/i.test(flags)
    const list = rec ? (files.length ? files : ['.']).flatMap((f) => { const p = this.abs(f); return this.file(p) ? [p] : this.all().filter((x) => x.startsWith(p === '/' ? '/' : p + '/')) }) : files
    const src = this.read('grep', list, input)
    const many = rec || src.length > 1
    const out: string[] = []
    for (const s of src) {
      if (s.err) { out.push(s.err); continue }
      const ls = lines(s.text)
      const hit = ls.map((l) => { re.lastIndex = 0; return re.test(l) !== flags.includes('v') })
      const pre = many ? s.name + ':' : ''
      if (flags.includes('c')) { out.push(pre + hit.filter(Boolean).length); continue }
      if (flags.includes('l')) { if (hit.some(Boolean)) out.push(s.name); continue }
      let left = 0
      ls.forEach((l, i) => {
        if (hit[i]) left = after + 1
        if (left-- <= 0) return
        if (flags.includes('o') && hit[i]) out.push(...[...l.matchAll(re)].filter((m) => m[0]).map((m) => pre + m[0]))
        else out.push(pre + (flags.includes('n') ? `${i + 1}:` : '') + l)
      })
    }
    return out.join('\n')
  }
  /** The help line of this task that starts with cmd (sudo ignored), else the generic example. */
  private ex(cmd: string, generic: string): string {
    return this.host.guide?.map(([c]) => c).find((c) => c.replace(/^sudo /, '').startsWith(cmd)) ?? generic
  }
  /** What a command needs, with a ready-to-type example, when it was run without the arguments it needs. */
  private usage(cmd: string): string {
    const u: Record<string, [string, string]> = {
      cat: ['cat FILE', 'cat notes.txt'], less: ['less FILE', 'less notes.txt'], more: ['more FILE', 'more notes.txt'], zcat: ['zcat FILE', 'zcat notes.txt'], strings: ['strings FILE', 'strings notes.txt'],
      head: ['head [-n N] FILE', 'head -n 20 notes.txt'], tail: ['tail [-n N] FILE', 'tail -n 20 notes.txt'], wc: ['wc [-l] FILE', 'wc -l notes.txt'], sort: ['sort FILE', 'sort notes.txt'], uniq: ['uniq FILE', 'uniq notes.txt'],
      cut: ['cut -d SEP -f N FILE', 'cut -d : -f 1 /etc/passwd'], awk: ["awk '{print $N}' FILE", "awk '{print $1}' notes.txt"], grep: ['grep [-i] TEXT FILE', 'grep -i failed /var/log/auth.log'],
      type: ['type FILE', 'type notes.txt'], findstr: ['findstr TEXT [FILE]', 'netstat -ano | findstr 445'], certutil: ['certutil -hashfile FILE SHA256', 'certutil -hashfile C:\\Windows\\System32\\svchost.exe SHA256'],
    }
    const [form, generic] = u[cmd] ?? [cmd, cmd]
    return `usage: ${form}\nexample: ${this.ex(cmd + ' ', generic)}`
  }
  private openssl(a: string[]): string {
    const opt = (n: string) => { const i = a.indexOf(n); return i < 0 ? '' : (a[i + 1] ?? '') }
    // the file may also come without -in (openssl x509 shop.crt): accepted, so the syntax never decides the task
    const named = opt('-in') || (a.filter((x, i) => i > 0 && !x.startsWith('-') && !['-in', '-CAfile', '-ext', '-out', '-inform', '-outform', '-nameopt'].includes(a[i - 1])).pop() ?? '')
    const how = [this.ex('openssl x509', 'openssl x509 -in FILE.crt -noout -text') + '   show a certificate', this.ex('openssl crl', 'openssl crl -in FILE.crl -noout -text') + '   show the revoked serial numbers', this.ex('openssl verify', 'openssl verify -CAfile CA.crt FILE.crt') + '   check the chain of trust and the dates']
    if (a[0] === 'x509' || a[0] === 'crl') {
      if (!named) return `usage: openssl ${a[0]} -in FILE -noout -text\nexample: ${a[0] === 'crl' ? how[1] : how[0]}`
      const f = this.file(this.abs(named))
      if (!f) return `Can't open "${named}" for reading, No such file or directory`
      if (a[0] === 'crl') return f.cert ? 'unable to load CRL\nThis file is a certificate. Use: openssl x509 -in ' + named + ' -noout -text' : f.c.replace(/\n$/, '')
      const c = f.cert
      if (!c) return 'unable to load certificate\nerror: no start line: Expecting: TRUSTED CERTIFICATE'
      const out: string[] = []
      if (a.includes('-text')) out.push(certText(c))
      if (a.includes('-serial')) out.push('serial=' + c.serial)
      if (a.includes('-subject')) out.push('subject=' + c.subject)
      if (a.includes('-issuer')) out.push('issuer=' + c.issuer)
      if (a.includes('-dates') || a.includes('-startdate')) out.push('notBefore=' + c.notBefore)
      if (a.includes('-dates') || a.includes('-enddate')) out.push('notAfter=' + c.notAfter)
      if (a.includes('-ext')) out.push(c.san ? `X509v3 Subject Alternative Name:\n    ${c.san}` : 'No extensions in certificate')
      return out.length ? out.join('\n') : certText(c)
    }
    if (a[0] === 'verify') {
      const name = a.filter((x, i) => i > 0 && !x.startsWith('-') && !a[i - 1].startsWith('-')).pop() ?? ''
      if (!name) return `usage: openssl verify -CAfile CA FILE\nexample: ${how[2]}`
      const f = this.file(this.abs(name))
      if (!f?.cert) return `Can't open "${name}" for reading, No such file or directory`
      return f.cert.verify.replaceAll('%', name)
    }
    return ['usage: openssl x509 | crl | verify (this simulation supports these three)', 'examples:', ...how.map((x) => '  ' + x)].join('\n')
  }
  private help(): string {
    const g = this.host.guide ?? []
    const w = Math.max(0, ...g.map(([c]) => c.length)) + 3
    const head = g.length ? ['Commands for this task (type them as shown. A word in CAPITALS is a placeholder: replace it with what you found):', ...g.map(([c, d]) => '  ' + pad(c, w) + d), '', 'All commands:'] : []
    return [...head, this.win ? WINDOWS_HELP : LINUX_HELP].join('\n')
  }
  /** "Dec 15 02:17" as a number (minutes order), the year of the simulation. */
  private when(t: string): number {
    const m = /^(\w{3})\s+(\d+)\s+(\d+):(\d+)/.exec(t)
    if (!m) return 0
    return Date.UTC(2026, 'JanFebMarAprMayJunJulAugSepOctNovDec'.indexOf(m[1]) / 3, Number(m[2]), Number(m[3]), Number(m[4]))
  }
  /** systemd: unit files in /etc/systemd/system and /lib/systemd/system, enabled = a link in multi-user.target.wants,
   *  running = a process with that unit. stop kills its processes, disable removes the link (both kept in the Delta). */
  private systemctl(a: string[]): string {
    const DIRS = ['/etc/systemd/system/', '/lib/systemd/system/'], WANTS = '/etc/systemd/system/multi-user.target.wants/'
    const units = [...new Set(this.all().filter((p) => DIRS.some((d) => p.startsWith(d) && !p.slice(d.length).includes('/')) && p.endsWith('.service')).map((p) => p.split('/').pop()!))].sort()
    const path = (u: string) => DIRS.map((d) => d + u).find((p) => this.file(p))
    const desc = (u: string) => /^Description=(.*)$/m.exec(this.file(path(u) ?? '')?.c ?? '')?.[1] ?? u
    const enabled = (u: string) => Boolean(this.file(WANTS + u))
    const running = (u: string) => this.procs().filter((p) => p.unit === u)
    const [verb = 'list-units', arg] = a
    if (['status', 'cat', 'stop', 'disable', 'is-enabled', 'is-active'].includes(verb) && !arg) return `usage: systemctl ${verb} NAME (the names are in systemctl list-units)\nexample: ${this.ex('systemctl ' + verb, 'systemctl ' + verb + ' NAME')}`
    const u = arg && !arg.includes('.') ? arg + '.service' : arg
    if (['status', 'cat', 'stop', 'disable', 'is-enabled', 'is-active'].includes(verb) && (!u || !path(u))) return `Unit ${u ?? ''} could not be found.`
    switch (verb) {
      case 'list-units': return ['UNIT                          LOAD   ACTIVE SUB     DESCRIPTION', ...units.filter((x) => running(x).length).map((x) => `${pad(x, 30)}loaded active running ${desc(x)}`), '', `${units.filter((x) => running(x).length).length} loaded units listed.`].join('\n')
      case 'list-unit-files': return ['UNIT FILE                     STATE', ...units.map((x) => `${pad(x, 30)}${enabled(x) ? 'enabled' : 'disabled'}`), '', `${units.length} unit files listed.`].join('\n')
      case 'cat': return `# ${path(u!)}\n${this.file(path(u!)!)!.c.replace(/\n$/, '')}`
      case 'is-enabled': return enabled(u!) ? 'enabled' : 'disabled'
      case 'is-active': return running(u!).length ? 'active' : 'inactive'
      case 'status': {
        const r = running(u!)
        return [`${r.length ? '●' : '○'} ${u} - ${desc(u!)}`, `     Loaded: loaded (${path(u!)}; ${enabled(u!) ? 'enabled' : 'disabled'})`, `     Active: ${r.length ? `active (running) since ${this.host.date?.slice(4, 10) ?? 'Dec 15'} ${r[0].start ?? '00:00'}` : 'inactive (dead)'}`, ...(r.length ? [`   Main PID: ${r[0].pid} (${r[0].cmd.split(' ')[0].split('/').pop()})`, `     CGroup: /system.slice/${u}`, ...r.map((p) => `             └─${p.pid} ${p.cmd}`)] : [])].join('\n')
      }
      case 'stop': running(u!).forEach((p) => this.kill(String(p.pid))); return ''
      case 'disable': if (!enabled(u!)) return ''; this.drop(WANTS + u); return `Removed "${WANTS}${u}".`
      case 'daemon-reload': return ''
      default: return 'systemctl: this simulation supports list-units, list-unit-files, status, cat, stop, disable, is-enabled, is-active and daemon-reload'
    }
  }
  private sockets(netstat: boolean): string {
    const P = (pid: number) => this.host.procs.find((p) => p.pid === pid)
    const name = (pid: number) => P(pid)?.name ?? (P(pid)?.cmd.split(' ')[0].split('/').pop() || '-')
    const rows = this.conns()
    if (netstat) return ['Proto Recv-Q Send-Q Local Address           Foreign Address         State       PID/Program name', ...rows.map((c) => `${pad(c.proto, 6)}${lpad(0, 6)}${lpad(0, 7)} ${pad(c.local, 24)}${pad(c.remote, 24)}${pad(c.state, 12)}${c.pid}/${name(c.pid)}`)].join('\n')
    return ['Netid  State        Local Address:Port        Peer Address:Port         Process', ...rows.map((c) => `${pad(c.proto, 7)}${pad(c.state === 'ESTABLISHED' ? 'ESTAB' : c.state, 13)}${pad(c.local, 26)}${pad(c.remote, 26)}users:(("${name(c.pid)}",pid=${c.pid}))`)].join('\n')
  }

  private linux(cmd: string, a: string[], input: string | null): string {
    const flags = a.filter((x) => /^-/.test(x)).join('')
    const names = a.filter((x) => !/^-/.test(x))
    const h = this.host
    const num = () => { const i = a.findIndex((x) => /^-n?\d*$/.test(x)); if (i < 0) return 10; const d = a[i].replace(/\D/g, ''); return Number(d || a[i + 1]) || 10 }
    const rest = () => { const i = a.indexOf('-n'); return names.filter((x) => !(i >= 0 && a[i + 1] === x)) }
    switch (cmd) {
      case 'help': case 'man': return this.help()
      case 'clear': return '\f'
      case 'history': return this.history.map((x, i) => `${lpad(i + 1, 5)}  ${x}`).join('\n')
      case 'pwd': return this.cwd
      case 'cd': {
        const p = this.abs(a[0] ?? '~')
        if (this.file(p)) return `bash: cd: ${a[0]}: Not a directory`
        if (!this.isDir(p) && p !== '/home/' + h.user) return `bash: cd: ${a[0]}: No such file or directory`
        this.cwd = p
        return ''
      }
      case 'ls': case 'll': return this.ls(cmd === 'll' ? ['-la', ...a] : a)
      case 'cat': case 'less': case 'more': case 'zcat': return this.read(cmd, names, input).map((x) => x.err ?? x.text.replace(/\n$/, '')).join('\n')
      case 'strings': return this.read(cmd, names, input).map((x) => x.err ?? x.text.replace(/\n$/, '')).join('\n')
      case 'head': { const n = num(); return this.filterText(cmd, rest(), input, (l) => l.slice(0, n)) }
      case 'tail': { const n = num(); return this.filterText(cmd, rest(), input, (l) => l.slice(-n)) }
      case 'grep': case 'egrep': case 'zgrep': return this.grep(a, input)
      case 'wc': return this.read(cmd, names, input).map((x) => x.err ?? (flags.includes('l') ? `${lines(x.text).length} ${x.name}` : `${lpad(lines(x.text).length, 5)} ${lpad(words(x.text).length, 5)} ${lpad(x.text.length, 6)} ${x.name}`).trimEnd()).join('\n')
      case 'sort': return this.filterText(cmd, names, input, (l) => {
        const s = l.slice().sort(flags.includes('n') ? (x, y) => (parseFloat(x) || 0) - (parseFloat(y) || 0) || (x < y ? -1 : 1) : undefined)
        if (flags.includes('r')) s.reverse()
        return flags.includes('u') ? [...new Set(s)] : s
      })
      case 'uniq': return this.filterText(cmd, names, input, (l) => {
        const o: [string, number][] = []
        for (const x of l) if (o.length && o[o.length - 1][0] === x) o[o.length - 1][1]++; else o.push([x, 1])
        return o.map(([x, n]) => (flags.includes('c') ? `${lpad(n, 7)} ${x}` : x))
      })
      case 'cut': {
        const opt = (n: string) => { const i = a.findIndex((x) => x.startsWith(n)); return i < 0 ? ['', -1] as const : a[i].length > 2 ? [a[i].slice(2), -1] as const : [a[i + 1] ?? '', i + 1] as const }
        const [d, di] = opt('-d'), [f, fi] = opt('-f')
        const files = a.filter((x, i) => !x.startsWith('-') && i !== di && i !== fi)
        const want = f.split(',').flatMap((x) => { const [s, e] = x.split('-'); return x.includes('-') ? Array.from({ length: (Number(e) || 40) - Number(s) + 1 }, (_, i) => Number(s) + i) : [Number(x)] })
        return this.filterText(cmd, files, input, (l) => l.map((x) => { const p = x.split(d || '\t'); return want.map((i) => p[i - 1]).filter((y) => y !== undefined).join(d || '\t') }))
      }
      case 'awk': {
        const m = /^(?:\/(.+)\/)?\s*\{\s*print\s+(.+?)\s*\}$/.exec((a.find((x) => x.includes('{')) ?? '').trim())
        if (!m) return "awk: this simulation supports awk '{print $1, $2}' and awk '/text/ {print $1}'"
        const fi = a.findIndex((x) => x.startsWith('-F'))
        const fs = fi < 0 ? '' : a[fi].slice(2) || a[fi + 1]
        const files = a.filter((x, i) => !x.startsWith('-') && !x.includes('{') && !(fi >= 0 && a[fi] === '-F' && i === fi + 1))
        return this.filterText(cmd, files, input, (l) => l.filter((x) => !m[1] || x.includes(m[1])).map((x) => {
          const p = fs ? x.split(fs) : x.trim().split(/\s+/)
          return m[2].split(/\s*,\s*/).map((e) => (e === '$0' ? x : e === '$NF' ? p[p.length - 1] : /^\$\d+$/.test(e) ? (p[Number(e.slice(1)) - 1] ?? '') : e.replace(/^"|"$/g, ''))).join(' ')
        }))
      }
      case 'find': {
        const roots: string[] = []
        for (const x of a) { if (x.startsWith('-')) break; roots.push(x) }
        const opt = (n: string) => { const i = a.indexOf(n); return i < 0 ? null : (a[i + 1] ?? '') }
        const name = opt('-name') ?? opt('-iname'), user = opt('-user'), perm = opt('-perm'), type = opt('-type'), mtime = opt('-mtime'), newer = opt('-newer')
        const ref = newer === null ? null : this.file(this.abs(newer))
        if (newer !== null && !ref) return `find: '${newer}': No such file or directory`
        if (mtime !== null && !/^[+-]?\d+$/.test(mtime)) return `find: invalid argument '${mtime}' to '-mtime'`
        const now = this.when(h.date?.slice(4, 16) ?? 'Dec 15 10:00')
        const bases = (roots.length ? roots : ['.']).map((r) => this.abs(r))
        return this.all().filter((p) => bases.some((b) => p === b || p.startsWith(b === '/' ? '/' : b + '/'))).filter((p) => {
          const f = this.file(p)!
          if (type === 'd' || p.endsWith('/.keep')) return false
          if (name && !glob(name).test(p.split('/').pop()!)) return false
          if (user && f.o !== user) return false
          if (perm && /4000|u=s|\/4/.test(perm) && f.m[3] !== 's') return false
          if (ref && this.when(f.t) <= this.when(ref.t)) return false
          if (mtime !== null) { const age = Math.floor((now - this.when(f.t)) / 864e5), n = Math.abs(Number(mtime)); if (mtime.startsWith('-') ? age >= n : mtime.startsWith('+') ? age <= n : age !== n) return false }
          return true
        }).join('\n')
      }
      case 'stat': return names.map((n) => { const f = this.file(this.abs(n)); return f ? `  File: ${n}\n  Size: ${f.s}\nAccess: ${f.m}  Owner: ${f.o}  Group: ${f.g}\nModify: ${f.t}` : `stat: cannot stat '${n}': No such file or directory` }).join('\n')
      case 'file': return names.flatMap((n) => this.expand(n)).map((n) => { const f = this.file(this.abs(n)); return !f ? `${n}: cannot open (No such file or directory)` : `${n}: ${f.cert ? 'PEM certificate' : f.c.startsWith('\x7fELF') ? 'ELF 64-bit LSB executable, x86-64, statically linked, stripped' : f.c.startsWith('#!') ? 'shell script, ASCII text executable' : 'ASCII text'}` }).join('\n')
      case 'sha256sum': case 'md5sum': return cmd === 'md5sum' ? 'md5sum: use sha256sum, MD5 is broken' : names.flatMap((n) => this.expand(n)).map((n) => { const f = this.file(this.abs(n)); return f ? `${sha256(f.c)}  ${n}` : `sha256sum: ${n}: No such file or directory` }).join('\n')
      case 'echo': return a.filter((x) => x !== '-n' && x !== '-e').join(' ')
      case 'touch': names.forEach((n) => this.write(this.abs(n), '', true)); return ''
      case 'mkdir': names.forEach((n) => this.write(this.abs(n) + '/.keep', '')); return ''
      case 'cp': case 'mv': {
        const src = names.slice(0, -1).flatMap((n) => this.expand(n)), dst = names[names.length - 1]
        if (!src.length) return `${cmd}: missing file operand\nusage: ${cmd} SOURCE DESTINATION\nexample: ${this.ex(cmd + ' ', cmd + ' notes.txt /tmp/')}`
        const d = this.abs(dst), out: string[] = []
        for (const s of src) {
          const p = this.abs(s), f = this.file(p)
          if (!f) { out.push(`${cmd}: cannot stat '${s}': No such file or directory`); continue }
          const to = this.isDir(d) || dst.endsWith('/') ? d + '/' + p.split('/').pop() : d
          this.write(to, f.c)
          this.delta.fs![to]!.m = f.m
          if (cmd === 'mv') this.drop(p)
        }
        this.changed()
        return out.join('\n')
      }
      case 'rm': {
        const out: string[] = []
        for (const n of names.flatMap((x) => this.expand(x))) {
          const p = this.abs(n)
          if (this.file(p)) { this.drop(p); const dir = p.slice(0, p.lastIndexOf('/')); if (dir && !this.isDir(dir)) this.write(dir + '/.keep', '') } // the directory stays, as in a real shell
          else if (this.isDir(p)) {
            if (!/r/i.test(flags)) out.push(`rm: cannot remove '${n}': Is a directory`)
            else if (p === '/') out.push("rm: it is dangerous to operate recursively on '/'")
            else this.all().filter((f) => f.startsWith(p + '/')).forEach((f) => this.drop(f))
          } else if (!flags.includes('f')) out.push(`rm: cannot remove '${n}': No such file or directory`)
        }
        return out.join('\n')
      }
      case 'chmod': case 'chown': {
        const [mode, ...files] = a.filter((x) => !/^-[Rv]+$/.test(x))
        return files.flatMap((n) => this.expand(n)).map((n) => {
          const p = this.abs(n), f = this.file(p)
          if (!f) return `${cmd}: cannot access '${n}': No such file or directory`
          const cur = { c: f.c, m: f.m, o: f.o, g: f.g, t: f.t }
          if (cmd === 'chown') { const [o, g] = mode.split(':'); if (o) cur.o = o; if (g) cur.g = g }
          else if (/^[0-7]{3,4}$/.test(mode)) cur.m = '-' + [...mode.slice(-3)].map((d) => ['---', '--x', '-w-', '-wx', 'r--', 'r-x', 'rw-', 'rwx'][Number(d)]).join('')
          else if (/^[a-z]*-x$/.test(mode)) cur.m = cur.m.replace(/[xs]/g, '-')
          else return `chmod: use an octal mode in this simulation, for example: chmod 600 ${n}`
          this.delta.fs![p] = cur
          this.changed()
          return ''
        }).filter(Boolean).join('\n')
      }
      case 'ps': return ['USER         PID  PPID %CPU %MEM START   COMMAND', ...this.procs().map((p) => `${pad(p.user, 9)}${lpad(p.pid, 7)}${lpad(p.ppid ?? 1, 6)}${lpad(p.cpu ?? '0.0', 5)}${lpad(p.mem ?? '0.1', 5)} ${pad(p.start ?? 'Dec01', 8)}${p.cmd}`)].join('\n')
      case 'top': case 'htop': return this.linux('ps', ['aux'], null)
      case 'pstree': return this.linux('ps', ['-ef'], null)
      case 'kill': return names.length ? names.map((p) => this.kill(p)).filter(Boolean).join('\n') : `kill: usage: kill [-9] PID (the PID is the number in ps aux)\nexample: ${this.ex('kill ', 'sudo kill -9 PID')}`
      case 'pkill': case 'killall': { const hit = this.procs().filter((p) => p.cmd.includes(names[0] ?? '\0')); hit.forEach((p) => this.kill(String(p.pid))); return hit.length || cmd === 'pkill' ? '' : `${names[0]}: no process found` }
      case 'ss': return this.sockets(false)
      case 'netstat': return this.sockets(true)
      case 'lsof': return this.sockets(true)
      case 'crontab': {
        const i = a.indexOf('-u'), u = i < 0 ? h.user : (a[i + 1] ?? h.user), p = `/var/spool/cron/crontabs/${u}`
        if (flags.includes('r')) { if (!this.file(p)) return `no crontab for ${u}`; this.drop(p); return '' }
        if (flags.includes('e')) return 'crontab: no editor in this simulation. Use crontab -r, or work on the file in /var/spool/cron/crontabs/'
        return this.file(p)?.c.replace(/\n$/, '') ?? `no crontab for ${u}`
      }
      case 'passwd': case 'usermod': {
        const u = names[names.length - 1]
        if (!/l/i.test(flags) || !u) return `${cmd}: this simulation supports locking: passwd -l USER or usermod -L USER`
        if (!(this.file('/etc/passwd')?.c ?? '').split('\n').some((l) => l.startsWith(u + ':'))) return `${cmd}: user '${u}' does not exist`
        if (!this.delta.locked!.includes(u)) this.delta.locked!.push(u)
        this.changed()
        return cmd === 'passwd' ? 'passwd: password expiry information changed.' : ''
      }
      case 'ufw': case 'iptables': {
        if (cmd === 'ufw' ? a[0] === 'status' : /-[LS]/.test(a[0] ?? '')) return cmd === 'ufw' ? ['Status: active', '', 'To                         Action      From', '--                         ------      ----', ...this.delta.deny!.map((x) => `${pad('Anywhere', 27)}DENY        ${x}`), '22/tcp                     ALLOW       Anywhere', '443/tcp                    ALLOW       Anywhere', ...this.delta.late!.map((x) => `${pad('Anywhere', 27)}DENY        ${x}`)].join('\n') : ['Chain INPUT (policy ACCEPT)', 'target     prot opt source               destination', ...this.delta.deny!.map((x) => `DROP       all  --  ${pad(x, 21)}anywhere`)].join('\n')
        const ip = a.find((x) => /^\d+\.\d+\.\d+\.\d+(\/32)?$/.test(x))?.replace('/32', '')
        const block = cmd === 'ufw' ? a.includes('deny') || a.includes('reject') : a.includes('DROP') || a.includes('REJECT')
        if (!ip || !block) return cmd === 'ufw' ? 'ERROR: Wrong number of arguments. Example: ufw deny from 198.51.100.9' : "iptables: try: iptables -A INPUT -s 198.51.100.9 -j DROP"
        // ufw reads its rules from the top and the first match wins: a plain "ufw deny" is appended below the ALLOW rules
        // for 22 and 443, so it does not stop SSH or HTTPS from that address. "ufw insert 1 deny" puts it on top.
        // iptables here has no ALLOW rules before it (policy ACCEPT), so -A and -I both work.
        const top = cmd !== 'ufw' || a[0] === 'insert'
        const list = top ? this.delta.deny! : this.delta.late!
        if (!list.includes(ip) && !this.delta.deny!.includes(ip)) list.push(ip)
        if (top) this.delta.late = this.delta.late!.filter((x) => x !== ip)
        this.changed()
        return cmd === 'ufw' ? (top ? 'Rule inserted' : 'Rule added') : ''
      }
      case 'ip': case 'ifconfig': return `1: lo: <LOOPBACK,UP> mtu 65536\n    inet 127.0.0.1/8 scope host lo\n2: eth0: <BROADCAST,MULTICAST,UP> mtu 1500\n    inet ${h.ip}/24 scope global eth0`
      case 'hostname': return h.name
      case 'whoami': return h.user
      case 'id': { const u = names[0] ?? h.user; return `uid=${u === 'root' ? 0 : 1001}(${u}) gid=${u === 'root' ? 0 : 1001}(${u})${u === h.user ? ' groups=1001(' + u + '),27(sudo)' : ''}` }
      case 'uname': return `Linux ${h.name} 6.8.0-49-generic x86_64 GNU/Linux`
      case 'date': return h.date ?? 'Tue Dec 15 10:00:00 UTC 2026'
      case 'openssl': return this.openssl(a)
      case 'diff': {
        const [x, y] = names.map((n) => this.file(this.abs(n)))
        if (names.length !== 2) return 'diff: usage: diff FILE1 FILE2'
        if (!x || !y) return `diff: ${!x ? names[0] : names[1]}: No such file or directory`
        const lx = lines(x.c), ly = lines(y.c)
        return [...lx.filter((l) => !ly.includes(l)).map((l) => '< ' + l), ...(lx.some((l) => !ly.includes(l)) && ly.some((l) => !lx.includes(l)) ? ['---'] : []), ...ly.filter((l) => !lx.includes(l)).map((l) => '> ' + l)].join('\n')
      }
      case 'systemctl': return this.systemctl(a.filter((x) => !x.startsWith('-')))
      case 'service': case 'journalctl': case 'last': case 'lastb': case 'who': case 'w': return `${cmd}: nothing more to show on this host`
      case 'ping': return `PING ${names[0] ?? ''}: ICMP is filtered in this simulation`
      case 'nano': case 'vi': case 'vim': return `${cmd}: no editor in this simulation. Use cat to read and rm, cp, mv or echo to change files`
      default: return `${cmd}: command not found (type "help" for the list)`
    }
  }

  private windows(cmd: string, a: string[], input: string | null): string {
    const h = this.host
    const names = a.filter((x) => !/^[/-][a-z]/i.test(x))
    switch (cmd) {
      case 'help': case '?': return this.help()
      case 'cls': return '\f'
      case 'cd': { if (!names[0]) return this.cwd; const p = this.abs(names[0]); if (!this.isDir(p)) return 'The system cannot find the path specified.'; this.cwd = p; return '' }
      case 'dir': {
        if (a.some((x) => /^\/s$/i.test(x))) {
          // dir [path\][pattern] /s: every matching file below the path, with its time and size (as /s in cmd.exe)
          const arg = names[0] ?? '.', isD = !/[*?]/.test(arg) && this.isDir(this.abs(arg))
          const base = isD ? this.abs(arg) : this.abs(arg.includes('\\') ? arg.slice(0, arg.lastIndexOf('\\')) || '\\' : '.'), pat = isD ? '*' : arg.split('\\').pop()!
          const re = new RegExp('^' + pat.replace(/[.+^${}()|[\]]/g, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.') + '$', 'i'), pre = base.replace(/\\$/, '').toLowerCase() + '\\'
          const hits = this.all().filter((f) => f.toLowerCase().startsWith(pre) && !f.endsWith('\\.keep') && re.test(f.split('\\').pop()!))
          return hits.length ? hits.map((f) => { const x = this.file(f)!; return `${x.t}  ${lpad(x.s, 12)} ${f}` }).join('\n') : 'File Not Found'
        }
        const p = this.abs(names[0] ?? '.')
        if (!this.isDir(p)) { const f = this.file(p); return f ? `${f.t}  ${lpad(f.s, 12)} ${p.split('\\').pop()}` : 'File Not Found' }
        const kids = this.children(p)
        return [` Directory of ${p}`, '', ...kids.map((k) => { const f = this.file(this.abs(p.replace(/\\$/, '') + '\\' + k)); return f ? `${f.t}  ${lpad(f.s, 12)} ${k}` : `Dec 01 09:00  ${pad('   <DIR>', 12)} ${k}` })].join('\n')
      }
      case 'type': case 'more': return names.length ? names.map((n) => { const f = this.file(this.abs(n)); return f ? (f.cert ? certText(f.cert) : f.c.replace(/\n$/, '')) : this.isDir(this.abs(n)) ? 'Access is denied. (This is a folder: use dir ' + n + ')' : 'The system cannot find the file specified.' }).join('\n') : (input ?? this.usage('type'))
      case 'findstr': case 'find': {
        if (!names[0]) return this.usage('findstr')
        const pat = names[0], ci = a.some((x) => /^\/i$/i.test(x)), inv = a.some((x) => /^\/v$/i.test(x))
        const text = names[1] ? (this.file(this.abs(names[1]))?.c ?? '') : (input ?? '')
        const pats = pat.split(' ').filter(Boolean).map((x) => (ci ? x.toLowerCase() : x))
        return lines(text).filter((l) => pats.some((x) => (ci ? l.toLowerCase() : l).includes(x)) !== inv).join('\n')
      }
      case 'ipconfig': {
        const gw = h.ip.replace(/\.\d+$/, '.1'), all = a.some((x) => /^\/all$/i.test(x))
        const mac = h.mac ?? '00-50-56-' + h.ip.split('.').slice(1).map((x) => Number(x).toString(16).padStart(2, '0')).join('-')
        const more = all ? `   Physical Address. . . . . . . . . : ${mac.toUpperCase()}\n   DHCP Enabled. . . . . . . . . . . : Yes\n` : ''
        const tail = all ? `\n   DHCP Server . . . . . . . . . . . : ${gw}\n   DNS Servers . . . . . . . . . . . : ${h.ip.replace(/\.\d+\.\d+$/, '.30.53')}` : ''
        return `Windows IP Configuration${all ? `\n\n   Host Name . . . . . . . . . . . . : ${h.name}` : ''}\n\nEthernet adapter Ethernet0:\n${more}   IPv4 Address. . . . . . . . . . . : ${h.ip}\n   Subnet Mask . . . . . . . . . . . : 255.255.255.0\n   Default Gateway . . . . . . . . . : ${gw}${tail}`
      }
      case 'netstat': return ['Active Connections', '', '  Proto  Local Address          Foreign Address        State           PID', ...this.conns().map((c) => `  ${pad(c.proto.toUpperCase(), 7)}${pad(c.local, 23)}${pad(c.remote, 23)}${pad(c.state, 16)}${c.pid}`)].join('\n')
      case 'tasklist': return ['Image Name                     PID User Name              CPU %', '========================= ======== ==================== =======', ...this.procs().map((p) => `${pad(p.cmd, 26)}${lpad(p.pid, 8)} ${pad(p.user, 21)}${lpad(p.cpu ?? '0', 6)}`)].join('\n')
      case 'taskkill': { const i = a.findIndex((x) => /^\/pid$/i.test(x)); return i < 0 ? `ERROR: Invalid syntax.\nusage: taskkill /PID PID /F (the PID is in tasklist)\nexample: ${this.ex('taskkill', 'taskkill /PID PID /F')}` : this.kill(a[i + 1] ?? '') }
      case 'certutil': { const n = names.find((x) => !/^(sha256|md5|sha1)$/i.test(x)); const f = n ? this.file(this.abs(n)) : null; return f ? `SHA256 hash of ${n}:\n${sha256(f.c)}\nCertUtil: -hashfile command completed successfully.` : n ? 'CertUtil: The system cannot find the file specified.' : this.usage('certutil') }
      case 'whoami': return `halden\\${h.user}`
      case 'hostname': return h.name
      case 'date': return h.date ?? 'Tue 12/15/2026'
      case 'echo': return a.join(' ')
      case 'schtasks': return 'INFO: There are no scheduled tasks that need attention.'
      case 'arp': return /^-a$/i.test(a[0] ?? '') ? 'No ARP Entries Found.' : 'Displays the ARP cache. Use: arp -a'
      case 'net': return 'The command completed successfully.'
      default: return `'${cmd}' is not recognized as an internal or external command (type "help" for the list).`
    }
  }
}
