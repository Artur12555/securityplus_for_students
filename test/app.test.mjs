import { test } from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { spawn } from 'node:child_process'
import { mkdtempSync, rmSync, readFileSync, readdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'

async function localApp(t) {
  const dir = mkdtempSync(path.join(tmpdir(), 'securityplus-'))
  let server, base
  async function stop() {
    if (!server || server.exitCode !== null || server.signalCode !== null) return
    const exited = once(server, 'exit')
    server.kill()
    await exited
  }
  async function restart() {
    await stop()
    server = spawn(process.execPath, ['server/server.mjs'], {
      env: { ...process.env, DATA_DIR: dir, PORT: '0', CONTAINER: '0' },
      stdio: ['ignore', 'pipe', 'inherit'],
    })
    for await (const chunk of server.stdout) {
      base = chunk.toString().match(/http:\/\/127\.0\.0\.1:\d+/)?.[0]
      if (base) return
    }
    throw new Error('Server did not start. Run npm run build first.')
  }
  t.after(async () => {
    await stop()
    rmSync(dir, { recursive: true, force: true })
  })
  await restart()
  const visit = (url, opts) => fetch(base + url, opts)
  const call = async (route, body, status = 200) => {
    const response = await visit('/api/' + route, body === undefined ? {} : {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
    })
    assert.equal(response.status, status, route)
    return response.json()
  }
  return { restart, visit, call, quiz: (route, ...args) => call('practice/' + route, ...args) }
}

test('two public sections, local assets, no accounts or shared state', async (t) => {
  const { visit } = await localApp(t)
  for (const url of ['/', '/artykuly', '/cwiczenia', '/cwiczenia/pbq', '/cwiczenia/statystyki']) {
    const response = await visit(url)
    assert.equal(response.status, 200)
    assert.equal(response.headers.get('set-cookie'), null)
    for (const [, asset] of (await response.text()).matchAll(/(?:src|href)="(\/[^"]+)"/g)) {
      assert.equal((await visit(asset)).status, 200, asset)
    }
  }
  for (const url of ['/login', '/plan', '/prezentacja', '/testy', '/pomoc', '/laboratoria', '/api/me',
    '/api/practice/admin', '/api/login', '/api/plan', '/data/progress.sqlite', '/content/practice/m01.json']) {
    assert.equal((await visit(url)).status, 404, url)
  }
  assert.equal((await visit('/api/practice/start', { method: 'POST', headers: { Origin: 'https://other.example' } })).status, 403)
})

test('all articles, diagrams, PDF downloads and persistent reading status', async (t) => {
  const { restart, call, visit } = await localApp(t)
  const { articles } = await call('articles')
  assert.equal(articles.length, 10)
  for (const { id, read } of articles) {
    assert.equal(read, false)
    assert.match((await call('articles/' + id)).html, /<svg/)
    const pdf = await visit('/api/articles/' + id + '/pdf')
    assert.match(pdf.headers.get('content-disposition'), /attachment/)
    assert.equal(Buffer.from(await pdf.arrayBuffer()).subarray(0, 5).toString(), '%PDF-')
  }
  const route = 'articles/' + articles[0].id
  await call(route + '/read', { read: true })
  await restart()
  assert.equal((await call(route)).article.read, true)
  await call(route + '/read', { read: false })
  assert.equal((await call('articles')).articles[0].read, false)
})

test('1000 bilingual questions with valid options and answer keys', () => {
  const folder = 'content/practice'
  const ids = new Set()
  for (const file of readdirSync(folder).filter((f) => /^m\d\d\.json$/.test(f))) {
    const questions = (name) => JSON.parse(readFileSync(path.join(folder, name), 'utf8')).questions
    const translated = new Map(questions('en/' + file).map((q) => [q.id, q]))
    for (const q of questions(file)) {
      assert.ok(!ids.has(q.id))
      ids.add(q.id)
      for (const item of [q, translated.get(q.id)]) {
        assert.ok(item?.question && item.justification && item.options.length === 4, q.id)
      }
      const key = [q.correct].flat()
      assert.ok(key.length >= 1 && key.length <= 2 && key.every((i) => Number.isInteger(i) && i >= 0 && i < 4))
    }
  }
  assert.equal(ids.size, 1000)
})

test('learn, switch languages, restart, resume, finish, review, filter by lesson', async (t) => {
  const { quiz, restart } = await localApp(t)
  const status = await quiz('status')
  assert.equal(status.modules.length, 16)
  assert.equal(status.total, 1000)
  assert.equal(status.seen, 0)
  const { id, items } = await quiz('start', { mode: 'quick' })
  assert.equal(items.length, 10)
  assert.equal(items[0].correct, undefined)
  const first = { id, k: 0, choice: items[0].multi ? [0, 1] : [0] }
  const { item } = await quiz('answer', first)
  assert.ok(item.justification)
  await quiz('answer', first, 409)
  await quiz('flag', { id, k: 0, flagged: true })
  await quiz('tick', { id, pos: 2 })
  await restart()
  const { session } = await quiz('session?lang=en')
  assert.equal(session.id, id)
  assert.equal(session.pos, 2)
  assert.equal(session.title, 'Quick ten')
  assert.equal(session.items[0].qid, item.qid)
  assert.deepEqual(session.items[0].choice, first.choice)
  assert.ok(session.items[0].flagged)
  assert.equal((await quiz('finish', { id })).session.score.answered, 1)
  assert.equal((await quiz('stats')).history[0].id, id)
  assert.equal((await quiz('session?id=' + id)).session.items[0].ok, item.ok)
  const review = await quiz('start', { mode: 'review' })
  assert.equal(review.items[0].qid, item.qid)
  await quiz('discard', { id: review.id })
  const custom = await quiz('start', { mode: 'custom', lessons: ['1.1'], count: 3, onlyNew: true })
  assert.equal(custom.items.length, 3)
  assert.ok(custom.items.every((q) => q.lesson === '1.1' && q.qid !== item.qid))
})

test('35 practical tasks, saved drafts, feedback and practice exams', async (t) => {
  const { quiz, restart } = await localApp(t)
  const { items } = await quiz('pbq')
  assert.equal(items.length, 35)
  for (const { id } of items) {
    const { scenario } = await quiz('pbq/' + id)
    assert.ok(scenario.panels.length)
    assert.equal(scenario.explain, undefined)
    const result = await quiz('pbq/check', { id, answers: {} })
    assert.ok(result.max > 0 && result.checks.length > 0, id)
    const feedback = await quiz('pbq/solution', { id, answers: {} })
    assert.ok(feedback.explain && feedback.answers)
  }
  const draft = { id: items[0].id, answers: { example: 'A' } }
  await quiz('pbq/save', draft)
  await restart()
  assert.deepEqual((await quiz('pbq/' + draft.id)).answers, draft.answers)
  const exam = await quiz('start', { mode: 'exam' })
  assert.equal(exam.items.length, 90)
  assert.equal(exam.items.filter((q) => q.pbq).length, 4)
  assert.equal(exam.limit, 5400)
  await quiz('pbq/check', draft, 409)
  await quiz('pbq-answer', { id: exam.id, k: 0, answers: {} })
  const q = exam.items[4]
  const { item } = await quiz('answer', { id: exam.id, k: 4, choice: q.multi ? [1, 2] : [2] })
  assert.equal(item.correct, undefined)
  const { session } = await quiz('finish', { id: exam.id })
  assert.ok(session.items[4].justification)
  assert.equal(session.score.pbqs, 4)
  assert.equal(session.score.answered, 1)
  const practical = await quiz('start', { mode: 'pbq' })
  assert.equal(practical.items.length, 4)
  assert.equal(practical.limit, 2400)
})
