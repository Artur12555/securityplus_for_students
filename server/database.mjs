import { DatabaseSync } from 'node:sqlite'
import { mkdirSync } from 'node:fs'
import path from 'node:path'

const dir = process.env.DATA_DIR || path.join(import.meta.dirname, '..', 'data')
mkdirSync(dir, { recursive: true, mode: 0o700 })
const db = new DatabaseSync(path.join(dir, 'progress.sqlite'))
db.exec(`
  PRAGMA busy_timeout = 5000;
  CREATE TABLE IF NOT EXISTS progress (
    name TEXT PRIMARY KEY,
    value TEXT NOT NULL CHECK (json_valid(value))
  );
  CREATE TABLE IF NOT EXISTS sessions (
    id TEXT PRIMARY KEY,
    created TEXT NOT NULL,
    value TEXT NOT NULL CHECK (json_valid(value))
  );
  CREATE TABLE IF NOT EXISTS articles (
    id TEXT PRIMARY KEY,
    read_at TEXT NOT NULL
  );
`)

// The session, the question history and PBQ results change together.
// All database work is synchronous. The request body is read before BEGIN.
export function transaction(fn) {
  db.exec('BEGIN IMMEDIATE')
  try {
    const result = fn()
    db.exec('COMMIT')
    return result
  } catch (error) {
    db.exec('ROLLBACK')
    throw error
  }
}

const get = db.prepare('SELECT value FROM progress WHERE name = ?')
const put = db.prepare('INSERT INTO progress VALUES (?, ?) ON CONFLICT(name) DO UPDATE SET value = excluded.value')
const one = db.prepare('SELECT value FROM sessions WHERE id = ?')
const all = db.prepare('SELECT value FROM sessions ORDER BY created, rowid')
const putSession = db.prepare('INSERT INTO sessions VALUES (?, ?, ?) ON CONFLICT(id) DO UPDATE SET value = excluded.value')
const decode = (row) => row ? JSON.parse(row.value) : null

export const loadState = () => decode(get.get('questions')) ?? { q: {}, active: null }
export const saveState = (state) => put.run('questions', JSON.stringify(state))
export const loadFlashcards = () => decode(get.get('flashcards'))
export const saveFlashcards = (data) => put.run('flashcards', JSON.stringify(data))
export const loadPbq = () => decode(get.get('pbq')) ?? { items: {} }
export const savePbq = (data) => put.run('pbq', JSON.stringify(data))
export const loadSession = (id) => id ? decode(one.get(id)) : null
export const saveSession = (s) => putSession.run(s.id, s.createdAt, JSON.stringify(s))
export const listSessions = () => all.all().map(decode)

const reads = db.prepare('SELECT id FROM articles')
const mark = db.prepare('INSERT OR IGNORE INTO articles VALUES (?, ?)')
const unmark = db.prepare('DELETE FROM articles WHERE id = ?')
export const readArticles = () => new Set(reads.all().map((a) => a.id))
export function setRead(id, read) {
  if (read) mark.run(id, new Date().toISOString())
  else unmark.run(id)
}

export function closeDatabase() {
  db.close()
}
