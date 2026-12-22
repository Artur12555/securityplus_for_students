import { createServer } from 'node:http'
import { existsSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { closeDatabase, readArticles, setRead, transaction } from './database.mjs'
import { practice } from './practice.mjs'
import { pbq } from './pbq.mjs'
import { flashcards, PROGRESS_LIMIT } from './glossary.mjs'

const root = path.join(import.meta.dirname, '..')
const dist = path.join(root, 'dist')
const articles = path.join(root, 'content', 'articles')
const catalog = JSON.parse(readFileSync(path.join(articles, 'articles.json'), 'utf8')).articles
const overview = (a, read) => ({ ...a, pdf: Boolean(a.pdf), read: read.has(a.id) })
const missing = { code: 404, body: { status: 'not_found' } }
const invalid = { code: 400, body: { status: 'invalid' } }
const mime = { '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.svg': 'image/svg+xml', '.html': 'text/html; charset=utf-8' }
const page = /^\/(?:artykuly(?:\/[a-z0-9-]+)?|cwiczenia(?:\/(?:statystyki|sesja|raport\/[a-f0-9]{12}|pbq(?:\/[a-z0-9-]+)?))?|skroty|fiszki)$/

function get(url) {
  const { pathname, searchParams } = url
  if (pathname === '/api/healthz') return { code: 200, body: { status: 'ok' } }
  if (pathname === '/api/articles') {
    const read = readArticles()
    return { code: 200, body: { articles: catalog.map((a) => overview(a, read)) } }
  }
  const match = /^\/api\/articles\/([a-z0-9-]+)(\/pdf)?$/.exec(pathname)
  if (match) {
    const a = catalog.find((item) => item.id === match[1])
    if (!a) return missing
    if (match[2]) {
      if (!a.pdf) return missing
      return { code: 200, file: path.join(articles, a.id, a.pdf), type: 'application/pdf', download: a.pdf }
    }
    const html = readFileSync(path.join(articles, a.id, 'article.html'), 'utf8')
    return { code: 200, body: { article: overview(a, readArticles()), html } }
  }
  if (pathname === '/api/glossary') return flashcards('glossary')
  if (pathname === '/api/flashcards/progress') return flashcards('load')
  const quiz = /^\/api\/practice\/(status|session|stats)$/.exec(pathname)
  if (quiz) return practice(quiz[1], searchParams)
  const task = /^\/api\/practice\/pbq(?:\/([a-z0-9-]+))?$/.exec(pathname)
  if (task) return pbq(task[1] ? 'item' : 'list', searchParams, null, task[1])

  // Only serve the built UI and its assets. Source, answer keys and progress stay outside dist.
  const asset = /^\/(?:assets\/[\w.-]+|favicon\.svg)$/.test(pathname)
  if (!asset && !page.test(pathname)) return missing
  const file = path.join(dist, asset ? pathname.slice(1) : 'index.html')
  const type = mime[path.extname(file)]
  return type && existsSync(file) ? { code: 200, file, type } : missing
}

function post({ pathname, searchParams }, body) {
  const mark = /^\/api\/articles\/([a-z0-9-]+)\/read$/.exec(pathname)
  if (mark) {
    if (!catalog.some((a) => a.id === mark[1])) return missing
    if (typeof body.read !== 'boolean') return invalid
    setRead(mark[1], body.read)
    return { code: 200, body: { read: body.read } }
  }
  const quiz = /^\/api\/practice\/(start|answer|pbq-answer|flag|tick|finish|discard)$/.exec(pathname)
  if (quiz) return practice(quiz[1], searchParams, body)
  const task = /^\/api\/practice\/pbq\/(save|check|solution)$/.exec(pathname)
  if (task) return pbq(task[1], searchParams, body)
  if (pathname === '/api/flashcards/progress') return flashcards('save', body)
  return missing
}

async function parseBody(req, limit = 256 * 1024) {
  if (req.headers['content-type']?.split(';')[0] !== 'application/json') return null
  let size = 0
  const chunks = []
  for await (const chunk of req) {
    size += chunk.length
    if (size > limit) return null
    chunks.push(chunk)
  }
  try {
    const value = JSON.parse(Buffer.concat(chunks).toString('utf8'))
    return value && typeof value === 'object' && !Array.isArray(value) ? value : null
  } catch {
    return null
  }
}

async function handle(req) {
  const host = req.headers.host
  if (!/^(?:127\.0\.0\.1|localhost|\[::1\])(?::\d+)?$/i.test(host)) return invalid
  const origin = 'http://' + host
  const url = new URL(req.url, origin)
  const navigation = req.method === 'GET' && (url.pathname === '/' || page.test(url.pathname))
  if (!navigation && ((req.headers.origin && req.headers.origin !== origin) || req.headers['sec-fetch-site'] === 'cross-site')) {
    return { code: 403, body: { status: 'forbidden' } }
  }
  if (req.method === 'GET' || req.method === 'HEAD') {
    if (url.pathname === '/') return { code: 302, location: '/artykuly' }
    if (url.pathname === '/api/practice/session') return transaction(() => get(url))
    return get(url)
  }
  if (req.method !== 'POST') return { code: 405, body: { status: 'method' } }
  // The flashcard progress of all 787 cards can outgrow the default limit.
  const data = await parseBody(req, url.pathname === '/api/flashcards/progress' ? PROGRESS_LIMIT : undefined)
  return data ? transaction(() => post(url, data)) : invalid
}

if (!existsSync(path.join(dist, 'index.html'))) {
  console.error('Uruchom npm run build przed npm start.')
  process.exit(1)
}

const app = createServer(async (req, res) => {
  res.setHeader('Cache-Control', 'no-store')
  res.setHeader('X-Content-Type-Options', 'nosniff')
  res.setHeader('Content-Security-Policy', "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; frame-ancestors 'none'; base-uri 'none'; object-src 'none'")
  try {
    const { code, body, file, type, download, location } = await handle(req)
    if (location) return res.writeHead(code, { Location: location }).end()
    const result = file ? readFileSync(file) : Buffer.from(JSON.stringify(body))
    if (download) res.setHeader('Content-Disposition', 'attachment; filename="' + download + '"')
    res.writeHead(code, { 'Content-Type': type || 'application/json; charset=utf-8', 'Content-Length': result.length })
    res.end(req.method === 'HEAD' ? undefined : result)
  } catch (error) {
    console.error(error)
    res.writeHead(500, { 'Content-Type': 'application/json' }).end('{"status":"error"}')
  }
})
app.listen(Number(process.env.PORT ?? 8787), process.env.CONTAINER === '1' ? '0.0.0.0' : '127.0.0.1', () => {
  console.log(`Security+  http://127.0.0.1:${app.address().port}`)
})

function stop() {
  app.close(() => closeDatabase())
}
process.once('SIGINT', stop)
process.once('SIGTERM', stop)
